import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut, Download, Navigation } from 'lucide-react';
import type { PDFDocumentProxy, PDFDocumentLoadingTask, RenderTask, TextLayer } from 'pdfjs-dist';
import source from 'pdfjs-dist/legacy/build/pdf.mjs?url';
import type * as PdfJs from 'pdfjs-dist';
import { extractFromDocument, extractPdfText, loadPdfWorker } from '@/domain/services/pdf-extractor';
import { runAtsReview, type AtsCheck, type AtsReport } from '@/domain/services/ats-diagnostic';
import { sha256Hex } from '@/utils/sha256';
import type { ResumeProfile } from '@/domain/schemas/resume.schema';
import type { ResumeVersion } from '@/domain/schemas/resume-version.schema';

const STATUS_LABEL: Record<AtsCheck['status'], string> = {
  ok: 'Correcto',
  issue: 'Hallazgo',
  suggestion: 'Sugerencia',
  not_evaluable: 'Sin evaluar',
  omitted: 'Omitido',
};

const ORIGIN_LABEL: Record<string, string> = {
  pdf: 'PDF',
  editor: 'Editor',
  suggestion: 'Sugerencia',
};

interface AtsState {
  blobHash?: string;
  identity: string;
  report: AtsReport;
  text: string;
}

// Se conserva únicamente el código estático. Cada revisión recibe un worker nuevo.
const loadWorker = loadPdfWorker;
let retry = 0;
async function engine() {
  const url = retry ? source + '?retry=' + retry : source;
  try {
    const module: typeof PdfJs = await import(/* @vite-ignore */ url);
    return module;
  } catch (error) {
    retry++;
    throw error;
  }
}
export default function PdfReview({
  file,
  close,
  download,
  notice,
  profile,
  version,
  identity,
  onNavigate,
}: {
  notice: string;
  file: Blob;
  close: () => void;
  download: () => void;
  profile: ResumeProfile;
  version: ResumeVersion;
  identity: string;
  onNavigate?: (target: string) => void;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const area = useRef<HTMLDivElement>(null);
  const pageHost = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState<{ pdf: PDFDocumentProxy; engine: typeof PdfJs } | undefined>();
  const [attempt, setAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [width, setWidth] = useState(0);
  const [ready, setReady] = useState(false);
  const [ats, setAts] = useState<AtsState>();
  const [fileHash, setFileHash] = useState('');
  const [readerFailure, setReaderFailure] = useState<'worker' | 'document'>();
  const [extractError, setExtractError] = useState('');
  const [checking, setChecking] = useState(false);
  const [copied, setCopied] = useState(false);
  const identityRef = useRef(identity);
  identityRef.current = identity;
  const extractSequence = useRef(0);

  useEffect(() => {
    let active = true;
    setFileHash('');
    void sha256Hex(file).then((hash) => {
      if (active) setFileHash(hash);
    });
    return () => {
      active = false;
    };
  }, [file]);

  useEffect(() => {
    extractSequence.current++;
    setAts(undefined);
    setReaderFailure(undefined);
    setExtractError('');
    setChecking(false);
    setCopied(false);
  }, [file, identity]);

  useEffect(() => {
    const dialog = modal.current!;
    dialog.showModal();
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(area.current!);
    return () => {
      observer.disconnect();
      dialog.close();
    };
  }, []);

  useEffect(() => {
    let active = true;
    let task: PDFDocumentLoadingTask | undefined;
    let workerUrl: string | undefined;
    async function open() {
      const [lib, copy, code] = await Promise.all([engine(), file.arrayBuffer(), loadWorker()]);
      if (!active) return;
      workerUrl = URL.createObjectURL(code);
      lib.GlobalWorkerOptions.workerSrc = workerUrl;
      task = lib.getDocument({ data: new Uint8Array(copy), useWorkerFetch: false, useSystemFonts: true });
      const pdf = await task.promise;
      if (active) setLoaded({ pdf, engine: lib });
    }
    void open().catch(() => {
      if (active) setFailed(true);
    });
    return () => {
      active = false;
      void task?.destroy().catch(() => {});
      if (workerUrl) URL.revokeObjectURL(workerUrl);
    };
  }, [file, attempt]);

  useEffect(() => {
    if (!loaded || !width || failed) return;
    const host = pageHost.current!;
    const viewportArea = area.current!;
    let active = true;
    let task: RenderTask | undefined;
    let textLayer: TextLayer | undefined;
    setReady(false);
    async function paint() {
      const sheet = await loaded!.pdf.getPage(page);
      if (!active) return;
      const scale = (width * zoom) / sheet.getViewport({ scale: 1 }).width;
      const viewport = sheet.getViewport({ scale });
      const ratio = Math.min(
        Math.max(1.5, window.devicePixelRatio || 1),
        2,
        Math.sqrt(5500000 / (viewport.width * viewport.height)),
      );
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width * ratio);
      canvas.height = Math.floor(viewport.height * ratio);
      canvas.setAttribute('aria-hidden', 'true');
      const layer = document.createElement('div');
      layer.className = 'pdf-text';
      layer.style.setProperty('--total-scale-factor', String(scale));
      host.style.width = viewport.width + 'px';
      host.style.height = viewport.height + 'px';
      host.replaceChildren(canvas, layer);
      viewportArea.scrollTo(0, 0);
      task = sheet.render({ canvas, viewport, transform: [ratio, 0, 0, ratio, 0, 0] });
      textLayer = new loaded!.engine.TextLayer({
        container: layer,
        viewport,
        textContentSource: sheet.streamTextContent(),
      });
      await Promise.all([task.promise, textLayer.render()]);
      if (active) setReady(true);
    }
    void paint().catch(() => {
      if (active) setFailed(true);
    });
    return () => {
      active = false;
      task?.cancel();
      textLayer?.cancel();
      host.replaceChildren();
    };
  }, [loaded, page, width, zoom, failed]);

  const extract = async () => {
    const requestIdentity = identity;
    const sequence = ++extractSequence.current;
    setExtractError('');
    setCopied(false);
    setChecking(true);
    try {
      const result = loaded
        ? { ...(await extractFromDocument(loaded.pdf)), blobHash: await sha256Hex(file) }
        : await extractPdfText(file);
      if (
        sequence !== extractSequence.current ||
        identityRef.current !== requestIdentity
      ) {
        return;
      }
      if (result.error && !result.totalPages && !result.pages.length) {
        setAts(undefined);
        setReaderFailure(result.errorKind ?? 'document');
        return;
      }
      setReaderFailure(undefined);
      const report = runAtsReview({
        pages: result.pages,
        totalPages: result.totalPages,
        pageErrors: result.pageErrors,
        extractionError: result.error ?? null,
        extractionErrorKind: result.errorKind,
        profile,
        version,
      });
      const text = result.pages
        .map((p) => `Página ${p.pageNumber}:\n${p.text}`)
        .join('\n');
      setAts({ blobHash: result.blobHash, identity: requestIdentity, report, text });
    } catch {
      if (sequence === extractSequence.current) {
        setExtractError('No se pudo extraer el texto del PDF.');
      }
    } finally {
      if (sequence === extractSequence.current) setChecking(false);
    }
  };

  const copyText = async () => {
    if (!ats?.text) return;
    try {
      await navigator.clipboard.writeText(ats.text);
      setCopied(true);
    } catch {
      setExtractError('No se pudo copiar el texto. Podés seleccionarlo manualmente.');
    }
  };

  return createPortal(
    <dialog
      className="pdf-review"
      ref={modal}
      aria-label="PDF final"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <header>
        <button className="ed-small-btn" onClick={close}>
          Volver a editar
        </button>
        <button className="ed-small-btn pdf-primary" onClick={download}>
          <Download size={16} />
          Descargar PDF
        </button>
        <button
          className="ed-small-btn"
          disabled={checking}
          onClick={() => void extract()}
        >
          {checking ? 'Analizando PDF…' : 'Texto extraído'}
        </button>
      </header>
      
      {notice && (
        <div className="pdf-success" role="status">
          {notice}
        </div>
      )}
      
      {extractError && (
        <div className="pdf-success" role="alert">
          {extractError}
        </div>
      )}
      
      {readerFailure && (
        <section className="pdf-ats-panel" role="region" aria-label="Revisión ATS local">
          <p className="pdf-ats-summary" role="status">
            {failed
              ? 'No pudimos mostrar ni revisar tu PDF. Podés reintentar o descargar el archivo.'
              : 'No pudimos iniciar la revisión. Volvé a pulsar Texto extraído para reintentar.'}
          </p>
          <details>
            <summary>Detalle técnico</summary>
            {readerFailure === 'worker'
              ? 'No se pudo iniciar el lector de PDF.'
              : 'El lector no pudo abrir el documento.'}
          </details>
        </section>
      )}
      {ats?.identity === identity && (
        <section className="pdf-ats-panel" role="region" aria-label="Revisión ATS local">
          <h3>Revisión ATS local</h3>
          <p className="pdf-ats-summary" role="status">
            {(() => {
              const s = ats.report.summary;
              const parts = [
                `${s.issues} ${s.issues === 1 ? 'hallazgo' : 'hallazgos'}`,
                `${s.suggestions} ${s.suggestions === 1 ? 'sugerencia' : 'sugerencias'}`,
                `${s.ok} ${s.ok === 1 ? 'comprobación correcta' : 'comprobaciones correctas'}`,
              ];
              const tail: string[] = [];
              if (s.notEvaluable > 0) tail.push(`${s.notEvaluable} sin evaluar`);
              if (s.omitted > 0) tail.push(`${s.omitted} ${s.omitted === 1 ? 'omitida' : 'omitidas'}`);
              const counts = tail.length ? [...parts, ...tail].join(', ') : `${parts[0]}, ${parts[1]} y ${parts[2]}`;
              const pages =
                ats.report.totalPages > 0
                  ? ats.report.pagesRead === 1 && ats.report.totalPages === 1
                    ? 'Se leyó 1 de 1 página.'
                    : `Se leyeron ${ats.report.pagesRead} de ${ats.report.totalPages} ${ats.report.totalPages === 1 ? 'página' : 'páginas'}.`
                  : ats.report.pagesRead > 0
                    ? ats.report.pagesRead === 1
                      ? 'Se leyó 1 página.'
                      : `Se leyeron ${ats.report.pagesRead} páginas.`
                    : '';
              return pages ? `${counts}. ${pages}` : `${counts}.`;
            })()}
          </p>
          <ul className="pdf-ats-checks">
            {ats.report.checks.map((check) => (
              <li key={check.id} data-check={check.id} data-status={check.status}>
                <div className="pdf-ats-check-head">
                  <strong>{check.label}</strong>
                  <span className={`pdf-ats-badge pdf-ats-${check.status}`}>
                    {STATUS_LABEL[check.status]}
                  </span>
                </div>
                {check.note && <p className="pdf-ats-note">{check.note}</p>}
                {check.findings.map((finding, index) => (
                  <div
                    key={`${check.id}-${finding.id}-${index}`}
                    className="pdf-ats-finding"
                    data-severity={finding.severity}
                    data-origin={finding.origin}
                  >
                    <strong>{finding.title}</strong>
                    <span className="pdf-ats-origin">
                      {ORIGIN_LABEL[finding.origin] ?? finding.origin}
                    </span>
                    <p>{finding.explanation}</p>
                    {finding.action && (
                      <p className="pdf-ats-action">Acción sugerida: {finding.action}</p>
                    )}
                    {finding.target && onNavigate && (
                      <button
                        type="button"
                        className="ed-small-btn pdf-ats-goto"
                        onClick={() => onNavigate(finding.target as string)}
                      >
                        <Navigation size={12} aria-hidden="true" /> Ir al campo
                      </button>
                    )}
                  </div>
                ))}
              </li>
            ))}
          </ul>
          <div className="pdf-text-panel" role="region" aria-label="Texto extraído del PDF">
            <div className="pdf-text-head">
              <h4>Texto extraído</h4>
              {ats.text && (
                <button className="ed-small-btn" onClick={() => void copyText()}>
                  {copied ? 'Texto copiado' : 'Copiar texto'}
                </button>
              )}
            </div>
            <pre className="pdf-text-pre">
              {ats.text ||
                'No hay texto recuperable. El diagnóstico técnico está arriba y podés descargar el PDF.'}
            </pre>
          </div>
        </section>
      )}
      
      {loaded && !failed && (
        <div className="pdf-tools">
          <div>
            <button
              className="ed-small-btn"
              aria-label="Página anterior"
              disabled={page === 1}
              onClick={() => setPage(page - 1)}
            >
              <ChevronLeft size={17} />
            </button>
            <span aria-live="polite">Página {page} de {loaded.pdf.numPages}</span>
            <button
              className="ed-small-btn"
              aria-label="Página siguiente"
              disabled={page === loaded.pdf.numPages}
              onClick={() => setPage(page + 1)}
            >
              <ChevronRight size={17} />
            </button>
          </div>
          <div>
            <button
              className="ed-small-btn"
              aria-label="Reducir PDF"
              disabled={zoom <= 0.5}
              onClick={() => setZoom(zoom - 0.25)}
            >
              <ZoomOut size={16} />
            </button>
            <button className="ed-small-btn" onClick={() => setZoom(1)}>
              Ajustar al ancho
            </button>
            <button
              className="ed-small-btn"
              aria-label="Ampliar PDF"
              disabled={zoom >= 3}
              onClick={() => setZoom(zoom + 0.25)}
            >
              <ZoomIn size={16} />
            </button>
          </div>
        </div>
      )}
      
      <div className="pdf-area" ref={area} tabIndex={0} aria-label="Página del documento" role="region" aria-live="polite">
        {failed ? (
          <div role="alert">
            {!readerFailure && (
              <p>
                {loaded
                  ? 'El visor no pudo dibujar la página. Podés revisar el texto o descargar el PDF.'
                  : 'El visor no pudo abrir el PDF. Podés descargarlo o reintentar.'}
              </p>
            )}
            <button className="ed-small-btn" onClick={() => {
              extractSequence.current++;
              setChecking(false);
              setReaderFailure(undefined);
              setExtractError('');
              setFailed(false);
              setReady(false);
              setLoaded(undefined);
              setAttempt(attempt + 1);
            }}>
              Reintentar
            </button>
          </div>
        ) : (
          !ready && <span role="status">Preparando la página…</span>
        )}
        <div
          className="pdf-sheet"
          data-ready={ready && !failed}
          data-blob-hash={fileHash}
          ref={pageHost}
        />
      </div>
    </dialog>,
    document.body,
  );
}
