import { useEffect } from 'react';
import { flushPendingSave } from '@/stores/resume-store';

export function useAutosaveLifecycle() {
  useEffect(() => {
    const flush = () => {
      void flushPendingSave();
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flush();
    };

    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      flush();
    };
  }, []);
}
