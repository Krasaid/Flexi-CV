import type { AssistantDraft } from '@/domain/schemas/assistant-draft.schema';
import {
  saveAssistantDraft,
  deleteAssistantDraft,
  getAssistantDraftsByProfileId,
} from '@/infrastructure/database/assistant-draft-repository';
import { useResumeStore } from '@/stores/resume-store';

export async function pendingDrafts(profileId: string, persistent: boolean) {
  if (persistent) return getAssistantDraftsByProfileId(profileId);
  return useResumeStore.getState().temporaryDrafts.filter((d) => d.profileId === profileId);
}
export async function discardDraft(d: AssistantDraft, persistent: boolean) {
  if (persistent) await deleteAssistantDraft(d);
  else useResumeStore.getState().discardTemporaryDraft(d.id);
}

// Las escrituras de una sesión se encadenan. Descartar espera a la última y cierra la cola.
export function draftSession(saved: AssistantDraft | undefined, persistent: boolean) {
  let last = saved;
  let tail = Promise.resolve();
  let closed = false;
  function write(d: AssistantDraft) {
    if (closed) return Promise.reject(new Error('Sesión cerrada'));
    const task = tail.then(async () => {
      if (last === d) return;
      const expected = last?.updatedAt ?? null;
      if (persistent) await saveAssistantDraft(d, expected);
      else useResumeStore.getState().saveTemporaryDraft(d, expected);
      last = d;
    });
    tail = task.catch(() => {});
    return task;
  }
  return {
    write,
    async discard() {
      closed = true;
      await tail;
      try {
        if (last) await discardDraft(last, persistent);
      } catch (error) {
        closed = false;
        throw error;
      }
    },
    close() {
      closed = true;
    },
  };
}
