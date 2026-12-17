import { db } from './db';
import { assistantDraftSchema, type AssistantDraft } from '@/domain/schemas/assistant-draft.schema';

export async function getAssistantDraftsByProfileId(profileId: string): Promise<AssistantDraft[]> {
  const drafts = await db.assistantDrafts.where('profileId').equals(profileId).sortBy('updatedAt');
  return drafts.reverse().map((d) => assistantDraftSchema.parse(d));
}

export async function saveAssistantDraft(draft: AssistantDraft): Promise<AssistantDraft> {
  const parsed = assistantDraftSchema.parse(draft);
  await db.assistantDrafts.put(parsed);
  return parsed;
}

export async function deleteAssistantDraft(id: string): Promise<void> {
  await db.assistantDrafts.delete(id);
}
