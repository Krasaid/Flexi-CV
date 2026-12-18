import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Sparkles, X, ChevronLeft } from 'lucide-react';
import { bancoLocal, cargarBanco, obtenerUrlBancoPublico } from '@/infrastructure/catalog/catalogo';
import type { Banco } from '@/infrastructure/catalog/banco';
import type { AssistantDraft, Target } from '@/domain/schemas/assistant-draft.schema';
import type { ResumeProfile } from '@/domain/schemas/resume.schema';
import { useResumeStore } from '@/stores/resume-store';
import { useAssistantDraft } from './hooks/useAssistantDraft';
import {
  approved,
  generate,
  startDraft,
  suggestSkills,
  targets,
  validateActivities,
} from './services/assistant-service';
import { incorporate, summarize, InvalidResumeError } from './services/assistant-mapping';
import { ActivityDetails, ActivitySelection, ProfileSelection } from './steps/Activities';
import { Review } from './steps/Review';
import { Destination, Summary, Skills } from './steps/Destination';
import './wizard.css';

interface Props {
  profile: ResumeProfile;
  target: Target;
  saved?: AssistantDraft;
  persistent: boolean;
  onClose: () => void;
  onApplied: (section: Target, message: string) => void;
}
const steps = [
  'profile',
  'activities',
  'details',
  'review',
  'destination',
  'skills',
  'summary',
] as const;
const titles = {
  profile: '¿Dónde pusiste en práctica lo que sabés hacer?',
  activities: '¿Qué actividades realizaste?',
  details: 'Contanos cómo lo hiciste.',
  review: 'Así podría verse tu experiencia.',
  destination: '¿Dónde querés agregar esta información?',
  skills: '¿Cuáles de estas habilidades también tenés?',
  summary: 'Revisá lo que vas a agregar.',
};

export default function AssistantWizard(props: Props) {
  const [bank, setBank] = useState<Banco | null>(() =>
    obtenerUrlBancoPublico() && props.saved?.revision !== bancoLocal.revision ? null : bancoLocal,
  );
  useEffect(() => {
    if (bank) return;
    let active = true;
    void cargarBanco(obtenerUrlBancoPublico()).then(({ banco }) => {
      if (active) setBank(banco);
    });
    return () => {
      active = false;
    };
  }, [bank]);
  return bank ? (
    createPortal(<WizardBody {...props} bank={bank} />, document.body)
  ) : (
    <p role="status">Preparando las preguntas…</p>
  );
}

function WizardBody({
  profile,
  target,
  saved,
  persistent,
  onClose,
  onApplied,
  bank,
}: Props & { bank: Banco }) {
  const [initial] = useState(() => {
    if (!saved) return startDraft(profile.id, target, bank.revision);
    const selected = bank.perfiles.find((p) => p.id === saved.perfilId);
    if (
      saved.perfilId &&
      saved.perfilId !== 'manual' &&
      (!selected ||
        saved.actividades.some(
          (a) =>
            a.tipo === 'opcion' && !selected.preguntas[0].opciones.some((o) => o.id === a.accionId),
        ))
    )
      return { ...saved, step: 'profile' as const };
    if (
      saved.targetEntryId &&
      !profile[saved.targetSection].some((e) => e.id === saved.targetEntryId)
    ) {
      return {
        ...saved,
        targetEntryId: undefined,
        step:
          saved.step === 'summary' || saved.step === 'skills'
            ? ('destination' as const)
            : saved.step,
      };
    }
    if (saved.step === 'summary') {
      try {
        summarize(profile, saved, selected);
      } catch {
        return { ...saved, step: 'destination' as const };
      }
    }
    return saved;
  });
  const {
    draft: d,
    change: modify,
    finish,
    busy,
    dirty,
    warning,
  } = useAssistantDraft(initial, saved, persistent);
  const [closing, setClosing] = useState(false);
  const [error, setError] = useState(
    saved?.targetEntryId && !initial.targetEntryId
      ? 'El registro anterior ya no está disponible. Revisá el destino antes de agregar las actividades.'
      : '',
  );
  const dialog = useRef<HTMLDialogElement>(null);
  const body = useRef<HTMLDivElement>(null);
  const commit = useResumeStore((state) => state.commitAssistant);
  const hidden = useResumeStore((state) => state.version?.hiddenSections.includes(d.targetSection));
  const p = bank.perfiles.find((item) => item.id === d.perfilId);
  const options = suggestSkills(
    d,
    p,
    profile.skills.map((s) => s.name),
  );
  const index = steps.indexOf(d.step);
  const title = d.step === 'activities' && p ? p.preguntas[0].texto : titles[d.step];
  const change = (next: AssistantDraft) => {
    setError('');
    modify(next);
  };
  const props = { bank, p, d, change, profile };
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    const viewport = window.visualViewport;
    const resize = () => {
      el.style.setProperty('--as-height', (viewport?.height ?? window.innerHeight) + 'px');
      el.style.setProperty('--as-top', (viewport?.offsetTop ?? 0) + 'px');
    };
    resize();
    viewport?.addEventListener('resize', resize);
    viewport?.addEventListener('scroll', resize);
    return () => {
      el.close();
      viewport?.removeEventListener('resize', resize);
      viewport?.removeEventListener('scroll', resize);
    };
  }, []);
  useEffect(() => {
    body.current?.scrollTo(0, 0);
    body.current?.focus({ preventScroll: true });
  }, [d.step, closing]);
  function requestClose() {
    if (busy) return;
    if (closing) {
      setClosing(false);
      return;
    }
    if (!dirty && !saved) onClose();
    else {
      setError('');
      setClosing(true);
    }
  }
  async function complete(action: 'save' | 'discard' | 'apply') {
    setError('');
    let count = 0;
    try {
      await finish(
        action,
        async () => {
          const result = incorporate(profile, d, p);
          count = result.count;
          await commit(d, profile, result.profile);
        },
        () => {
          onClose();
          if (action === 'apply')
            onApplied(
              d.targetSection,
              'Agregamos ' +
                count +
                (count === 1 ? ' actividad' : ' actividades') +
                ' a ' +
                targets[d.targetSection] +
                '.' +
                (hidden ? ' La sección está oculta en Personalización.' : ''),
            );
        },
      );
    } catch (failure) {
      if (failure instanceof InvalidResumeError) {
        setError(failure.message);
        return;
      }
      setError(
        'No se pudo completar la operación. Conservamos tus respuestas aquí. Revisá el almacenamiento y volvé a intentarlo.',
      );
    }
  }
  function back() {
    if (index === 0) return;
    change({
      ...d,
      step: d.step === 'summary' && !options.length ? 'destination' : steps[index - 1],
    });
  }
  function next() {
    try {
      switch (d.step) {
        case 'profile':
          if (!p && d.perfilId !== 'manual')
            throw new Error('Elegí una experiencia para continuar.');
          if (
            p &&
            d.actividades.some(
              (a) =>
                a.tipo === 'opcion' && !p.preguntas[0].opciones.some((o) => o.id === a.accionId),
            )
          )
            throw new Error(
              'Faltan actividades de esta revisión del catálogo. Retomá el borrador con conexión.',
            );
          break;
        case 'activities':
          validateActivities(d);
          break;
        case 'details':
          change(generate(bank, d));
          return;
        case 'review':
          if (!approved(d).length) throw new Error('Confirmá al menos una propuesta.');
          break;
        case 'destination':
          summarize(profile, d, p);
          if (!options.length) {
            change({ ...d, step: 'summary' });
            return;
          }
          break;
        case 'summary':
          void complete('apply');
          return;
      }
      change({ ...d, step: steps[index + 1] });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Revisá las respuestas.');
    }
  }
  const noNew = d.step === 'summary' && !summarize(profile, d, p).additions.length;
  return (
    <dialog
      className="as-dialog"
      ref={dialog}
      aria-label="Asistente de redacción"
      onCancel={(e) => {
        e.preventDefault();
        requestClose();
      }}
    >
      <header>
        <div className="as-row">
          <strong>
            <Sparkles size={18} aria-hidden="true" /> Asistente de redacción
          </strong>
          <button
            className="as-icon"
            aria-label="Cerrar asistente"
            disabled={busy}
            onClick={requestClose}
          >
            <X size={19} />
          </button>
        </div>
        {!closing && (
          <div className="as-progress">
            <span>
              Paso {index + 1} de {steps.length}
            </span>
            <progress max={steps.length} value={index + 1} aria-label="Progreso" />
          </div>
        )}
      </header>
      <div className="as-body" ref={body} tabIndex={-1}>
        {!persistent && (
          <p className="as-quote">
            Sesión temporal. Tus respuestas se perderán al recargar o cerrar esta página.
          </p>
        )}
        <h2>{closing ? '¿Querés continuar después?' : title}</h2>
        {closing ? (
          <div className="as-stack">
            <p>
              {persistent
                ? 'El borrador quedará en este dispositivo.'
                : 'Podés continuarlo mientras esta página siga abierta.'}
            </p>
            <button
              className="btn btn-primary"
              disabled={busy}
              onClick={() => void complete('save')}
            >
              Guardar y continuar después
            </button>
            <button className="btn btn-secondary" disabled={busy} onClick={requestClose}>
              Seguir editando
            </button>
            <button
              className="btn btn-danger"
              disabled={busy}
              onClick={() => void complete('discard')}
            >
              Descartar borrador
            </button>
          </div>
        ) : (
          <fieldset disabled={busy}>
            {d.step === 'profile' && <ProfileSelection {...props} />}
            {d.step === 'activities' && <ActivitySelection {...props} />}
            {d.step === 'details' && <ActivityDetails {...props} />}
            {d.step === 'review' && <Review {...props} />}
            {d.step === 'destination' && <Destination {...props} />}
            {d.step === 'skills' && <Skills {...props} options={options} />}
            {d.step === 'summary' && <Summary {...props} />}
            {hidden && ['destination', 'summary'].includes(d.step) && (
              <p>Esta sección está oculta. Podés mostrarla en Personalización.</p>
            )}
          </fieldset>
        )}
      </div>
      {(error || warning) && (
        <p className="as-error" role="alert">
          {error || 'No se pudo guardar el borrador. Tus respuestas siguen en esta ventana.'}
        </p>
      )}
      {!closing && (
        <footer>
          {index > 0 && (
            <button className="as-link" disabled={busy} onClick={back}>
              <ChevronLeft size={16} aria-hidden="true" />
              Atrás
            </button>
          )}
          <button className="btn btn-primary" disabled={busy || noNew} onClick={next}>
            {busy
              ? 'Guardando…'
              : d.step === 'summary'
                ? 'Agregar a mi currículum'
                : d.step === 'details'
                  ? 'Ver propuestas'
                  : d.step === 'skills'
                    ? 'Ver resumen'
                    : 'Continuar'}
          </button>
        </footer>
      )}
    </dialog>
  );
}
