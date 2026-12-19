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
import type { AssistantDraft } from '@/domain/schemas/assistant-draft.schema';
import { applyAssistantDraft } from '@/infrastructure/database/assistant-draft-repository';
import { db, resetDatabase } from '@/infrastructure/database/db';

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error' | 'disabled';

interface ResumeState {
  profile: ResumeProfile | null;
  version: ResumeVersion | null;
  settings: AppSettings;
  saveStatus: SaveStatus;
  saveError: string | null;
  hydrated: boolean;
  persistenceEnabled: boolean;

  memoryOnlyProfile: boolean;
  temporaryDrafts: AssistantDraft[];
  saveTemporaryDraft: (draft: AssistantDraft, expected: string | null) => void;
  discardTemporaryDraft: (id: string) => void;
  commitAssistant: (
    draft: AssistantDraft,
    before: ResumeProfile,
    next: ResumeProfile,
  ) => Promise<void>;
  hydrate: () => Promise<void>;
  setProfile: (updater: ResumeProfile | ((prev: ResumeProfile) => ResumeProfile)) => void;
  setVersion: (updater: ResumeVersion | ((prev: ResumeVersion) => ResumeVersion)) => void;
  createNewResume: (options?: {
    name?: string;
    sectionOrder?: ResumeVersion['sectionOrder'];
    templateId?: ResumeVersion['templateId'];
    pageSize?: ResumeVersion['pageSize'];
  }) => Promise<void>;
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
function cancelPending() {
  saveSeq++;
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = null;
  pendingProfile = null;
  pendingVersion = null;
}

async function persistPending(
  get: () => ResumeState,
  set: (partial: Partial<ResumeState>) => void,
): Promise<void> {
  const seq = ++saveSeq;
  const profileToSave = pendingProfile;
  const versionToSave = pendingVersion;
  if (!profileToSave) return;
  if (!get().persistenceEnabled) {
    set({ saveStatus: 'disabled' });
    return;
  }
  try {
    await db.transaction('rw', db.profiles, db.resumeVersions, async () => {
      if (!(await db.profiles.get(profileToSave.id))) throw new Error('El perfil ya no existe.');
      await saveProfile(profileToSave);
      if (versionToSave) await saveVersion(versionToSave);
    });
    if (seq === saveSeq) {
      pendingProfile = null;
      pendingVersion = null;
      set({ saveStatus: 'saved', saveError: null });
    }
  } catch (error) {
    if (seq === saveSeq) {
      const message = error instanceof Error ? error.message : 'No se pudo guardar localmente.';
      set({ saveStatus: 'error', saveError: message });
    }
  }
}

function scheduleSave(get: () => ResumeState, set: (partial: Partial<ResumeState>) => void) {
  const { persistenceEnabled, profile, version } = get();
  if (!persistenceEnabled || !profile) {
    set({ saveStatus: persistenceEnabled ? 'idle' : 'disabled' });
    return;
  }
  saveSeq++;
  pendingProfile = profile;
  pendingVersion = version;
  if (saveTimer) clearTimeout(saveTimer);
  set({ saveStatus: 'saving', saveError: null });
  saveTimer = setTimeout(() => {
    saveTimer = null;
    void persistPending(get, set);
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

  memoryOnlyProfile: false,
  temporaryDrafts: [],
  saveTemporaryDraft: (draft, expected) => {
    const state = get();
    const old = state.temporaryDrafts.find((d) => d.id === draft.id);
    if (
      state.persistenceEnabled ||
      state.profile?.id !== draft.profileId ||
      (old?.updatedAt ?? null) !== expected
    )
      throw new Error('La sesión cambió.');
    set({ temporaryDrafts: [draft, ...state.temporaryDrafts.filter((d) => d.id !== draft.id)] });
  },
  discardTemporaryDraft: (id) =>
    set({ temporaryDrafts: get().temporaryDrafts.filter((d) => d.id !== id) }),
  commitAssistant: async (draft, before, next) => {
    const state = get();
    if (state.profile !== before || before.id !== draft.profileId || next.id !== before.id)
      throw new Error('El perfil cambió.');
    if (state.persistenceEnabled) {
      await flushPendingSave();
      if (get().profile !== before || get().saveStatus === 'error')
        throw new Error('Revisá los datos del perfil.');
      await applyAssistantDraft(draft, before, next);
      if (get().profile === before) set({ profile: next, saveStatus: 'saved', saveError: null });
    } else {
      if (!state.temporaryDrafts.some((d) => d.id === draft.id && d.updatedAt === draft.updatedAt))
        throw new Error('El borrador ya no está disponible.');
      set({
        profile: next,
        temporaryDrafts: state.temporaryDrafts.filter((d) => d.id !== draft.id),
      });
    }
  },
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
        memoryOnlyProfile: false,
        hydrated: true,
        saveStatus: !persistenceEnabled ? 'disabled' : profile ? 'saved' : 'idle',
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

  createNewResume: async (options) => {
    const { persistenceEnabled } = get();
    const bundle = createDefaultResumeBundle(options?.name ?? 'Versión principal');
    const version = {
      ...bundle.version,
      sectionOrder: options?.sectionOrder ?? bundle.version.sectionOrder,
      templateId: options?.templateId ?? bundle.version.templateId,
      pageSize: options?.pageSize ?? bundle.version.pageSize,
      updatedAt: nowIso(),
    };
    set({
      memoryOnlyProfile: !persistenceEnabled,
      profile: bundle.profile,
      version,
      saveStatus: persistenceEnabled ? 'saving' : 'disabled',
    });
    if (persistenceEnabled) {
      try {
        const settings = await db.transaction('rw', db.profiles, db.resumeVersions, db.settings, async () => {
          await saveProfile(bundle.profile);
          await saveVersion(version);
          return saveSettings({
            ...get().settings,
            lastOpenedProfileId: bundle.profile.id,
            updatedAt: nowIso(),
          });
        });
        set({ settings, saveStatus: 'saved', saveError: null });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'No se pudo crear el currículum.';
        // El almacenamiento falló: conservar el currículum solo en memoria para no perder los datos.
        set({
          persistenceEnabled: false,
          memoryOnlyProfile: true,
          saveStatus: 'disabled',
          saveError: message,
        });
      }
    } else {
      set({ version });
    }
  },

  openProfile: async (profileId: string) => {
    cancelPending();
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
    set({ profile, version, settings, memoryOnlyProfile: false, saveStatus: 'idle' });
  },

  setPersistenceEnabled: async (enabled) => {
    const { profile, version, memoryOnlyProfile } = get();
    if (enabled === get().persistenceEnabled) return;
    cancelPending();
    const nextSettings = { ...get().settings, persistenceEnabled: enabled, updatedAt: nowIso() };
    if (enabled && profile && version) {
      nextSettings.lastOpenedProfileId = profile.id;
      try {
        await db.transaction('rw', db.profiles, db.resumeVersions, db.settings, async () => {
          if (memoryOnlyProfile) await db.profiles.add(profile);
          else {
            if (!(await db.profiles.get(profile.id))) throw new Error('Perfil eliminado');
            await saveProfile(profile);
          }
          await saveVersion(version);
          await saveSettings(nextSettings);
        });
      } catch {
        set({ saveStatus: 'error', saveError: 'No se pudo activar el guardado local.' });
        return;
      }
      if (get().profile?.id !== profile.id) return;
      set({
        persistenceEnabled: true,
        memoryOnlyProfile: false,
        settings: nextSettings,
        saveStatus: 'saved',
        saveError: null,
      });
      if (get().profile !== profile || get().version !== version) scheduleSave(get, set);
      return;
    }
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
    cancelPending();
    await resetDatabase();
    const settings = createDefaultSettings(nowIso());
    set({
      profile: null,
      memoryOnlyProfile: false,
      temporaryDrafts: [],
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
  if (pendingProfile?.id === profileId) {
    cancelPending();
  }
  await deleteProfile(profileId);
  useResumeStore.setState((s) => ({
    temporaryDrafts: s.temporaryDrafts.filter((d) => d.profileId !== profileId),
  }));
  const { profile, hydrate } = useResumeStore.getState();
  if (profile?.id === profileId) {
    useResumeStore.setState({ profile: null, version: null });
  }
  await hydrate();
}

export async function flushPendingSave(): Promise<void> {
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
  }
  const state = useResumeStore.getState();
  if (!state.persistenceEnabled) return;

  if (!pendingProfile) return;
  await persistPending(useResumeStore.getState, useResumeStore.setState);
}
