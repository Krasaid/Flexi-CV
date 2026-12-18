import { lazy, Suspense, useEffect, useState } from 'react';
import { Sparkles } from 'lucide-react';
import type { AssistantDraft, Target } from '@/domain/schemas/assistant-draft.schema';
import type { ResumeProfile } from '@/domain/schemas/resume.schema';
import { discardDraft, pendingDrafts } from '../services/assistant-draft-service';
import './entry.css';

const Wizard = lazy(() => import('../AssistantWizard'));

interface Props {
  profile: ResumeProfile;
  active: string;
  firstJob: boolean;
  persistent: boolean;
  onApplied: (target: Target, message: string) => void;
}
export default function AssistantEntryCard({
  profile,
  active,
  firstJob,
  persistent,
  onApplied,
}: Props) {
  const [pending, setPending] = useState<AssistantDraft[]>([]);
  const [opened, setOpened] = useState<{ draft?: AssistantDraft } | null>(null);
  const [error, setError] = useState(false);
  const [deleting, setDeleting] = useState(false);
  useEffect(() => {
    if (opened) return;
    let valid = true;
    pendingDrafts(profile.id, persistent).then(
      (list) => {
        if (valid) {
          setPending(list);
          setError(false);
        }
      },
      () => {
        if (valid) setError(true);
      },
    );
    return () => {
      valid = false;
    };
  }, [profile.id, persistent, opened]);
  const target =
    active === 'workExperience' || active === 'volunteerExperience' || active === 'projects'
      ? active
      : undefined;
  const home = active === 'personalInfo';
  if (!target && !(home && (firstJob || pending.length || error))) return null;
  const compact = target
    ? profile[target].length > 0
    : profile.workExperience.length + profile.projects.length + profile.volunteerExperience.length >
      0;
  async function discard(d: AssistantDraft) {
    if (!window.confirm('¿Descartar esta experiencia sin terminar?')) return;
    setDeleting(true);
    try {
      await discardDraft(d, persistent);
      setPending((list) => list.filter((item) => item.id !== d.id));
    } catch {
      setError(true);
    } finally {
      setDeleting(false);
    }
  }
  return (
    <section
      className={'as-entry' + (compact && !pending.length ? ' compact' : '')}
      aria-label="Ayuda para redactar"
    >
      {error && <p role="alert">No se pudo acceder al borrador local. Volvé a intentarlo.</p>}
      {pending.map((d) => (
        <div key={d.id} className="as-resume">
          <strong>Tenés una experiencia sin terminar.</strong>
          <p>
            {d.entry.name || d.borradores[0]?.texto || 'Borrador'} ·{' '}
            {new Date(d.updatedAt).toLocaleString('es-SV')}
          </p>
          <div>
            <button
              className="btn btn-secondary"
              disabled={deleting}
              onClick={() => setOpened({ draft: d })}
            >
              Continuar
            </button>
            <button className="btn btn-ghost" disabled={deleting} onClick={() => void discard(d)}>
              Descartar
            </button>
          </div>
        </div>
      ))}
      {!pending.length && !compact && (
        <>
          <strong>¿No sabés qué escribir?</strong>
          <p>
            Respondé unas preguntas sencillas y te ayudaremos a describir las actividades que
            realizaste.
          </p>
        </>
      )}
      <button
        type="button"
        className={'btn ' + (compact || pending.length ? 'btn-ghost' : 'btn-secondary')}
        onClick={() => setOpened({})}
      >
        <Sparkles size={17} aria-hidden="true" />
        {pending.length ? 'Comenzar otra' : 'Ayudarme a redactar'}
      </button>
      {opened && (
        <Suspense fallback={<p role="status">Abriendo asistente…</p>}>
          <Wizard
            saved={opened.draft}
            profile={profile}
            persistent={persistent}
            target={target ?? 'workExperience'}
            onClose={() => setOpened(null)}
            onApplied={onApplied}
          />
        </Suspense>
      )}
    </section>
  );
}
