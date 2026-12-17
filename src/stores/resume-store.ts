import { create } from 'zustand';
import type { ResumeProfile } from '@/domain/schemas/resume.schema';
import type { ResumeVersion } from '@/domain/schemas/resume-version.schema';
import type { AppSettings } from '@/domain/schemas/settings.schema';
import { createDefaultSettings } from '@/domain/schemas/settings.schema';
import { createDefaultResumeBundle, nowIso, touchProfile } from '@/domain/models/resume-factory';
import {
  getAllProfiles,
  saveProfile,
  deleteProfile,
} from '@/infrastructure/database/profile-repository';
import { getVersionsByProfileId, saveVersion } from '@/infrastructure/database/version-repository';
import { getSettings, saveSettings } from '@/infrastructure/database/settings-repository';
import { resetDatabase } from '@/infrastructure/database/db';

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error' | 'disabled';

interface ResumeState {
  profile: ResumeProfile | null;
  version: ResumeVersion | null;
  settings: AppSettings;
  saveStatus: SaveStatus;
  saveError: string | null;
  hydrated: boolean;
  persistenceEnabled: boolean;

  hydrate: () => Promise<void>;
  setProfile: (updater: ResumeProfile | ((prev: ResumeProfile) => ResumeProfile)) => void;
  setVersion: (updater: ResumeVersion | ((prev: ResumeVersion) => ResumeVersion)) => void;
  createNewResume: () => Promise<void>;
  openProfile: (profileId: string) => Promise<void>;
  setPersistenceEnabled: (enabled: boolean) => Promise<void>;
  deleteAllLocalData: () => Promise<void>;
  markSaved: () => void;
  markSaveError: (message: string) => void;
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
let pendingProfile: ResumeProfile | null = null;
let pendingVersion: ResumeVersion | null = null;
let saveSeq = 0;

function scheduleSave(get: () => ResumeState, set: (partial: Partial<ResumeState>) => void) {
  const { persistenceEnabled, profile, version } = get();
  if (!persistenceEnabled || !profile) {
    set({ saveStatus: persistenceEnabled ? 'idle' : 'disabled' });
    return;
  }
  pendingProfile = profile;
  pendingVersion = version;
  if (saveTimer) clearTimeout(saveTimer);
  set({ saveStatus: 'saving', saveError: null });
  saveTimer = setTimeout(async () => {
    const seq = ++saveSeq;
    const profileToSave = pendingProfile;
    const versionToSave = pendingVersion;
    if (!profileToSave) return;
    try {
      await saveProfile(profileToSave);
      if (versionToSave) await saveVersion(versionToSave);
      if (seq === saveSeq) {
        set({ saveStatus: 'saved', saveError: null });
      }
    } catch (error) {
      if (seq === saveSeq) {
        const message = error instanceof Error ? error.message : 'No se pudo guardar localmente.';
        set({ saveStatus: 'error', saveError: message });
      }
    }
  }, 800);
}

export const useResumeStore = create<ResumeState>((set, get) => ({
  profile: null,
  version: null,
  settings: createDefaultSettings(nowIso()),
  saveStatus: 'idle',
  saveError: null,
  hydrated: false,
  persistenceEnabled: true,

  hydrate: async () => {
    try {
      const settings = await getSettings().catch(() => createDefaultSettings(nowIso()));
      const persistenceEnabled = settings.persistenceEnabled;
      let profile: ResumeProfile | null = null;
      let version: ResumeVersion | null = null;

      if (persistenceEnabled) {
        const profiles = await getAllProfiles();
        profile = settings.lastOpenedProfileId
          ? (profiles.find((p) => p.id === settings.lastOpenedProfileId) ?? profiles[0] ?? null)
          : (profiles[0] ?? null);

        if (profile) {
          const versions = await getVersionsByProfileId(profile.id);
          version = versions[0] ?? null;
          if (!version) {
            const bundle = createDefaultResumeBundle();
            // Crear versión por defecto para perfil existente sin versión.
            version = {
              ...bundle.version,
              id: bundle.version.id,
              profileId: profile.id,
              createdAt: profile.createdAt,
              updatedAt: nowIso(),
            };
            await saveVersion(version);
          }
        }
      }

      set({
        settings,
        persistenceEnabled,
        profile,
        version,
        hydrated: true,
        saveStatus: persistenceEnabled ? 'idle' : 'disabled',
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'No se pudo cargar la información local.';
      set({ hydrated: true, saveStatus: 'error', saveError: message });
    }
  },

  setProfile: (updater) => {
    const current = get().profile;
    if (!current) return;
    const next = typeof updater === 'function' ? updater(current) : updater;
    const touched = touchProfile(next);
    set({ profile: touched });
    scheduleSave(get, set);
  },

  setVersion: (updater) => {
    const current = get().version;
    if (!current) return;
    const next = typeof updater === 'function' ? updater(current) : updater;
    const touched = { ...next, updatedAt: nowIso() };
    set({ version: touched });
    scheduleSave(get, set);
  },

  createNewResume: async () => {
    const { persistenceEnabled } = get();
    const bundle = createDefaultResumeBundle();
    set({
      profile: bundle.profile,
      version: bundle.version,
      saveStatus: persistenceEnabled ? 'saving' : 'disabled',
    });
    if (persistenceEnabled) {
      try {
        await saveProfile(bundle.profile);
        await saveVersion(bundle.version);
        const settings = await saveSettings({
          ...get().settings,
          lastOpenedProfileId: bundle.profile.id,
          updatedAt: nowIso(),
        });
        set({ settings, saveStatus: 'saved', saveError: null });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'No se pudo crear el currículum.';
        set({ saveStatus: 'error', saveError: message });
      }
    }
  },

  openProfile: async (profileId: string) => {
    const profiles = await getAllProfiles();
    const profile = profiles.find((p) => p.id === profileId);
    if (!profile) return;
    const versions = await getVersionsByProfileId(profileId);
    let version = versions[0] ?? null;
    if (!version) {
      const bundle = createDefaultResumeBundle();
      version = { ...bundle.version, profileId: profile.id, updatedAt: nowIso() };
      if (get().persistenceEnabled) await saveVersion(version);
    }
    const settings = await saveSettings({
      ...get().settings,
      lastOpenedProfileId: profileId,
      updatedAt: nowIso(),
    });
    set({ profile, version, settings, saveStatus: 'idle' });
  },

  setPersistenceEnabled: async (enabled) => {
    const nextSettings = { ...get().settings, persistenceEnabled: enabled, updatedAt: nowIso() };
    set({
      persistenceEnabled: enabled,
      settings: nextSettings,
      saveStatus: enabled ? 'idle' : 'disabled',
    });
    try {
      await saveSettings(nextSettings);
    } catch {
      // Si no se puede persistir la preferencia, el estado en memoria sigue siendo válido.
    }
  },

  deleteAllLocalData: async () => {
    if (saveTimer) clearTimeout(saveTimer);
    pendingProfile = null;
    pendingVersion = null;
    await resetDatabase();
    const settings = createDefaultSettings(nowIso());
    set({
      profile: null,
      version: null,
      settings,
      persistenceEnabled: true,
      saveStatus: 'idle',
      saveError: null,
    });
  },

  markSaved: () => set({ saveStatus: 'saved' }),
  markSaveError: (message) => set({ saveStatus: 'error', saveError: message }),
}));

export async function removeProfileAndRefresh(profileId: string): Promise<void> {
  await deleteProfile(profileId);
  const { profile, hydrate } = useResumeStore.getState();
  if (profile?.id === profileId) {
    useResumeStore.setState({ profile: null, version: null });
  }
  await hydrate();
}
