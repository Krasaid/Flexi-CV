import { beforeEach, describe, expect, it } from 'vitest';
import { resetDatabase } from '@/infrastructure/database/db';
import {
  saveProfile,
  getProfileById,
  getAllProfiles,
  deleteProfile,
} from '@/infrastructure/database/profile-repository';
import { saveVersion, getVersionsByProfileId } from '@/infrastructure/database/version-repository';
import { getSettings, patchSettings } from '@/infrastructure/database/settings-repository';
import {
  createDefaultResumeBundle,
  createSampleResumeProfile,
} from '@/domain/models/resume-factory';
import {
  exportProfileBackup,
  parseBackupFile,
  importBackup,
  serializeBackup,
} from '@/infrastructure/storage/backup-service';

describe('persistencia local', () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it('guarda y recupera un perfil', async () => {
    const { profile } = createDefaultResumeBundle();
    profile.personalInfo.firstName = 'Ana';
    profile.personalInfo.lastName = 'Pérez';

    await saveProfile(profile);
    const loaded = await getProfileById(profile.id);

    expect(loaded?.personalInfo.firstName).toBe('Ana');
    expect(loaded?.personalInfo.lastName).toBe('Pérez');
  });

  it('no sobrescribe con una escritura más vieja', async () => {
    const { profile } = createDefaultResumeBundle();
    const newer = {
      ...profile,
      personalInfo: { ...profile.personalInfo, firstName: 'Nuevo' },
      updatedAt: '2026-01-02T00:00:00.000Z',
    };
    const older = {
      ...profile,
      personalInfo: { ...profile.personalInfo, firstName: 'Viejo' },
      updatedAt: '2026-01-01T00:00:00.000Z',
    };

    await saveProfile(newer);
    await saveProfile(older);
    const loaded = await getProfileById(profile.id);

    expect(loaded?.personalInfo.firstName).toBe('Nuevo');
  });

  it('guarda versiones por perfil', async () => {
    const { profile, version } = createDefaultResumeBundle();
    await saveProfile(profile);
    await saveVersion(version);

    const versions = await getVersionsByProfileId(profile.id);
    expect(versions).toHaveLength(1);
    expect(versions[0].profileId).toBe(profile.id);
  });

  it('elimina perfil y datos relacionados', async () => {
    const { profile, version } = createDefaultResumeBundle();
    await saveProfile(profile);
    await saveVersion(version);

    await deleteProfile(profile.id);

    expect(await getProfileById(profile.id)).toBeUndefined();
    expect(await getVersionsByProfileId(profile.id)).toHaveLength(0);
  });

  it('crea y actualiza settings', async () => {
    const settings = await getSettings();
    expect(settings.persistenceEnabled).toBe(true);

    const updated = await patchSettings({
      persistenceEnabled: false,
      hasCompletedOnboarding: true,
    });
    expect(updated.persistenceEnabled).toBe(false);
    expect(updated.hasCompletedOnboarding).toBe(true);
  });

  it('exporta e importa un respaldo JSON válido', async () => {
    const profile = createSampleResumeProfile();
    const { version } = createDefaultResumeBundle();
    version.profileId = profile.id;
    await saveProfile(profile);
    await saveVersion(version);

    const backup = await exportProfileBackup(profile.id);
    const serialized = serializeBackup(backup);
    const file = new File([serialized], 'backup.json', { type: 'application/json' });
    const parsed = await parseBackupFile(file);

    await resetDatabase();
    expect(await getAllProfiles()).toHaveLength(0);

    await importBackup(parsed);
    const loaded = await getProfileById(profile.id);
    expect(loaded?.personalInfo.firstName).toBe('María Fernanda');
    expect((await getVersionsByProfileId(profile.id)).length).toBeGreaterThan(0);
  });

  it('rechaza respaldo JSON inválido', async () => {
    const file = new File(['{ "hola": "mundo" }'], 'malo.json', { type: 'application/json' });
    await expect(parseBackupFile(file)).rejects.toThrow(/formato válido/i);
  });

  it('rechaza JSON corrupto', async () => {
    const file = new File(['{ nope '], 'malo.json', { type: 'application/json' });
    await expect(parseBackupFile(file)).rejects.toThrow(/JSON válido/i);
  });
});
