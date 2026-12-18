import { useEffect, useRef, useState } from 'react';
import type { AssistantDraft } from '@/domain/schemas/assistant-draft.schema';
import { draftSession } from '../services/assistant-draft-service';

export function useAssistantDraft(
  initial: AssistantDraft,
  saved: AssistantDraft | undefined,
  persistent: boolean,
) {
  const [draft, setDraft] = useState(initial);
  const [session] = useState(() => draftSession(saved, persistent));
  const [warning, setWarning] = useState(false);
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    if (!dirty || busy) return;
    function save() {
      if (locked.current) return;
      void session.write(draft).then(
        () => setWarning(false),
        () => setWarning(true),
      );
    }
    function onHidden() {
      if (document.visibilityState === 'hidden') save();
    }
    const timer = setTimeout(save, 800);
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('pagehide', save);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('pagehide', save);
    };
  }, [draft, dirty, session, busy]);
  function change(next: AssistantDraft) {
    if (locked.current) return;
    setDirty(true);
    setDraft({
      ...next,
      updatedAt: new Date(Math.max(Date.now(), Date.parse(draft.updatedAt) + 1)).toISOString(),
    });
  }
  async function finish(
    action: 'save' | 'discard' | 'apply',
    apply: () => Promise<void>,
    done: () => void,
  ) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    try {
      if (action === 'discard') await session.discard();
      else {
        await session.write(draft);
        if (action === 'apply') await apply();
      }
      session.close();
      done();
    } catch (error) {
      locked.current = false;
      setBusy(false);
      throw error;
    }
  }
  return { draft, change, finish, busy, dirty, warning };
}
