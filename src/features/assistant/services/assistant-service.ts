import {
  confirmar,
  crearBorradores,
  editar,
  paraCV,
  RespuestaSchema,
  type Banco,
} from '@/infrastructure/catalog/banco';
import {
  assistantDraftSchema,
  type Activity,
  type AssistantDraft,
  type Suggestion,
  type Target,
} from '@/domain/schemas/assistant-draft.schema';
import { createId } from '@/utils/id';

export type CatalogProfile = Banco['perfiles'][number];
export const targets = {
  workExperience: 'Experiencia laboral',
  projects: 'Proyectos',
  volunteerExperience: 'Voluntariado',
};
const recommended = {
  Experiencia: 'workExperience',
  Proyectos: 'projects',
  Voluntariado: 'volunteerExperience',
} as const;
export const keyOf = (a: Activity) => (a.tipo === 'opcion' ? a.accionId : a.id);
export const optionFor = (p: CatalogProfile | undefined, a: Activity) =>
  p?.preguntas[0].opciones.find((o) => o.id === keyOf(a));
export const labelFor = (p: CatalogProfile | undefined, a: Activity) =>
  a.tipo === 'otra' ? a.inicio : optionFor(p, a)?.texto;
export const normalize = (text: string) =>
  text
    .normalize('NFC')
    .trim()
    .replace(/\s+/gu, ' ')
    .replace(/[\s.,;:!?…]+$/gu, '')
    .toLocaleLowerCase('es');

export function startDraft(profileId: string, targetSection: Target, revision: number) {
  const now = new Date().toISOString();
  return assistantDraftSchema.parse({
    id: createId(),
    profileId,
    targetSection,
    revision,
    createdAt: now,
    updatedAt: now,
  });
}
export function chooseProfile(d: AssistantDraft, p?: CatalogProfile): AssistantDraft {
  const perfilId = p?.id ?? 'manual';
  if (d.perfilId === perfilId) return d;
  return {
    ...d,
    perfilId,
    targetSection: p ? recommended[p.seccionSugerida] : d.targetSection,
    targetEntryId: undefined,
    entry: assistantDraftSchema.shape.entry.parse({}),
    actividades: [],
    borradores: [],
    skills: [],
  };
}

export function changeActivities(d: AssistantDraft, actividades: Activity[]): AssistantDraft {
  const previous = new Map(d.actividades.map((a) => [keyOf(a), a]));
  const unchanged = new Set(
    actividades
      .filter((a) => {
        const old = previous.get(keyOf(a));
        return (
          old &&
          old.tipo === a.tipo &&
          old.detalle === a.detalle &&
          old.resultado === a.resultado &&
          (a.tipo === 'opcion' || (old.tipo === 'otra' && old.inicio === a.inicio))
        );
      })
      .map(keyOf),
  );
  return {
    ...d,
    actividades,
    borradores: d.borradores.filter((b) => b.key && unchanged.has(b.key)),
    skills: [],
  };
}

function answer(a: Activity) {
  if (a.tipo === 'opcion') return a;
  return {
    tipo: a.tipo,
    inicio: a.inicio.trim().replace(/[.,;:!?…]+$/gu, ''),
    detalle: a.detalle,
    resultado: a.resultado,
  };
}
export function validateActivities(d: AssistantDraft) {
  const parsed = RespuestaSchema.safeParse({
    perfilId: d.perfilId,
    actividades: d.actividades.map(answer),
  });
  if (!parsed.success)
    throw new Error(
      d.actividades.length
        ? 'Escribí una acción distinta en cada campo o eliminá los campos vacíos.'
        : 'Elegí al menos una actividad o agregá una propia.',
    );
  return parsed.data;
}
export function previewActivity(bank: Banco, perfilId: string, a: Activity) {
  return crearBorradores(bank, { perfilId, actividades: [answer(a)] })[0].texto;
}
export function generate(bank: Banco, d: AssistantDraft): AssistantDraft {
  validateActivities(d);
  const previous = new Map(d.borradores.map((b) => [b.key, b]));
  const borradores = d.actividades.map((a) => {
    const key = keyOf(a);
    const saved = previous.get(key);
    if (saved) return saved;
    const original = previewActivity(bank, d.perfilId, a);
    return { key, original, texto: original, confirmada: false, descartada: false };
  });
  return { ...d, borradores, step: 'review' };
}
export function revise(
  b: Suggestion,
  action: 'edit' | 'confirm' | 'discard' | 'restore',
  text = '',
): Suggestion {
  switch (action) {
    case 'confirm':
      return { ...b, ...confirmar(b), descartada: false };
    case 'discard':
      return { ...b, descartada: true, confirmada: false };
    case 'restore':
      return { ...b, ...editar(b, b.original ?? b.texto), descartada: false };
    case 'edit':
      return { ...b, ...editar(b, text), descartada: false };
  }
}

export function approved(d: AssistantDraft) {
  const keys = new Set(d.actividades.map(keyOf));
  return d.borradores.filter((b) => b.key && keys.has(b.key) && !b.descartada && b.confirmada);
}
export function lines(d: AssistantDraft) {
  return paraCV(approved(d).map(confirmar));
}

// Solo se ofrecen preguntas de autoevaluación sobre temas específicos.
const topics = new Map(
  Object.entries({
    'atención al cliente': 'Atención al cliente',
    inventario: 'Control de inventario',
    'registro de ventas': 'Registro de ventas',
    logística: 'Logística',
    'registro de gastos': 'Registro de gastos',
    'recepción de pedidos': 'Recepción de pedidos',
    'preparación de alimentos': 'Preparación de alimentos',
    cobros: 'Gestión de cobros',
    'organización de datos': 'Organización de datos',
    'comunicación oral': 'Comunicación oral',
    coordinación: 'Coordinación',
    'registro de datos': 'Registro de datos',
    'entrega de materiales': 'Distribución de materiales',
    enseñanza: 'Tutoría',
    'soporte técnico': 'Soporte técnico',
    'instalación de software': 'Instalación de software',
    capacitación: 'Capacitación',
    archivo: 'Organización de archivos',
    digitación: 'Digitación',
    'atención telefónica': 'Atención telefónica',
    'desarrollo web': 'Desarrollo web',
    programación: 'Programación',
    'pruebas de software': 'Pruebas de software',
  }),
);
export function suggestSkills(
  d: AssistantDraft,
  p: CatalogProfile | undefined,
  existing: readonly string[],
) {
  const suggested = new Set<string>();
  for (const b of approved(d)) {
    const option = p?.preguntas[0].opciones.find((o) => o.id === b.key);
    if (option && b.texto === b.original) {
      for (const topic of option.temas) {
        const label = topics.get(topic);
        if (label) suggested.add(label);
      }
    }
    if (/\bwhatsapp\b/iu.test(b.texto)) suggested.add('Manejo de WhatsApp');
  }
  const known = new Set(existing.map(normalize));
  return [...suggested].filter((skill) => !known.has(normalize(skill)));
}
