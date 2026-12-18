import { it, expect, beforeEach } from 'vitest';
import { createDefaultResumeBundle, createProject } from '@/domain/models/resume-factory';
import { useResumeStore, flushPendingSave } from '@/stores/resume-store';
import { db, resetDatabase } from '@/infrastructure/database/db';
import { forExport } from '@/domain/services/visible-resume';
import { localPhoto } from '@/infrastructure/pdf/photo';
import { layout } from '@/infrastructure/pdf/layout';

beforeEach(async () => {
  await resetDatabase();
});
it('proyecta cambios anteriores al debounce y deja el binario fuera del almacenamiento', async () => {
  const { profile, version } = createDefaultResumeBundle();
  Object.assign(profile.personalInfo, {
    firstName: 'Ana',
    lastName: 'Muñoz',
    email: 'ana@example.test',
    phone: '7000-0000',
  });
  profile.projects = [createProject({ description: 'Texto anterior' })];
  await db.profiles.put(profile);
  useResumeStore.setState({ profile, version, persistenceEnabled: true });
  const state = useResumeStore.getState();
  state.setProfile({
    ...profile,
    projects: [
      {
        ...profile.projects[0],
        description: 'Dato nuevo',
        achievements: ['Actividad confirmada.'],
      },
    ],
  });
  const pending = useResumeStore.getState();
  expect(pending.saveStatus).toBe('saving');
  const snapshot = forExport(pending.profile!, version);
  expect((await db.profiles.get(profile.id))?.projects[0].description).toBe('Texto anterior');
  const doc = layout(snapshot, 'minimal', 'letter');
  expect(JSON.stringify(doc.content)).toContain('Dato nuevo');
  expect(JSON.stringify(doc.content)).toContain('Actividad confirmada.');
  expect(JSON.stringify(doc.content)).not.toContain('Texto anterior');
  await flushPendingSave();
  expect(await db.assets.count()).toBe(0);
});
it('rechaza una foto local de otro perfil y una ausente', async () => {
  const now = new Date().toISOString();
  await db.assets.put({
    kind: 'photo',
    id: 'foto',
    profileId: 'otro',
    mimeType: 'image/jpeg',
    fileName: 'foto.jpg',
    blob: new Blob(['test'], { type: 'image/jpeg' }),
    createdAt: now,
    updatedAt: now,
  });
  await expect(localPhoto('actual', 'foto')).rejects.toThrow(/fotografía/);
  await expect(localPhoto('actual', 'ausente')).rejects.toThrow(/fotografía/);
});
