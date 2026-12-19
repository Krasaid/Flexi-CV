import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Blob as NodeBlob } from 'node:buffer';
import { db, resetDatabase } from '@/infrastructure/database/db';
import { useResumeStore } from '@/stores/resume-store';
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
  exportMemoryBackup,
  parseBackupFile,
  inspectBackupImport,
  formatImportConfirmationMessage,
  importBackup,
  serializeBackup,
} from '@/infrastructure/storage/backup-service';
import { getAssetById, getAssetsByProfileId } from '@/infrastructure/database/asset-repository';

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

  it('exporta e importa dos versiones y foto preservando bytes y relaciones', async () => {
    const profile = createSampleResumeProfile();
    const photoId = 'foto-prueba-48x48';
    profile.personalInfo.photoId = photoId;
    const pngBytes = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
      0x00, 0x00, 0x00, 0x30, 0x00, 0x00, 0x00, 0x30,
      0x08, 0x06, 0x00, 0x00, 0x00, 0x57, 0x02, 0xf9,
    ]);
    const now = profile.updatedAt;
    const { version: baseVersion } = createDefaultResumeBundle('Versión A');
    const versionA = {
      ...baseVersion,
      profileId: profile.id,
      appearance: { ...baseVersion.appearance, showPhoto: true },
      createdAt: now,
      updatedAt: '2026-12-18T10:00:00.000Z',
    };
    const versionB = {
      ...baseVersion,
      id: 'version-b-prueba',
      profileId: profile.id,
      name: 'Versión B',
      summaryOverride: 'Resumen alternativo de versión B',
      appearance: { ...baseVersion.appearance, showPhoto: true },
      createdAt: now,
      updatedAt: '2026-12-18T11:00:00.000Z',
    };

    await saveProfile(profile);
    await saveVersion(versionA);
    await saveVersion(versionB);
    await db.assets.put({
      id: photoId,
      profileId: profile.id,
      kind: 'photo',
      mimeType: 'image/png',
      fileName: 'foto.png',
      blob: new NodeBlob([pngBytes], { type: 'image/png' }) as unknown as Blob,
      createdAt: now,
      updatedAt: now,
    });

    const exported = await exportProfileBackup(profile.id);
    expect(exported.versions).toHaveLength(2);
    expect(exported.assets).toHaveLength(1);
    expect(exported.profile.personalInfo.photoId).toBe(photoId);
    expect(exported.assets[0].profileId).toBe(profile.id);

    const file = new File([serializeBackup(exported)], 'completo.json', {
      type: 'application/json',
    });
    const parsed = await parseBackupFile(file);

    await resetDatabase();
    vi.stubGlobal('Blob', NodeBlob);
    try {
      await importBackup(parsed);
    } finally {
      vi.unstubAllGlobals();
    }

    const loadedProfile = await getProfileById(profile.id);
    const loadedVersions = await getVersionsByProfileId(profile.id);
    const loadedAssets = await getAssetsByProfileId(profile.id);

    expect(loadedProfile?.personalInfo.photoId).toBe(photoId);
    expect(loadedVersions).toHaveLength(2);
    expect(loadedVersions.every((v) => v.profileId === profile.id)).toBe(true);
    expect(loadedAssets).toHaveLength(1);
    expect(loadedAssets[0].id).toBe(photoId);
    expect(loadedAssets[0].profileId).toBe(profile.id);
    expect(loadedAssets[0].kind).toBe('photo');
    const restoredBytes = new Uint8Array(await loadedAssets[0].blob.arrayBuffer());
    expect(Array.from(restoredBytes)).toEqual(Array.from(pngBytes));
  });

  it('genera rescate parcial sin photoId huérfano, con showPhoto en false y sin mutar el original', async () => {
    const profile = createSampleResumeProfile();
    const photoId = 'foto-original-rescate';
    profile.personalInfo.photoId = photoId;
    const now = profile.updatedAt;
    const { version: baseVersion } = createDefaultResumeBundle('Versión A');
    const versionA = {
      ...baseVersion,
      profileId: profile.id,
      appearance: { ...baseVersion.appearance, showPhoto: true },
      createdAt: now,
      updatedAt: '2026-12-18T10:00:00.000Z',
    };
    const versionB = {
      ...baseVersion,
      id: 'version-b-rescate',
      profileId: profile.id,
      name: 'Versión B',
      appearance: { ...baseVersion.appearance, showPhoto: true },
      createdAt: now,
      updatedAt: '2026-12-18T11:00:00.000Z',
    };

    await saveProfile(profile);
    await saveVersion(versionA);
    await saveVersion(versionB);
    await db.assets.put({
      id: photoId,
      profileId: profile.id,
      kind: 'photo',
      mimeType: 'image/png',
      fileName: 'foto.png',
      blob: new NodeBlob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' }) as unknown as Blob,
      createdAt: now,
      updatedAt: now,
    });

    const editedInMemory = {
      ...profile,
      personalInfo: { ...profile.personalInfo, email: 'rescate@example.test' },
      updatedAt: '2026-12-18T12:00:00.000Z',
    };
    const settings = await getSettings();

    const rescue = exportMemoryBackup(editedInMemory, versionB, settings);
    const jsonText = serializeBackup(rescue);

    expect(rescue.assets).toHaveLength(0);
    expect(rescue.versions).toHaveLength(1);
    expect(rescue.versions[0].id).toBe(versionB.id);
    expect(rescue.versions[0].profileId).toBe(profile.id);
    expect(rescue.versions[0].appearance.showPhoto).toBe(false);
    expect(rescue.profile.personalInfo.photoId).toBeUndefined();
    expect(rescue.profile.personalInfo.email).toBe('rescate@example.test');
    expect(jsonText).not.toContain('"photoId"');

    // Original en memoria y persistido intactos
    expect(editedInMemory.personalInfo.photoId).toBe(photoId);
    expect(versionB.appearance.showPhoto).toBe(true);
    expect((await getProfileById(profile.id))?.personalInfo.photoId).toBe(photoId);
    expect((await getVersionsByProfileId(profile.id))).toHaveLength(2);
    expect((await getAssetById(photoId))?.profileId).toBe(profile.id);
  });

  it('normaliza rescate 6.8 antiguo con photoId huérfano y advierte pérdidas antes de sustituir copia completa', async () => {
    const profile = createSampleResumeProfile();
    const photoId = 'foto-completa';
    profile.personalInfo.photoId = photoId;
    const now = profile.updatedAt;
    const { version: baseVersion } = createDefaultResumeBundle('Versión A completa');
    const versionA = {
      ...baseVersion,
      profileId: profile.id,
      appearance: { ...baseVersion.appearance, showPhoto: true },
      createdAt: now,
      updatedAt: '2026-12-18T10:00:00.000Z',
    };
    const versionB = {
      ...baseVersion,
      id: 'version-b-completa',
      profileId: profile.id,
      name: 'Versión B completa',
      appearance: { ...baseVersion.appearance, showPhoto: true },
      createdAt: now,
      updatedAt: '2026-12-18T11:00:00.000Z',
    };

    await saveProfile(profile);
    await saveVersion(versionA);
    await saveVersion(versionB);
    await db.assets.put({
      id: photoId,
      profileId: profile.id,
      kind: 'photo',
      mimeType: 'image/png',
      fileName: 'foto.png',
      blob: new NodeBlob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' }) as unknown as Blob,
      createdAt: now,
      updatedAt: now,
    });

    const old68Rescue = {
      format: 'flexicv-backup' as const,
      formatVersion: 1 as const,
      exportedAt: '2026-12-19T04:38:30.990Z',
      appVersion: '0.1.0',
      profile: {
        ...profile,
        personalInfo: {
          ...profile.personalInfo,
          email: 'rescate-68@example.test',
          photoId: 'foto-huerfana-6-8',
        },
      },
      versions: [versionB],
      settings: await getSettings(),
      assets: [],
    };

    const inspection = await inspectBackupImport(old68Rescue);
    expect(inspection.hadOrphanPhoto).toBe(true);
    expect(inspection.existingProfileExists).toBe(true);
    expect(inspection.lostAssetCount).toBe(1);
    expect(inspection.lostVersionCount).toBe(1);
    expect(inspection.lostVersionNames).toEqual(['Versión A completa']);

    const confirmText = formatImportConfirmationMessage(old68Rescue, inspection);
    expect(confirmText).toMatch(/fotografía que no viene incluida/i);
    expect(confirmText).toMatch(/fotografía guardada/i);
    expect(confirmText).toMatch(/Versión A completa/);

    await importBackup(old68Rescue);
    const loadedProfile = await getProfileById(profile.id);
    const loadedVersions = await getVersionsByProfileId(profile.id);
    expect(loadedProfile?.personalInfo.email).toBe('rescate-68@example.test');
    expect(loadedProfile?.personalInfo.photoId).toBeUndefined();
    expect(loadedVersions).toHaveLength(1);
    expect(loadedVersions[0].appearance.showPhoto).toBe(false);
    expect(await getAssetsByProfileId(profile.id)).toHaveLength(0);
  });

  it('prepara fotos antes de abrir la transacción y conserva datos previos si falla una imagen', async () => {
    const profile = createSampleResumeProfile();
    const { version } = createDefaultResumeBundle('Versión intacta');
    version.profileId = profile.id;
    await saveProfile(profile);
    await saveVersion(version);

    const brokenBackup = {
      format: 'flexicv-backup' as const,
      formatVersion: 1 as const,
      exportedAt: '2026-12-19T04:38:30.990Z',
      appVersion: '0.1.0',
      profile: {
        ...profile,
        personalInfo: {
          ...profile.personalInfo,
          firstName: 'Modificado',
          photoId: 'foto-rota',
        },
      },
      versions: [{ ...version, name: 'Versión rota' }],
      assets: [
        {
          id: 'foto-rota',
          profileId: profile.id,
          kind: 'photo' as const,
          mimeType: 'image/png',
          fileName: 'rota.png',
          dataUrl: 'http://127.0.0.1:1/no-existe',
          createdAt: profile.createdAt,
          updatedAt: profile.updatedAt,
        },
      ],
    };

    await expect(importBackup(brokenBackup)).rejects.toThrow();
    expect((await getProfileById(profile.id))?.personalInfo.firstName).toBe('María Fernanda');
    expect((await getVersionsByProfileId(profile.id))[0]?.name).toBe('Versión intacta');
  });
});

describe('sesión temporal ante fallo de almacenamiento', () => {
  beforeEach(async () => {
    await resetDatabase();
    useResumeStore.setState({ persistenceEnabled: true, profile: null, version: null });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('conserva el currículum en memoria sin declarar guardado', async () => {
    vi.spyOn(db.profiles, 'put').mockRejectedValueOnce(new Error('Almacenamiento bloqueado'));
    await useResumeStore.getState().createNewResume({ name: 'Temporal' });
    const state = useResumeStore.getState();

    expect(state.profile?.personalInfo).toBeDefined();
    expect(state.version).not.toBeNull();
    expect(state.persistenceEnabled).toBe(false);
    expect(state.memoryOnlyProfile).toBe(true);
    expect(state.saveStatus).toBe('disabled');
    expect(state.saveError).toMatch(/bloqueado/);
    expect(await getAllProfiles()).toHaveLength(0);
  });

  it('no deja un perfil huérfano si falla la versión inicial', async () => {
    vi.spyOn(db.resumeVersions, 'put').mockRejectedValueOnce(new Error('Cuota agotada'));
    await useResumeStore.getState().createNewResume();
    const state = useResumeStore.getState();
    expect(state.memoryOnlyProfile).toBe(true);
    expect(state.saveStatus).toBe('disabled');
    expect(await getAllProfiles()).toHaveLength(0);
    expect(await db.resumeVersions.count()).toBe(0);
  });
});
