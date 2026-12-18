import type { PDFDocumentProxy } from 'pdfjs-dist';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';

export interface PdfPageText {
  pageNumber: number;
  text: string;
}

export interface PdfPageError {
  pageNumber: number;
  message: string;
}

export interface PdfExtractionResult {
  pages: PdfPageText[];
  error?: string;
  errorKind?: 'worker' | 'document';
  totalPages?: number;
  pageErrors?: PdfPageError[];
  /** SHA-256 hex del blob que se pasó al extractor, para comprobar la identidad. */
  blobHash?: string;
}

function classifyError(message: string): 'worker' | 'document' {
  if (/worker|trabajador|dynamically imported module/i.test(message)) return 'worker';
  return 'document';
}

interface PdfTextItem {
  str?: string;
  hasEOL?: boolean;
  transform?: number[];
}

/** Reconstruye el texto de una página preservando saltos de línea. */
export function pageItemsToText(items: unknown[]): string {
  let text = '';
  let lastY: number | null = null;
  for (const raw of items as PdfTextItem[]) {
    if (!raw || typeof raw.str !== 'string') continue;
    if (!raw.str) {
      if (raw.hasEOL) text += '\n';
      continue;
    }
    const y = Array.isArray(raw.transform) ? raw.transform[5] : undefined;
    if (lastY !== null && typeof y === 'number' && Math.abs(y - lastY) > 1) {
      text += '\n';
    }
    text += raw.str;
    if (raw.hasEOL) {
      text += '\n';
      lastY = null;
    } else if (typeof y === 'number') {
      lastY = y;
    }
  }
  return text.normalize('NFC');
}

/**
 * Extrae el texto de todas las páginas de un PDF a partir de un Blob.
 * No modifica el blob original ni crea recursos persistentes.
 * Devuelve el hash del blob y el texto por página preservando el orden.
 */
async function readBlobArrayBuffer(blob: Blob): Promise<ArrayBuffer> {
  if (typeof blob.arrayBuffer === 'function') return blob.arrayBuffer();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error ?? new Error('No se pudo leer el archivo.'));
    reader.readAsArrayBuffer(blob);
  });
}

export async function extractPdfText(
  blob: Blob,
): Promise<PdfExtractionResult> {
  const bytes = await readBlobArrayBuffer(blob);
  const hash = [...new Uint8Array(
    await crypto.subtle.digest('SHA-256', bytes),
  )].map((b) => b.toString(16).padStart(2, '0')).join('');

  let pdf: PDFDocumentProxy;
  try {
    const task = getDocument({
      data: new Uint8Array(bytes),
      useSystemFonts: false,
      useWasm: false,
    });
    pdf = await task.promise;
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return {
      pages: [],
      error: message,
      errorKind: classifyError(message),
      blobHash: hash,
    };
  }

  const pages: PdfPageText[] = [];
  const pageErrors: PdfPageError[] = [];
  const numPages = pdf.numPages;
  for (let i = 1; i <= numPages; i++) {
    try {
      const page = await pdf.getPage(i);
      const { items } = await page.getTextContent();
      const text = pageItemsToText(items);
      pages.push({ pageNumber: i, text });
    } catch (e) {
      pageErrors.push({
        pageNumber: i,
        message: e instanceof Error ? e.message : String(e),
      });
    }
  }

  return {
    pages,
    totalPages: numPages,
    ...(pageErrors.length > 0 ? { pageErrors } : {}),
    blobHash: hash,
  };
}

/** Extrae el texto de un documento PDF.js ya abierto por el visor. */
export async function extractFromDocument(
  pdf: PDFDocumentProxy,
): Promise<PdfExtractionResult> {
  const pages: PdfPageText[] = [];
  const pageErrors: PdfPageError[] = [];
  const numPages = pdf.numPages;
  for (let i = 1; i <= numPages; i++) {
    try {
      const page = await pdf.getPage(i);
      const { items } = await page.getTextContent();
      const text = pageItemsToText(items);
      pages.push({ pageNumber: i, text });
    } catch (e) {
      pageErrors.push({
        pageNumber: i,
        message: e instanceof Error ? e.message : String(e),
      });
    }
  }
  return {
    pages,
    totalPages: numPages,
    ...(pageErrors.length > 0 ? { pageErrors } : {}),
  };
}
