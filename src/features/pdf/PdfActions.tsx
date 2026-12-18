import { useLayoutEffect, useRef, useState } from 'react';
import { Download, FileText } from 'lucide-react';
import { ExportError, forExport } from '@/domain/services/visible-resume';
import type { ResumeProfile } from '@/domain/schemas/resume.schema';
import type { ResumeVersion } from '@/domain/schemas/resume-version.schema';
import { useResumeStore } from '@/stores/resume-store';
import { downloadPdf } from '@/infrastructure/pdf/download';
import { localPhoto, PhotoError, watchPhoto } from '@/infrastructure/pdf/photo';
import PdfReview from './PdfReview';
import './pdf.css';

type Action = 'review' | 'download';
interface Result {
  file: Blob;
  name: string;
  photo?: string;
}
interface Props {
  profile: ResumeProfile;
  version: ResumeVersion;
  persistent: boolean;
  onNavigate?: (target: string) => void;
}
export default function PdfActions({ profile, version, persistent, onNavigate }: Props) {
  const [review, setReview] = useState<Result>();
  const [notice, setNotice] = useState('');
  const [error, setError] = useState<{ action: Action; message: string; photo: boolean }>();
  const cache = useRef<Result | undefined>(undefined);
  const sequence = useRef(0);
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const lastClick = useRef(0);
  useLayoutEffect(() => {
    const invalidate = () => {
      sequence.current++;
    };
    const clear = () => {
      invalidate();
      lastClick.current = 0;
      cache.current = undefined;
      lock.current = false;
      setReview(undefined);
      setBusy(false);
      setNotice('');
      setError(undefined);
    };
    clear();
    const id =
      version.sectionOrder.includes('personalInfo') &&
      !version.hiddenSections.includes('personalInfo')
        ? profile.personalInfo.photoId
        : undefined;
    const unsubscribe =
      id && version.appearance.showPhoto
        ? watchPhoto(profile.id, id, (photo) => {
            if (cache.current && cache.current.photo !== photo) clear();
          })
        : undefined;
    return () => {
      invalidate();
      unsubscribe?.();
    };
  }, [profile, version, persistent]);
  function download(result: Result) {
    const now = Date.now();
    if (now - lastClick.current < 500) return;
    lastClick.current = now;
    downloadPdf(result.file, result.name);
    setNotice('Descarga iniciada.');
  }
  async function run(action: Action, skipPhoto = false) {
    if (lock.current) return;
    const skill = document.querySelector<HTMLInputElement>('#skillInput');
    if (skill?.value.trim()) {
      skill.focus();
      setError({
        action,
        message: 'Presioná Enter para agregar la habilidad pendiente o borrá el texto.',
        photo: false,
      });
      return;
    }
    lock.current = true;
    setBusy(true);
    setError(undefined);
    setNotice('Preparando PDF…');
    const request = ++sequence.current;
    const current = () => {
      const state = useResumeStore.getState();
      return (
        sequence.current === request &&
        state.profile === profile &&
        state.version === version &&
        state.persistenceEnabled === persistent
      );
    };
    try {
      const visible = forExport(profile, version);
      const photo =
        visible.photoId && !skipPhoto ? await localPhoto(profile.id, visible.photoId) : undefined;
      if (!current()) return;
      let result = cache.current;
      if (!result || result.photo !== photo) {
        const { generatePdf } = await import('@/infrastructure/pdf/generate');
        if (!current()) return;
        const file = await generatePdf(visible, version, photo);
        if (!current()) return;
        if (photo && visible.photoId && (await localPhoto(profile.id, visible.photoId)) !== photo) {
          throw new ExportError('La fotografía cambió. Volvé a preparar el PDF.');
        }
        if (!current()) return;
        const name =
          visible.blocks
            .find((x) => x.key === 'personalInfo')
            ?.entries[0].find((x) => x.kind === 'name')?.text ?? '';
        result = { file, name, photo };
        cache.current = result;
      }
      setNotice('');
      if (action === 'review') setReview(result);
      else download(result);
    } catch (e) {
      if (!current()) return;
      setNotice('');
      setError({
        action,
        message:
          e instanceof ExportError || e instanceof PhotoError
            ? e.message
            : 'No se pudo preparar el PDF. Tus datos siguen aquí. Revisá la conexión y reintentá la carga de los recursos.',
        photo: e instanceof PhotoError,
      });
    } finally {
      if (current()) {
        setBusy(false);
        lock.current = false;
      }
    }
  }
  return (
    <>
      <div className="pdf-actions">
        <button className="ed-icon-btn" disabled={busy} onClick={() => void run('review')}>
          <FileText size={16} />
          Ver PDF final
        </button>
        <button
          className="ed-icon-btn primary"
          disabled={busy}
          onClick={() => void run('download')}
        >
          <Download size={16} />
          Descargar PDF
        </button>
      </div>
      {(notice || error) && !review && (
        <div className="pdf-notice" role={error ? 'alert' : 'status'}>
          {error?.message ?? notice}
          {error && (
            <button className="ed-small-btn" onClick={() => void run(error.action)}>
              Reintentar
            </button>
          )}
          {error?.photo && (
            <button className="ed-small-btn" onClick={() => void run(error.action, true)}>
              Continuar sin foto
            </button>
          )}
          {!busy && (
            <button
              aria-label="Cerrar aviso"
              className="ed-small-btn"
              onClick={() => {
                setNotice('');
                setError(undefined);
              }}
            >
              Cerrar
            </button>
          )}
        </div>
      )}
      {review && (
        <PdfReview
          file={review.file}
          notice={notice}
          profile={profile}
          version={version}
          identity={JSON.stringify([profile, version])}
          close={() => {
            setReview(undefined);
            setNotice('');
          }}
          download={() => {
            if (cache.current === review) download(review);
          }}
          onNavigate={(target) => {
            setReview(undefined);
            setNotice('');
            onNavigate?.(target);
          }}
        />
      )}
    </>
  );
}
