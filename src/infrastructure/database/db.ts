import Dexie, { type Table } from 'dexie';
import type { ResumeProfile } from '@/domain/schemas/resume.schema';
import type { ResumeVersion } from '@/domain/schemas/resume-version.schema';
import type { AppSettings } from '@/domain/schemas/settings.schema';
import type { AssistantDraft } from '@/domain/schemas/assistant-draft.schema';

export interface AssetRecord {
  id: string;
  profileId: string;
  kind: 'photo';
  mimeType: string;
  fileName: string;
  blob: Blob;
  width?: number;
  height?: number;
  createdAt: string;
  updatedAt: string;
}

export interface SnapshotRecord {
  id: string;
  profileId: string;
  reason: 'manual' | 'autosave' | 'import' | 'migration';
  payload: unknown;
  createdAt: string;
}

export class FlexiCvDatabase extends Dexie {
  profiles!: Table<ResumeProfile, string>;
  resumeVersions!: Table<ResumeVersion, string>;
  settings!: Table<AppSettings, string>;
  assets!: Table<AssetRecord, string>;
  assistantDrafts!: Table<AssistantDraft, string>;
  snapshots!: Table<SnapshotRecord, string>;

  constructor() {
    super('flexicv_db');

    this.version(1).stores({
      profiles: 'id, updatedAt, createdAt, schemaVersion',
      resumeVersions: 'id, profileId, updatedAt, templateId',
      settings: 'id, updatedAt',
      assets: 'id, profileId, kind, updatedAt',
      assistantDrafts: 'id, profileId, targetEntryId, updatedAt',
      snapshots: 'id, profileId, createdAt, reason',
    });
  }
}

export const db = new FlexiCvDatabase();

export async function resetDatabase(): Promise<void> {
  await db.transaction('rw', db.tables, async () => {
    await Promise.all(db.tables.map((table) => table.clear()));
  });
}
