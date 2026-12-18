import { describe, expect, it } from 'vitest';
import { createDefaultResumeBundle, createSkill } from '@/domain/models/resume-factory';
import {
  assistantDraftSchema,
  targetSchema,
  type Activity,
} from '@/domain/schemas/assistant-draft.schema';
import { BancoSchema } from '@/infrastructure/catalog/banco';
import { bancoLocal } from '@/infrastructure/catalog/catalogo';
import {
  approved,
  changeActivities,
  chooseProfile,
  generate,
  lines,
  normalize,
  revise,
  startDraft,
  suggestSkills,
} from '@/features/assistant/services/assistant-service';
import { incorporate, summarize } from '@/features/assistant/services/assistant-mapping';

const shop = bancoLocal.perfiles.find((p) => p.id === 'tienda')!;
const { profile } = createDefaultResumeBundle();
function base(p = shop) {
  const d = chooseProfile(startDraft(profile.id, 'projects', bancoLocal.revision), p);
  d.entry.name = 'Cooperativa El Río';
  return changeActivities(
    d,
    p.preguntas[0].opciones.map((o) => ({ tipo: 'opcion', accionId: o.id })),
  );
}
function ready() {
  const d = generate(bancoLocal, base());
  d.borradores = d.borradores.map((b) => revise(b, 'confirm'));
  return d;
}
describe('redacción local', () => {
  it('la opción de redacción manual no puede ser reemplazada por un perfil público', () => {
    expect(
      BancoSchema.safeParse({ ...bancoLocal, perfiles: [{ ...shop, id: 'manual' }] }).success,
    ).toBe(false);
  });
  it('recorre los ocho perfiles y las 24 opciones sin copiar los ejemplos ni el cargo', () => {
    const ids = new Set<string>();
    expect(bancoLocal.perfiles).toHaveLength(8);
    for (const p of bancoLocal.perfiles) {
      const d = generate(bancoLocal, base(p));
      expect(lines(d)).toEqual([]);
      d.borradores = d.borradores.map((b) => revise(b, 'confirm'));
      expect(lines(d)).toEqual(p.preguntas[0].opciones.map((o) => o.inicio + '.'));
      const cv = incorporate(profile, d, p).profile;
      expect(cv[d.targetSection][0].achievements).toEqual(lines(d));
      expect(lines(d)).not.toContain(p.ejemplo.texto);
      expect(d.entry.role).toBe('');
      expect(cv.skills).toEqual([]);
      d.borradores.forEach((b) => ids.add(b.key!));
    }
    expect(ids.size).toBe(24);
  });
  it('valida texto libre, Unicode y puntuación, sin mezclar respuestas', () => {
    const manual = chooseProfile(base());
    const custom: Activity = {
      tipo: 'otra',
      id: 'libre',
      inicio: '  diseñé rótulos... ',
      detalle: ' con José. ',
      resultado: 'quedaron listos…',
    };
    const draft = generate(
      bancoLocal,
      changeActivities(manual, [
        custom,
        { ...custom, id: 'dos', inicio: 'organicé la feria', detalle: '', resultado: '' },
      ]),
    );
    expect(draft.borradores.map((b) => b.texto)).toEqual([
      'Diseñé rótulos con José. Quedaron listos…',
      'Organicé la feria.',
    ]);
    for (const items of [
      [],
      [custom, custom],
      [{ ...custom, inicio: '...' }],
      [base().actividades[0]],
    ])
      expect(() => generate(bancoLocal, changeActivities(manual, items))).toThrow();
  });
  it('invalida solo la respuesta modificada y retira la eliminada', () => {
    const d = ready();
    const [a, b] = d.actividades;
    const next = generate(bancoLocal, changeActivities(d, [b, { ...a, detalle: 'por teléfono' }]));
    expect(next.borradores[0]).toBe(d.borradores[1]);
    expect(next.borradores[1].confirmada).toBe(false);
    expect(lines(next)).toEqual([d.borradores[1].texto]);
    expect(approved(chooseProfile(next))).toEqual([]);
  });
  it('exige reconfirmar tras editar o restaurar y nunca transfiere pendientes ni descartadas', () => {
    const d = ready();
    const [one, two, three] = d.borradores;
    d.borradores = [revise(one, 'edit', 'Texto corregido'), revise(two, 'discard'), three];
    expect(incorporate(profile, d).profile.workExperience[0].achievements).toEqual([three.texto]);
    const restored = revise(d.borradores[0], 'restore');
    expect(restored).toMatchObject({ texto: one.original, confirmada: false, descartada: false });
    expect(revise(d.borradores[1], 'restore').confirmada).toBe(false);
    d.borradores.pop();
    expect(() => incorporate(profile, d)).toThrow(/confirmadas/);
  });
  it('admite borradores antiguos sin considerar aprobadas propuestas sin vínculo', () => {
    const { id, profileId, createdAt, updatedAt } = base();
    const d = assistantDraftSchema.parse({
      id,
      profileId,
      createdAt,
      updatedAt,
      borradores: [{ texto: 'Anterior', confirmada: true }],
    });
    expect(lines(d)).toEqual([]);
    expect(d.step).toBe('profile');
  });
});
describe('incorporación al currículum', () => {
  it.each(targetSchema.options)(
    'crea y amplía %s preservando los datos y evitando duplicados',
    (targetSection) => {
      const d = { ...ready(), targetSection };
      d.entry.startYear = '2024';
      const first = incorporate(profile, d).profile;
      const record = first[targetSection][0];
      expect(record.startDate?.year).toBe(2024);
      record.description = 'Texto anterior';
      const second = { ...ready(), targetSection, targetEntryId: record.id };
      second.borradores[0].texto = '  TEXTO  anterior! ';
      second.borradores[1].texto = record.achievements[1].toUpperCase().replace('.', '...');
      second.borradores[2].texto = 'Actividad nueva';
      expect(summarize(first, second).duplicates).toHaveLength(2);
      const result = incorporate(first, second).profile;
      expect(result[targetSection]).toEqual([
        { ...record, achievements: [...record.achievements, 'Actividad nueva'] },
      ]);
      expect(() => incorporate(result, second)).toThrow();
      expect(normalize('Árbol.')).toEqual(normalize('A\u0301rbol  !'));
    },
  );
  it('rechaza fechas inválidas, destinos borrados y cambios de perfil', () => {
    const d = ready();
    expect(() => incorporate(profile, { ...d, targetEntryId: 'ausente' })).toThrow();
    expect(() => incorporate(profile, { ...d, profileId: 'otro' })).toThrow();
    d.entry.startMonth = '1';
    expect(() => incorporate(profile, d)).toThrow();
    d.entry.startYear = '2025';
    d.entry.endYear = '2024';
    expect(() => incorporate(profile, d)).toThrow();
    d.entry.current = true;
    expect(incorporate(profile, d).profile.workExperience[0].endDate).toBeUndefined();
  });
  it('limita las habilidades a temas confirmados, elegidos y todavía ausentes', () => {
    const d = ready();
    const known = 'Atención al cliente';
    const user = { ...profile, skills: [createSkill(known)] };
    expect(suggestSkills(d, shop, [known])).toContain('Control de inventario');
    expect(incorporate(user, d, shop).profile.skills).toEqual(user.skills);
    d.skills = [known, 'Control de inventario', 'SQL'];
    expect(incorporate(user, d, shop).profile.skills.map((s) => s.name)).toEqual([
      known,
      'Control de inventario',
    ]);
    d.borradores[1] = revise(d.borradores[1], 'discard');
    expect(incorporate(user, d, shop).profile.skills).toEqual(user.skills);
  });
});
