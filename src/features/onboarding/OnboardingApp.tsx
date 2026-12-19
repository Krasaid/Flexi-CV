import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { getAllProfiles } from '@/infrastructure/database/profile-repository';
import { useResumeStore } from '@/stores/resume-store';
import {
  parseBackupFile,
  inspectBackupImport,
  formatImportConfirmationMessage,
  importBackup,
} from '@/infrastructure/storage/backup-service';
import { firstJobOrder, type SectionKey } from '@/domain/schemas/resume-version.schema';
import type { ResumeProfile } from '@/domain/schemas/resume.schema';

const TemporaryEditor = lazy(() => import('../editor/EditorApp'));

type Goal = 'first-job' | 'experienced' | 'career-change' | 'import';

const goalOptions: Array<{
  id: Exclude<Goal, 'import'>;
  title: string;
  description: string;
  hint: string;
}> = [
  {
    id: 'first-job',
    title: 'Busco mi primer empleo',
    description: 'Destacá tus estudios, proyectos, voluntariado y habilidades.',
    hint: 'Ideal si todavía no tenés experiencia formal.',
  },
  {
    id: 'experienced',
    title: 'Ya tengo experiencia',
    description: 'Organizá tu trayectoria laboral y logros de forma clara.',
    hint: 'Ideal si ya trabajaste o hiciste pasantías.',
  },
  {
    id: 'career-change',
    title: 'Quiero cambiar de rumbo',
    description: 'Mostrá las habilidades y experiencias que sí se trasladan.',
    hint: 'Ideal si buscás un área distinta.',
  },
];

const experiencedOrder: SectionKey[] = [
  'personalInfo',
  'professionalSummary',
  'workExperience',
  'education',
  'skills',
  'projects',
  'languages',
  'certifications',
  'volunteerExperience',
  'references',
  'additionalInformation',
];
const careerChangeOrder: SectionKey[] = [
  'personalInfo',
  'professionalSummary',
  'skills',
  'projects',
  'workExperience',
  'education',
  'languages',
  'certifications',
  'volunteerExperience',
  'references',
  'additionalInformation',
];

function orderForGoal(goal: Goal): SectionKey[] | undefined {
  if (goal === 'first-job') return firstJobOrder;
  if (goal === 'experienced') return experiencedOrder;
  if (goal === 'career-change') return careerChangeOrder;
  return undefined;
}

function formatDate(iso: string) {
  try {
    return new Intl.DateTimeFormat('es-SV', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function profileName(p: ResumeProfile) {
  const name = [p.personalInfo.firstName, p.personalInfo.lastName].filter(Boolean).join(' ').trim();
  return name || 'Currículum sin nombre';
}

export default function OnboardingApp() {
  const { createNewResume, openProfile, hydrate } = useResumeStore();
  const [temporaryEditor, setTemporaryEditor] = useState(false);
  function showEditor() {
    if (useResumeStore.getState().persistenceEnabled) {
      window.location.href = '/editor';
      return;
    }
    // Navegar con recarga destruiría el perfil que solo existe en memoria.
    window.history.replaceState(null, '', '/editor');
    setTemporaryEditor(true);
  }
  const [profiles, setProfiles] = useState<ResumeProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedGoal, setSelectedGoal] = useState<Goal>('first-job');
  const [mode, setMode] = useState<'choose' | 'existing'>('choose');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorDetail, setErrorDetail] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    (async () => {
      try {
        const all = await getAllProfiles();
        setProfiles(all);
        if (all.length > 0) setMode('existing');
      } catch {
        // sin bloqueo
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const latest = useMemo(() => profiles[0] ?? null, [profiles]);

  async function handleContinueExisting() {
    if (!latest) return;
    setBusy(true);
    setError(null);
    try {
      await hydrate();
      await openProfile(latest.id);
      showEditor();
    } catch (e) {
      setError('No pudimos abrir tu currículum guardado. Reintentá; si sigue fallando, importá tu respaldo JSON.');
      setErrorDetail(e instanceof Error ? e.message : null);
      setBusy(false);
    }
  }

  async function handleCreate() {
    if (selectedGoal === 'import') {
      fileRef.current?.click();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await hydrate();
      await createNewResume({ name: 'Mi currículum', sectionOrder: orderForGoal(selectedGoal) });
      showEditor();
    } catch (e) {
      setError('No pudimos crear tu currículum. Reintentá en unos segundos.');
      setErrorDetail(e instanceof Error ? e.message : null);
      setBusy(false);
    }
  }

  async function handleImportFile(file: File | null) {
    if (!file) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const backup = await parseBackupFile(file);
      const inspection = await inspectBackupImport(backup);
      const ok = window.confirm(formatImportConfirmationMessage(backup, inspection));
      if (!ok) {
        setBusy(false);
        return;
      }
      await importBackup(backup);
      await hydrate();
      await openProfile(backup.profile.id);
      setNotice(
        inspection.hadOrphanPhoto
          ? 'Respaldo importado correctamente. El archivo no incluía la fotografía, así que se recuperó el contenido sin foto.'
          : 'Respaldo importado correctamente.',
      );
      showEditor();
    } catch (e) {
      setError('El archivo no tiene un formato válido de respaldo de Flexi CV. Verificá que sea el JSON exportado desde Flexi CV e intentá de nuevo.');
      setErrorDetail(e instanceof Error && !/no tiene un formato válido/.test(e.message) ? e.message : null);
      setBusy(false);
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  if (temporaryEditor) {
    return <Suspense fallback={<p>Cargando editor…</p>}><TemporaryEditor /></Suspense>;
  }
  return (
    <main id="contenido" className="onb-root">
      <style>{`
        .onb-root { min-height: 100vh; min-height: 100dvh; background: var(--background); color: var(--text-primary); }
        .onb-header { border-bottom: 1px solid var(--border); background: rgba(245,247,243,0.92); backdrop-filter: blur(10px); position: sticky; top: 0; z-index: 10; }
        .onb-header-inner { min-height: 72px; display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
        .onb-brand { display: inline-flex; align-items: center; gap: 0.6rem; min-height: 44px; font-weight: 700; color: var(--text-primary); }
        .onb-brand img { display: block; width: 136px; height: auto; aspect-ratio: 136 / 40; }
        @media (max-width: 420px) { .onb-brand img { width: 119px; } }
        .onb-back { display: inline-flex; align-items: center; min-height: 44px; padding: 0.4rem 0.2rem; color: var(--text-secondary); font-size: 0.875rem; font-weight: 700; }
        .onb-back:hover { color: var(--primary); text-decoration: underline; text-underline-offset: 4px; }
        .onb-shell { display: grid; gap: 2rem; padding: 2rem 0 4rem; align-items: start; }
        .onb-intro { max-width: 520px; }
        .onb-eyebrow { display: inline-flex; align-items: center; min-height: 32px; padding: 0.35rem 0.85rem; border-radius: 999px; background: var(--mint-strong); color: var(--primary); font-size: 0.8125rem; font-weight: 700; }
        .onb-title { margin: 1rem 0 0; font-size: clamp(2.25rem, 7vw, 4rem); line-height: 1.02; letter-spacing: -0.045em; font-weight: 700; text-wrap: balance; }
        .onb-title em { font-family: var(--font-serif); font-style: italic; font-weight: 400; letter-spacing: -0.02em; }
        .onb-lead { margin: 1rem 0 0; max-width: 46ch; color: var(--text-secondary); line-height: 1.65; font-size: 1rem; }
        .onb-steps { list-style: none; margin: 1.75rem 0 0; padding: 0; display: grid; gap: 0.1rem; }
        .onb-steps li { display: flex; align-items: center; gap: 0.75rem; min-height: 40px; color: var(--text-muted); font-size: 0.875rem; }
        .onb-steps li.active { color: var(--text-primary); font-weight: 700; }
        .onb-step-num { display: inline-grid; place-items: center; width: 26px; height: 26px; border-radius: 999px; border: 1px solid var(--border-strong); background: var(--surface); font-size: 0.75rem; font-weight: 700; flex: none; }
        .onb-steps li.active .onb-step-num { background: var(--primary); border-color: var(--primary); color: #fff; }
        .onb-note { display: flex; align-items: flex-start; gap: 0.5rem; margin-top: 1.5rem; padding: 0.85rem 0.9rem; border: 1px solid var(--border); border-radius: 14px; background: var(--mint); color: var(--text-secondary); font-size: 0.8125rem; line-height: 1.5; }
        .onb-note svg { flex: none; margin-top: 0.12rem; color: var(--primary); }
        .onb-panel { padding: 1.25rem; border: 1px solid var(--border); border-radius: var(--radius-card); background: var(--surface); box-shadow: var(--shadow-card); }
        .onb-panel-head { margin-bottom: 1.1rem; }
        .onb-panel-kicker { margin: 0; color: var(--primary); font-size: 0.75rem; font-weight: 700; letter-spacing: 0.04em; }
        .onb-progress { height: 4px; margin-top: 0.65rem; border-radius: 999px; background: var(--mint-strong); overflow: hidden; }
        .onb-progress span { display: block; width: 50%; height: 100%; border-radius: inherit; background: var(--primary); }
        .onb-alert { margin-top: 0.9rem; padding: 0.85rem 0.9rem; border-radius: 12px; background: #FBF2F2; border: 1px solid #E4BFC0; color: var(--danger); font-size: 0.875rem; }
        .onb-notice { margin-top: 0.9rem; padding: 0.85rem 0.9rem; border-radius: 12px; background: var(--mint); border: 1px solid var(--border); color: var(--primary); font-size: 0.875rem; }
        .onb-saved { padding: 1rem; border: 1px solid var(--border); border-radius: 16px; background: var(--mint); }
        .onb-saved-top { display: flex; justify-content: space-between; gap: 1rem; flex-wrap: wrap; align-items: flex-start; }
        .onb-saved-label { margin: 0; font-size: 0.7rem; font-weight: 700; color: var(--primary); text-transform: uppercase; letter-spacing: 0.08em; }
        .onb-saved h2 { margin: 0.35rem 0 0; font-size: 1.15rem; letter-spacing: -0.02em; }
        .onb-saved p.onb-saved-date { margin: 0.3rem 0 0; color: var(--text-secondary); font-size: 0.85rem; }
        .onb-actions { display: flex; gap: 0.65rem; flex-wrap: wrap; align-items: center; }
        .onb-saved .onb-actions { margin-top: 1rem; }
        .onb-goal-list { display: grid; gap: 0.7rem; margin-top: 1rem; }
        .onb-goal { text-align: left; width: 100%; padding: 1rem; border: 1px solid var(--border-strong); border-radius: 16px; background: var(--surface); cursor: pointer; transition: background-color 160ms ease, border-color 160ms ease, box-shadow 160ms ease, transform 160ms ease; }
        .onb-goal:hover { border-color: var(--primary); background: #FAFCFA; transform: translateY(-1px); }
        .onb-goal[aria-pressed="true"] { background: var(--mint); border-color: var(--selection-border); box-shadow: inset 0 0 0 1px var(--selection-border); }
        .onb-goal-top { display: flex; justify-content: space-between; gap: 0.75rem; align-items: center; }
        .onb-goal-icon { width: 38px; height: 38px; border-radius: 11px; background: var(--background); display: inline-grid; place-items: center; color: var(--text-secondary); }
        .onb-goal[aria-pressed="true"] .onb-goal-icon { background: var(--mint-strong); color: var(--primary); }
        .onb-goal-check { width: 22px; height: 22px; border-radius: 999px; border: 1.5px solid var(--control-border); background: var(--surface); display: inline-grid; place-items: center; color: #fff; font-size: 0.72rem; flex: none; }
        .onb-goal[aria-pressed="true"] .onb-goal-check { background: var(--primary); border-color: var(--primary); }
        .onb-goal h2 { margin: 0.75rem 0 0; font-size: 1.02rem; line-height: 1.3; color: var(--text-primary); }
        .onb-goal p.onb-goal-desc { margin: 0.35rem 0 0; color: var(--text-secondary); line-height: 1.55; font-size: 0.875rem; }
        .onb-goal p.onb-goal-hint { margin: 0.45rem 0 0; color: var(--text-muted); line-height: 1.5; font-size: 0.78rem; }
        .onb-create-actions { margin-top: 1.25rem; display: flex; gap: 0.65rem; flex-wrap: wrap; align-items: center; }
        .onb-legal { margin: 1rem 0 0; font-size: 0.8rem; color: var(--text-muted); line-height: 1.6; }
        @media (min-width: 900px) {
          .onb-shell { grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr); gap: 4rem; padding-top: 3.5rem; }
          .onb-intro { position: sticky; top: 108px; }
          .onb-panel { padding: 1.75rem; }
        }
      `}</style>

      <header className="onb-header">
        <div className="container-page onb-header-inner">
          <a href="/" className="onb-brand" aria-label="Flexi CV inicio">
            <img src="/brand/flexicv-nav.svg" width={136} height={40} alt="" />
          </a>
          <a href="/" className="onb-back">Volver al inicio</a>
        </div>
      </header>

      <div className="container-page onb-shell">
        <aside className="onb-intro">
          <span className="onb-eyebrow">Empezar</span>
          <h1 className="onb-title">Empecemos por <em>conocerte.</em></h1>
          <p className="onb-lead">
            Elegí la opción que mejor describe tu situación. Siempre podrás cambiar la información después.
          </p>
          <ol className="onb-steps" aria-label="Pasos para preparar tu currículum">
            <li className="active"><span className="onb-step-num">1</span> Elegí tu punto de partida</li>
            <li><span className="onb-step-num">2</span> Completá tu información</li>
            <li><span className="onb-step-num">3</span> Revisá y descargá tu CV</li>
          </ol>
          <p className="onb-note">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>
            <span>Tus datos se guardan localmente en este dispositivo. No necesitás crear una cuenta.</span>
          </p>
        </aside>

        <section className="onb-panel" aria-label="Opciones para empezar">
          <div className="onb-panel-head">
            <p className="onb-panel-kicker">Paso 1 de 2 · Tu punto de partida</p>
            <div className="onb-progress" aria-hidden="true"><span /></div>
          </div>

          {error && (
            <div role="alert" className="onb-alert">
              {error}
              {errorDetail && (
                <details style={{ marginTop: '0.35rem' }}>
                  <summary style={{ cursor: 'pointer' }}>Detalle técnico</summary>
                  <code style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{errorDetail}</code>
                </details>
              )}
            </div>
          )}
          {notice && <div role="status" className="onb-notice">{notice}</div>}

          {!loading && mode === 'existing' && latest && (
            <section className="onb-saved" aria-labelledby="saved-title">
              <div className="onb-saved-top">
                <div>
                  <p className="onb-saved-label">Currículum guardado</p>
                  <h2 id="saved-title">{profileName(latest)}</h2>
                  <p className="onb-saved-date">Última modificación: {formatDate(latest.updatedAt)}</p>
                </div>
              </div>
              <div className="onb-actions">
                <button className="btn btn-primary" type="button" onClick={() => void handleContinueExisting()} disabled={busy}>
                  Continuar mi currículum
                </button>
                <button className="btn btn-secondary" type="button" onClick={() => setMode('choose')} disabled={busy}>
                  Crear uno nuevo
                </button>
                <button className="btn btn-ghost" type="button" onClick={() => fileRef.current?.click()} disabled={busy}>
                  Importar respaldo
                </button>
              </div>
            </section>
          )}

          {(!loading && (mode === 'choose' || !latest)) && (
            <section aria-label="Elegí tu punto de partida">
              <div className="onb-goal-list">
                {goalOptions.map((option) => {
                  const selected = selectedGoal === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => setSelectedGoal(option.id)}
                      aria-pressed={selected}
                      className="onb-goal"
                    >
                      <div className="onb-goal-top">
                        <span className="onb-goal-icon" aria-hidden="true">
                          {option.id === 'first-job' ? (
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 3 13.8 7.2 18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8L12 3Z"/><path d="M19 15l.8 1.8 1.7.7-1.7.7-.8 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8Z"/></svg>
                          ) : option.id === 'experienced' ? (
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5h8v2"/><path d="M3 12h18"/></svg>
                          ) : (
                            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M16 3h5v5"/><path d="M4 20 21 3"/><path d="M21 16v5h-5"/><path d="M15 15 21 21"/><path d="M4 4l5 5"/></svg>
                          )}
                        </span>
                        <span className="onb-goal-check" aria-hidden="true">{selected ? '✓' : ''}</span>
                      </div>
                      <h2>{option.title}</h2>
                      <p className="onb-goal-desc">{option.description}</p>
                      <p className="onb-goal-hint">{option.hint}</p>
                    </button>
                  );
                })}
              </div>

              <div className="onb-create-actions">
                <button className="btn btn-primary" type="button" onClick={() => void handleCreate()} disabled={busy}>
                  {busy ? 'Preparando...' : 'Continuar'}
                </button>
                <button className="btn btn-ghost" type="button" onClick={() => fileRef.current?.click()} disabled={busy}>
                  Importar respaldo JSON
                </button>
                {mode === 'choose' && latest && (
                  <button className="btn btn-ghost" type="button" onClick={() => setMode('existing')} disabled={busy}>
                    Volver
                  </button>
                )}
              </div>

              <p className="onb-legal">
                No se crea un perfil vacío hasta que confirmes esta acción. Tus datos se guardan localmente en este dispositivo.
              </p>
            </section>
          )}
        </section>

        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          style={{ display: 'none' }}
          onChange={(e) => void handleImportFile(e.target.files?.[0] ?? null)}
          aria-label="Importar respaldo JSON"
        />
      </div>
    </main>
  );
}
