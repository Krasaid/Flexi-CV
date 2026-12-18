import { db } from './db';
import { assistantDraftSchema, type AssistantDraft } from '@/domain/schemas/assistant-draft.schema';
import { resumeProfileSchema, type ResumeProfile } from '@/domain/schemas/resume.schema';

export async function getAssistantDraftsByProfileId(profileId: string): Promise<AssistantDraft[]> {
  const drafts = await db.assistantDrafts.where('profileId').equals(profileId).sortBy('updatedAt');
  return drafts.reverse().map((d) => assistantDraftSchema.parse(d));
}

async function checkRevision(id: string, profileId: string, expected: string | null) {
  const previous = await db.assistantDrafts.get(id);
  if (
    previous
      ? previous.profileId !== profileId || previous.updatedAt !== expected
      : expected !== null
  )
    throw new Error('El borrador cambió o ya se eliminó.');
}

// Una actualización exige la revisión leída. Solo la primera escritura puede crear la fila.
export async function saveAssistantDraft(draft: AssistantDraft, expected: string | null = null) {
  const parsed = assistantDraftSchema.parse(draft);
  return db.transaction('rw', db.assistantDrafts, db.profiles, async () => {
    if (!(await db.profiles.get(parsed.profileId))) throw new Error('El perfil ya no existe.');
    await checkRevision(parsed.id, parsed.profileId, expected);
    await db.assistantDrafts.put(parsed);
    return parsed;
  });
}
export async function deleteAssistantDraft(draft: AssistantDraft) {
  await db.transaction('rw', db.assistantDrafts, async () => {
    await checkRevision(draft.id, draft.profileId, draft.updatedAt);
    await db.assistantDrafts.delete(draft.id);
  });
}
export async function applyAssistantDraft(
  draft: AssistantDraft,
  before: ResumeProfile,
  next: ResumeProfile,
) {
  if (draft.profileId !== before.id || next.id !== before.id) throw new Error('Perfil incorrecto');
  await db.transaction('rw', db.assistantDrafts, db.profiles, async () => {
    await checkRevision(draft.id, before.id, draft.updatedAt);
    const saved = await db.profiles.get(before.id);
    if (!saved || saved.updatedAt !== before.updatedAt)
      throw new Error('El perfil cambió o se eliminó.');
    await db.profiles.put(resumeProfileSchema.parse(next));
    await db.assistantDrafts.delete(draft.id);
  });
}
