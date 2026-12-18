import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createDefaultResumeBundle } from '@/domain/models/resume-factory';
import { db, resetDatabase } from '@/infrastructure/database/db';
import { saveProfile } from '@/infrastructure/database/profile-repository';
import { bancoLocal } from '@/infrastructure/catalog/catalogo';
import {
  changeActivities,
  chooseProfile,
  generate,
  revise,
  startDraft,
} from '@/features/assistant/services/assistant-service';
import { incorporate } from '@/features/assistant/services/assistant-mapping';
import { draftSession, pendingDrafts } from '@/features/assistant/services/assistant-draft-service';
import { flushPendingSave, removeProfileAndRefresh, useResumeStore } from '@/stores/resume-store';

const state = useResumeStore.getState;
async function fixture(persistent = true) {
  const { profile, version } = createDefaultResumeBundle();
  useResumeStore.setState({
    profile,
    version,
    temporaryDrafts: [],
    persistenceEnabled: persistent,
    saveStatus: persistent ? 'saved' : 'disabled',
  });
  if (persistent) await saveProfile(profile);
  const draft = chooseProfile(startDraft(profile.id, 'projects', bancoLocal.revision));
  const d = generate(
    bancoLocal,
    changeActivities(draft, [
      {
        tipo: 'otra',
        id: 'libre',
        inicio: 'Dibujé mapas',
        detalle: 'a mano',
        resultado: 'Se usaron en clase',
      },
    ]),
  );
  d.borradores[0] = revise(
    revise(d.borradores[0], 'edit', 'Dibujé mapas para la clase.'),
    'confirm',
  );
  d.entry.name = 'Cartografía';
  d.step = 'summary';
  const session = draftSession(undefined, persistent);
  await session.write(d);
  const next = incorporate(profile, d).profile;
  const apply = () => state().commitAssistant(d, profile, next);
  return { d, profile, session, next, apply };
}
describe('borradores y transacción del asistente', () => {
  beforeEach(async () => {
    await resetDatabase();
  });
  it('recupera respuestas, destino, paso y revisión, aislados por perfil', async () => {
    const { d, session } = await fixture();
    const updated = {
      ...d,
      step: 'destination' as const,
      targetEntryId: 'seleccion',
      updatedAt: new Date(Date.parse(d.updatedAt) + 100).toISOString(),
    };
    await session.write(updated);
    expect(await pendingDrafts(d.profileId, true)).toEqual([updated]);
    expect(await pendingDrafts('otro', true)).toEqual([]);
    await expect(draftSession(d, true).discard()).rejects.toThrow();
    expect(await db.assistantDrafts.count()).toBe(1);
  });
  it('serializa escrituras y descarta aun con guardados pendientes y una segunda pestaña', async () => {
    const { d, session } = await fixture();
    const updated = { ...d, updatedAt: new Date(Date.parse(d.updatedAt) + 5).toISOString() };
    const write = session.write(updated);
    await session.discard();
    await write;
    await expect(session.write(d)).rejects.toThrow();
    await expect(draftSession(updated, true).write({ ...updated })).rejects.toThrow();
    expect(await db.assistantDrafts.count()).toBe(0);
  });
  it('revierte el perfil si falla el borrado, conserva el borrador y permite reintentar', async () => {
    const { d, profile, apply, next } = await fixture();
    const failure = vi.spyOn(db.assistantDrafts, 'delete').mockImplementationOnce(() => {
      throw new Error('Fallo de escritura');
    });
    await expect(apply()).rejects.toThrow();
    failure.mockRestore();
    expect(state().profile).toEqual(profile);
    expect(await db.profiles.get(profile.id)).toEqual(profile);
    expect(await pendingDrafts(profile.id, true)).toEqual([d]);
    await apply();
    expect(state().profile).toEqual(next);
    expect(await db.profiles.get(profile.id)).toEqual(next);
    expect(await db.assistantDrafts.count()).toBe(0);
  });
  it('acepta solo una confirmación simultánea', async () => {
    const { apply, profile } = await fixture();
    const results = await Promise.allSettled([apply(), apply()]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect((await db.profiles.get(profile.id))?.projects).toHaveLength(1);
    await expect(apply()).rejects.toThrow();
  });
  it('protege la edición posterior de otra pestaña', async () => {
    const { profile, apply } = await fixture();
    const edited = {
      ...profile,
      updatedAt: new Date(Date.parse(profile.updatedAt) + 100).toISOString(),
    };
    await saveProfile(edited);
    await expect(apply()).rejects.toThrow();
    expect(await db.profiles.get(profile.id)).toEqual(edited);
    expect(await db.assistantDrafts.count()).toBe(1);
  });
  it('no resucita perfiles ni borradores tras la eliminación', async () => {
    const { d, session, profile } = await fixture();
    state().setProfile({ ...profile, professionalSummary: 'Prueba' });
    await removeProfileAndRefresh(profile.id);
    await flushPendingSave();
    await expect(session.write({ ...d })).rejects.toThrow();
    await expect(draftSession(undefined, true).write(d)).rejects.toThrow();
    expect(await db.profiles.count()).toBe(0);
    expect(await db.assistantDrafts.count()).toBe(0);
  });
  it('conserva, reanuda y aplica en memoria sin escribir en IndexedDB', async () => {
    const { d, apply, next } = await fixture(false);
    expect(await pendingDrafts(d.profileId, false)).toEqual([d]);
    expect(await pendingDrafts('otro', false)).toEqual([]);
    expect(await db.assistantDrafts.count()).toBe(0);
    await apply();
    expect(state().profile).toEqual(next);
    expect(await pendingDrafts(d.profileId, false)).toEqual([]);
    expect(await db.profiles.count()).toBe(0);
    await expect(apply()).rejects.toThrow();
  });
});
