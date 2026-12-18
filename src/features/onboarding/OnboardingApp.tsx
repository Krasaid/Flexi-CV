import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { getAllProfiles } from '@/infrastructure/database/profile-repository';
import { useResumeStore } from '@/stores/resume-store';
import { parseBackupFile, importBackup } from '@/infrastructure/storage/backup-service';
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
      setError(e instanceof Error ? e.message : 'No se pudo abrir el currículum.');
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
      setError(e instanceof Error ? e.message : 'No se pudo crear el currículum.');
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
      const ok = window.confirm(
        `Vas a importar "${profileName(backup.profile)}". Si ya existe un perfil con el mismo identificador, se reemplazará su información local. ¿Querés continuar?`,
      );
      if (!ok) {
        setBusy(false);
        return;
      }
      await importBackup(backup);
      await hydrate();
      await openProfile(backup.profile.id);
      setNotice('Respaldo importado correctamente.');
      showEditor();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo importar el respaldo.');
      setBusy(false);
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  if (temporaryEditor) {
    return <Suspense fallback={<p>Cargando editor…</p>}><TemporaryEditor /></Suspense>;
  }
  return (
    <main id="contenido" style={{ minHeight: '100vh', background: 'var(--background)' }}>
      <header style={{ borderBottom: '1px solid var(--border)', background: 'rgba(247,247,245,0.9)', backdropFilter: 'blur(10px)' }}>
        <div className="container-page" style={{ minHeight: 72, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '1rem' }}>
          <a href="/" style={{ display: 'inline-flex', alignItems: 'center', gap: '0.7rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            <span style={{ width: 36, height: 36, borderRadius: 10, background: '#171717', color: '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.8rem' }}>FC</span>
            <span>Flexi <span style={{ color: '#A8891F' }}>CV</span></span>
          </a>
          <a href="/" style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>Volver al inicio</a>
        </div>
      </header>

      <div className="container-page" style={{ maxWidth: 980, padding: '2.5rem 0 4rem' }}>
        <p className="section-kicker">Empezar</p>
        <h1 style={{ margin: '0.9rem 0 0', fontSize: 'clamp(2rem, 5vw, 3.2rem)', lineHeight: 1.1, letterSpacing: '-0.03em' }}>
          Empecemos por conocerte.
        </h1>
        <p style={{ marginTop: '1rem', color: 'var(--text-secondary)', lineHeight: 1.75, maxWidth: 640, fontSize: '1rem' }}>
          Elegí la opción que mejor describe tu situación. Siempre podrás cambiar la información después.
        </p>

        {error && <div role="alert" style={{ marginTop: '1rem', padding: '0.9rem 1rem', borderRadius: 10, background: '#FDF7F7', border: '1px solid #F1D2D2', color: '#8F1D1D', fontSize: '0.9rem' }}>{error}</div>}
        {notice && <div role="status" style={{ marginTop: '1rem', padding: '0.9rem 1rem', borderRadius: 10, background: '#F4F8F2', border: '1px solid #D9E6D4', color: '#3E5C35', fontSize: '0.9rem' }}>{notice}</div>}

        {!loading && mode === 'existing' && latest && (
          <section className="surface-card" style={{ marginTop: '1.75rem', padding: '1.25rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', flexWrap: 'wrap', alignItems: 'flex-start' }}>
              <div>
                <p style={{ margin: 0, fontSize: '0.78rem', fontWeight: 600, color: '#8A6D1D', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Currículum guardado</p>
                <h2 style={{ margin: '0.45rem 0 0', fontSize: '1.2rem', letterSpacing: '-0.01em' }}>{profileName(latest)}</h2>
                <p style={{ margin: '0.35rem 0 0', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>Última modificación: {formatDate(latest.updatedAt)}</p>
              </div>
              <div style={{ display: 'flex', gap: '0.75rem', flexWrap: 'wrap' }}>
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
            </div>
          </section>
        )}

        {(!loading && (mode === 'choose' || !latest)) && (
          <section style={{ marginTop: '2rem' }}>
            <div style={{ display: 'grid', gap: '1rem', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))' }}>
              {goalOptions.map((option) => {
                const selected = selectedGoal === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onClick={() => setSelectedGoal(option.id)}
                    aria-pressed={selected}
                    className="surface-card"
                    style={{
                      textAlign: 'left',
                      padding: '1.25rem',
                      borderColor: selected ? '#C9A93A' : 'var(--border)',
                      boxShadow: selected ? '0 0 0 3px rgba(212,175,55,0.12), var(--shadow-card)' : 'var(--shadow-card)',
                      background: selected ? '#FFFDF7' : 'var(--surface)',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.75rem', alignItems: 'flex-start' }}>
                      <span style={{ width: 42, height: 42, borderRadius: 12, background: selected ? '#FBF3D7' : 'var(--surface-secondary)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: selected ? '#8A6D1D' : '#5E5E5A' }} aria-hidden="true">
                        {option.id === 'first-job' ? (
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 3 13.8 7.2 18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8L12 3Z"/><path d="M19 15l.8 1.8 1.7.7-1.7.7-.8 1.8-.7-1.8-1.8-.7 1.8-.7.7-1.8Z"/></svg>
                        ) : option.id === 'experienced' ? (
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5h8v2"/><path d="M3 12h18"/></svg>
                        ) : (
                          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M16 3h5v5"/><path d="M4 20 21 3"/><path d="M21 16v5h-5"/><path d="M15 15 21 21"/><path d="M4 4l5 5"/></svg>
                        )}
                      </span>
                      <span style={{ width: 20, height: 20, borderRadius: 999, border: `1px solid ${selected ? '#C9A93A' : '#CFCFCB'}`, background: selected ? '#D4AF37' : '#fff', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: '0.7rem', flex: 'none' }} aria-hidden="true">
                        {selected ? '✓' : ''}
                      </span>
                    </div>
                    <h2 style={{ margin: '1rem 0 0', fontSize: '1.05rem', lineHeight: 1.3, color: 'var(--text-primary)' }}>{option.title}</h2>
                    <p style={{ margin: '0.55rem 0 0', color: 'var(--text-secondary)', lineHeight: 1.7, fontSize: '0.92rem' }}>{option.description}</p>
                    <p style={{ margin: '0.75rem 0 0', color: 'var(--text-muted)', lineHeight: 1.6, fontSize: '0.8rem' }}>{option.hint}</p>
                  </button>
                );
              })}
            </div>

            <div style={{ marginTop: '1.75rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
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

            <p style={{ marginTop: '1rem', fontSize: '0.84rem', color: 'var(--text-muted)', lineHeight: 1.7, maxWidth: 640 }}>
              No se crea un perfil vacío hasta que confirmes esta acción. Tus datos se guardan localmente en este dispositivo.
            </p>
          </section>
        )}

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
