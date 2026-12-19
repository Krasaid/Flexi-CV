/**
 * Motor de diagnóstico ATS local para Flexi CV.
 * Reglas puras que operan sobre el texto extraído del PDF y la proyección
 * visible de la versión activa. No depende de React, PDF.js ni IndexedDB.
 */

import {
  isEndDateBeforeStartDate,
  isValidEmail,
  type ResumeProfile,
} from '../schemas/resume.schema';
import type { ResumeVersion, SectionKey } from '../schemas/resume-version.schema';
import {
  effectiveResume,
  projectResume,
  type Line,
  type VisibleResume,
} from './visible-resume';

export type FindingSeverity = 'info' | 'warning' | 'error';

export type FindingOrigin = 'pdf' | 'editor' | 'suggestion';

export interface Finding {
  id: string;
  severity: FindingSeverity;
  title: string;
  explanation: string;
  action?: string;
  target?: string;
  origin: FindingOrigin;
  checkId?: CheckId;
  page?: number;
  record?: string;
}

export type CheckId =
  | 'lectura'
  | 'caracteres'
  | 'integridad'
  | 'nombre'
  | 'contacto'
  | 'fechas'
  | 'secciones'
  | 'orden'
  | 'extension'
  | 'vinietas'
  | 'duplicados'
  | 'redaccion';

export type CheckStatus = 'ok' | 'issue' | 'suggestion' | 'not_evaluable' | 'omitted';

export interface AtsCheck {
  id: CheckId;
  label: string;
  status: CheckStatus;
  findings: Finding[];
  note?: string;
}

export interface AtsPageError {
  pageNumber: number;
  message: string;
}

export interface AtsTextPage {
  pageNumber: number;
  text: string;
}

export interface AtsSummary {
  ok: number;
  issues: number;
  suggestions: number;
  notEvaluable: number;
  omitted: number;
}

export interface AtsReviewInput {
  pages: AtsTextPage[];
  totalPages?: number;
  pageErrors?: AtsPageError[];
  extractionError?: string | null;
  extractionErrorKind?: 'worker' | 'document';
  visible?: VisibleResume;
  profile?: ResumeProfile;
  version?: ResumeVersion;
  expectedName?: string;
  sectionOrder?: string[];
  bulletLimitWords?: number;
  firstJob?: boolean;
}

export interface AtsReport {
  extractedText: string;
  preservedText: string;
  pagesRead: number;
  totalPages: number;
  pageErrors: AtsPageError[];
  checks: AtsCheck[];
  findings: Finding[];
  technical: Finding[];
  suggestions: Finding[];
  summary: AtsSummary;
}

export interface ContactoOptions {
  email?: string;
  phone?: string;
}

const CHECK_LABELS: Record<CheckId, string> = {
  lectura: 'Lectura del PDF',
  caracteres: 'Caracteres recuperables',
  integridad: 'Integridad del contenido visible',
  nombre: 'Nombre legible',
  contacto: 'Datos de contacto',
  fechas: 'Fechas coherentes',
  secciones: 'Entradas completas',
  orden: 'Orden de secciones',
  extension: 'Extensión',
  vinietas: 'Largo de viñetas',
  duplicados: 'Repeticiones',
  redaccion: 'Sugerencias de redacción',
};

const SECTION_LABEL: Record<string, string> = {
  personalInfo: 'Datos personales',
  professionalSummary: 'Perfil profesional',
  workExperience: 'Experiencia laboral',
  education: 'Educación',
  projects: 'Proyectos',
  skills: 'Habilidades',
  languages: 'Idiomas',
  certifications: 'Certificaciones',
  volunteerExperience: 'Voluntariado',
  references: 'Referencias',
  additionalInformation: 'Información adicional',
};

const KIND_LABEL: Record<Line['kind'] | 'heading', string> = {
  heading: 'título de sección',
  name: 'nombre',
  contact: 'dato de contacto',
  title: 'título de entrada',
  meta: 'metadatos de entrada',
  body: 'texto de entrada',
  bullet: 'viñeta',
};

/** Extrae y normaliza el texto de todas las páginas para su uso en reglas. */
export function extractFindableText(pages: AtsTextPage[]): string {
  const texts = pages
    .slice()
    .sort((a, b) => a.pageNumber - b.pageNumber)
    .map((p) => p.text.normalize('NFC'))
    .join('\n');
  return texts.replace(/\s+/g, ' ').trim();
}

/** Texto extraído preservando líneas y orden de páginas. */
export function extractPreservedText(pages: AtsTextPage[]): string {
  return pages
    .slice()
    .sort((a, b) => a.pageNumber - b.pageNumber)
    .map((p) => p.text.normalize('NFC'))
    .join('\n');
}

function compactExact(text: string): string {
  return text.normalize('NFC').replace(/\s+/gu, '');
}

function compactKey(text: string): string {
  return compactExact(text).toLowerCase();
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function wordCount(text: string): number {
  return text.trim().split(/\s+/u).filter(Boolean).length;
}

function countOccurrences(haystack: string, needle: string): number {
  if (!needle) return 0;
  let count = 0;
  let index = 0;
  while (index < haystack.length) {
    const found = haystack.indexOf(needle, index);
    if (found === -1) break;
    count += 1;
    index = found + needle.length;
  }
  return count;
}

function findingWithCheck(checkId: CheckId, finding: Omit<Finding, 'checkId'>): Finding {
  return { ...finding, checkId };
}

function checkStatus(findings: Finding[]): CheckStatus {
  if (findings.length === 0) return 'ok';
  return findings.every((f) => f.origin === 'suggestion') ? 'suggestion' : 'issue';
}

function makeCheck(
  id: CheckId,
  findings: Finding[],
  note?: string,
): AtsCheck {
  const withId = findings.map((f) => ({ ...f, checkId: id }));
  return {
    id,
    label: CHECK_LABELS[id],
    status: checkStatus(withId),
    findings: withId,
    ...(note ? { note } : {}),
  };
}

function skipped(id: CheckId, status: 'omitted' | 'not_evaluable', note: string): AtsCheck {
  return { id, label: CHECK_LABELS[id], status, findings: [], note };
}

/** Correo y teléfono esperados según la versión visible. */
export function findContactFindings(
  extractedText: string,
  options: ContactoOptions,
): Finding[] {
  const findings: Finding[] = [];
  const text = extractedText.normalize('NFC');
  const compactText = compactKey(text);
  const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  const emails = text.match(emailRegex) || [];
  const validEmails = emails.filter(isValidEmail);
  const maybeEmails = text.match(/[^\s@]+@[^\s@]*/g) || [];

  const expectedEmail = (options.email ?? '').trim();
  if (expectedEmail) {
    if (isValidEmail(expectedEmail)) {
      if (!compactText.includes(compactKey(expectedEmail))) {
        if (maybeEmails.length > 0 && validEmails.length === 0) {
          findings.push({
            id: 'contacto-mal-formado',
            severity: 'warning',
            title: 'Correo con formato inválido en el PDF',
            explanation:
              'El correo visible del currículum aparece en el PDF sin un formato reconocible. Ejemplo esperado: nombre@dominio.com.',
            action: 'Revisar correo',
            target: 'personalInfo.email',
            origin: 'pdf',
          });
        } else {
          findings.push({
            id: 'correo-no-recuperado',
            severity: 'warning',
            title: 'No se recuperó el correo del PDF',
            explanation:
              'El correo del editor no se encontró en el texto extraído del PDF. Puede haberse cortado, ocultado o no haberse impreso.',
            action: 'Ver correo',
            target: 'personalInfo.email',
            origin: 'pdf',
          });
        }
      }
    } else {
      findings.push({
        id: 'contacto-mal-formado',
        severity: 'warning',
        title: 'Correo con formato inválido en el editor',
        explanation:
          'El correo visible no tiene un formato reconocible. Ejemplo esperado: nombre@dominio.com.',
        action: 'Revisar correo',
        target: 'personalInfo.email',
        origin: 'editor',
      });
    }
  }

  const expectedPhone = (options.phone ?? '').trim();
  const expectedDigits = expectedPhone.replace(/\D/g, '');
  if (expectedDigits.length >= 4) {
    const extractedDigits = text.replace(/\D/g, '');
    if (!extractedDigits.includes(expectedDigits)) {
      findings.push({
        id: 'telefono-no-recuperado',
        severity: 'warning',
        title: 'No se recuperó el teléfono del PDF',
        explanation:
          'El número visible del editor no aparece completo en el texto extraído, aunque use espacios, guiones o paréntesis.',
        action: 'Ver teléfono',
        target: 'personalInfo.phone',
        origin: 'pdf',
      });
    }
  }

  if (!expectedEmail && !expectedPhone) {
    if (validEmails.length === 0 && maybeEmails.length === 0) {
      findings.push({
        id: 'contacto-ausente',
        severity: 'warning',
        title: 'No se encontró correo en el PDF',
        explanation:
          'El currículum no muestra un correo recuperable en el texto del PDF.',
        action: 'Ver correo',
        target: 'personalInfo.email',
        origin: 'editor',
      });
    } else if (validEmails.length === 0) {
      findings.push({
        id: 'contacto-mal-formado',
        severity: 'warning',
        title: 'Correo con formato inválido en el PDF',
        explanation:
          'Se encontraron correos en el PDF, pero ninguno tiene un formato reconocible. Ejemplo esperado: nombre@dominio.com.',
        action: 'Revisar correo',
        target: 'personalInfo.email',
        origin: 'pdf',
      });
    }
  }

  return findings;
}

/**
 * Correo con formato inválido o ausente.
 * Con opciones compara exactamente contra el correo y teléfono esperados.
 */
export function checkContacto(
  extractedText: string,
  options?: ContactoOptions,
): Finding | null {
  if (options) return findContactFindings(extractedText, options)[0] ?? null;

  const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  const emails = extractedText.match(emailRegex) || [];
  const maybeEmails = extractedText.match(/[^\s@]+@[^\s@]*/g) || [];

  if (emails.length === 0) {
    if (maybeEmails.length > 0) {
      return {
        id: 'contacto-mal-formado',
        severity: 'warning',
        title: 'Correo con formato inválido en el PDF',
        explanation:
          'Se encontraron correos en el PDF, pero ninguno tiene un formato reconocible. Ejemplo esperado: nombre@dominio.com',
        action: 'Revisar correo',
        target: 'email',
        origin: 'pdf',
      };
    }
    return {
      id: 'contacto-ausente',
      severity: 'warning',
      title: 'No se encontró correo en el PDF',
      explanation:
        'El currículum tiene datos de contacto en el editor, pero el PDF no contiene un correo readable.',
      action: 'Ver correo',
      target: 'email',
      origin: 'pdf',
    };
  }

  const validEmails = emails.filter(isValidEmail);
  if (validEmails.length === 0) {
    return {
      id: 'contacto-mal-formado',
      severity: 'warning',
      title: 'Correo con formato inválido en el PDF',
      explanation:
        'Se encontraron correos en el PDF, pero ninguno tiene un formato recognizable. Ejemplo esperado: nombre@dominio.com',
      action: 'Revisar correo',
      target: 'email',
      origin: 'pdf',
    };
  }

  return null;
}

/** Nombre completo verificado contra la representación visible. */
export function checkNombre(extractedText: string, expectedName?: string): Finding | null {
  if (!expectedName || !expectedName.trim()) return null;

  if (!compactKey(extractedText).includes(compactKey(expectedName))) {
    return {
      id: 'nombre-no-readable',
      severity: 'info',
      title: 'No se leyó el nombre completo del PDF',
      explanation:
        'El nombre esperado no apareció en el texto extraído del PDF. Puede estar en una sección oculta o formateado distinto.',
      action: 'Ver página',
      target: undefined,
      origin: 'pdf',
    };
  }

  return null;
}

/** Viñetas: detectar si exceden el límite editorial (35 palabras). */
export function checkViñetas(extractedText: string, limitWords = 35): Finding | null {
  const matches = extractedText.match(/[-•]\s*[^\n]{36,}/g) || [];
  const firstBullet = matches[0];
  if (firstBullet) {
    const words = wordCount(firstBullet.replace(/^[-•]\s*/, ''));
    if (words > limitWords || firstBullet.length > 120) {
      return {
        id: 'viñeta-larga',
        severity: 'info',
        title: 'Viñeta con más de 35 palabras',
        explanation: `La viñeta supera las 35 palabras (aprox. ${words} palabras). Sugerencia: acortar el logro.`,
        action: 'Revisar viñeta',
        target: undefined,
        origin: 'suggestion',
      };
    }
  }
  return null;
}

function checkBulletTexts(
  bullets: { text: string; target?: string; record?: string }[],
  limitWords: number,
): Finding[] {
  const findings: Finding[] = [];
  const seen = new Set<string>();
  for (const bullet of bullets) {
    const count = wordCount(bullet.text);
    if (count <= limitWords) continue;
    const key = compactKey(bullet.text);
    if (seen.has(key)) continue;
    seen.add(key);
    findings.push({
      id: 'viñeta-larga',
      severity: 'info',
      title: `Viñeta con ${count} palabras (límite ${limitWords})`,
      explanation: `Sugerencia editorial: la viñeta tiene ${count} palabras. Acortala para que se lea mejor.`,
      action: 'Revisar viñeta',
      target: bullet.target,
      record: bullet.record,
      origin: 'suggestion',
    });
  }
  return findings;
}

/** Duplicados completos de viñetas dentro del mismo registro. */
export function checkDuplicados(extractedText: string): Finding[] {
  const findings: Finding[] = [];
  const bulletLines = extractedText
    .split('\n')
    .filter((line) => line.trim().startsWith('•'));

  const seen = new Set<string>();
  for (const line of bulletLines) {
    const normalized = line.normalize('NFC').trim();
    if (seen.has(normalized)) {
      findings.push({
        id: 'viñeta-duplicada',
        severity: 'warning',
        title: 'Viñeta duplicada detectada',
        explanation:
          'Se detectó la misma viñeta completa dos veces en el documento. Verificá si es intención del candidato o una repetición.',
        action: 'Revisar registro',
        target: undefined,
        origin: 'pdf',
      });
    }
    seen.add(normalized);
  }

  return findings;
}

/** Títulos de sección según el orden elegido (compatibilidad). */
export function checkOrdenSecciones(
  extractedText: string,
  sectionOrder: string[],
): Finding[] {
  const findings: Finding[] = [];

  for (const section of sectionOrder) {
    const sectionPattern = new RegExp(escapeRegExp(section.split(' ')[0]), 'i');
    if (!sectionPattern.test(extractedText)) {
      findings.push({
        id: 'seccion-ausente',
        severity: 'info',
        title: `Sección "${section}" no encontrada`,
        explanation:
          'La sección esperada no apareció en el texto extraído. Puede estar oculta o en otra página.',
        action: 'Ver personalización',
        target: undefined,
        origin: 'pdf',
      });
    }
  }

  return findings;
}

/** Orden real de los títulos visibles en el texto extraído. */
export function checkOrdenLectura(
  extractedText: string,
  titles: string[],
): { findings: Finding[]; missingTitles: string[] } {
  const expected = titles.map((t) => t.trim()).filter(Boolean);
  if (expected.length < 2) return { findings: [], missingTitles: [] };

  const lines = extractedText.split(/\r?\n/).map((line) => compactExact(line));
  const fullCompact = compactExact(extractedText);
  const positions = expected.map((title) => {
    const needle = compactExact(title);
    const lineIndex = lines.findIndex((line) => line === needle);
    if (lineIndex >= 0) return lineIndex;
    return fullCompact.indexOf(needle);
  });

  const missingTitles = expected.filter((_, i) => positions[i] < 0);
  if (missingTitles.length > 0) return { findings: [], missingTitles };

  let outOfOrder = false;
  for (let i = 1; i < positions.length; i += 1) {
    if (positions[i] < positions[i - 1]) outOfOrder = true;
  }
  if (!outOfOrder) return { findings: [], missingTitles: [] };

  return {
    findings: [
      {
        id: 'orden-secciones',
        severity: 'warning',
        title: 'Las secciones no respetan el orden elegido',
        explanation:
          'Los títulos visibles aparecen en el PDF en un orden distinto al configurado en la versión activa.',
        action: 'Revisar personalización',
        target: 'sectionOrder',
        origin: 'pdf',
      },
    ],
    missingTitles: [],
  };
}

interface Probe {
  text: string;
  compact: string;
  kind: Line['kind'] | 'heading';
  blockKey: SectionKey;
  blockTitle: string;
  entryIndex: number;
}

function collectProbes(visible: VisibleResume): Probe[] {
  const probes: Probe[] = [];
  for (const block of visible.blocks) {
    if (block.title.trim()) {
      probes.push({
        text: block.title,
        compact: compactExact(block.title),
        kind: 'heading',
        blockKey: block.key,
        blockTitle: block.title,
        entryIndex: -1,
      });
    }
    block.entries.forEach((entry, entryIndex) => {
      for (const line of entry) {
        if (line.kind === 'name') continue;
        if (line.kind === 'contact') {
          for (const part of line.text.split('·').map((p) => p.trim())) {
            if (!part) continue;
            if (part.includes('@')) continue;
            if (/^[\d\s()+.-]{7,}$/.test(part)) continue;
            probes.push({
              text: part,
              compact: compactExact(part),
              kind: line.kind,
              blockKey: block.key,
              blockTitle: block.title,
              entryIndex,
            });
          }
          continue;
        }
        probes.push({
          text: line.text,
          compact: compactExact(line.text),
          kind: line.kind,
          blockKey: block.key,
          blockTitle: block.title,
          entryIndex,
        });
      }
    });
  }
  return probes.filter((p) => p.compact.length > 0);
}

function checkIntegridad(visible: VisibleResume, preservedText: string): Finding[] {
  const probes = collectProbes(visible);
  if (probes.length === 0) return [];

  const compactText = compactExact(preservedText);
  const grouped = new Map<
    string,
    { probe: Probe; expectedCount: number }
  >();
  for (const probe of probes) {
    const existing = grouped.get(probe.compact);
    if (existing) existing.expectedCount += 1;
    else grouped.set(probe.compact, { probe, expectedCount: 1 });
  }

  const findings: Finding[] = [];
  for (const { probe, expectedCount } of grouped.values()) {
    const actual = countOccurrences(compactText, probe.compact);
    const where =
      probe.blockTitle || SECTION_LABEL[probe.blockKey] || 'datos personales';
    if (actual < expectedCount) {
      findings.push({
        id: 'texto-faltante',
        severity: 'warning',
        title: `Falta ${KIND_LABEL[probe.kind]} visible en el PDF`,
        explanation:
          `No se encontró completo el texto esperado de ${where}` +
          (probe.entryIndex >= 0 ? ` (entrada ${probe.entryIndex + 1})` : '') +
          `. Puede haberse cortado, ocultado o cambiado al generar el PDF.`,
        action: 'Revisar PDF',
        target: probe.blockKey,
        record:
          probe.entryIndex >= 0 ? `${probe.blockKey}.${probe.entryIndex}` : undefined,
        origin: 'pdf',
      });
    } else if (
      actual > expectedCount &&
      probe.compact.length >= 16 &&
      probe.kind !== 'heading' &&
      probe.kind !== 'bullet'
    ) {
      findings.push({
        id: 'texto-repetido',
        severity: 'warning',
        title: `Texto repetido en el PDF (${where})`,
        explanation:
          `Un fragmento visible de ${where} aparece ${actual} veces en el PDF y ${expectedCount} en la versión activa.`,
        action: 'Revisar PDF',
        target: probe.blockKey,
        record:
          probe.entryIndex >= 0 ? `${probe.blockKey}.${probe.entryIndex}` : undefined,
        origin: 'pdf',
      });
    }
  }
  return findings;
}

function checkCaracteres(extractedText: string): Finding[] {
  let count = 0;
  for (const char of extractedText) {
    const code = char.codePointAt(0)!;
    if (
      code === 0xfffd ||
      (code >= 0 && code <= 8) ||
      code === 11 ||
      code === 12 ||
      (code >= 14 && code <= 31)
    ) {
      count += 1;
    }
  }
  if (count === 0) return [];
  return [
    {
      id: 'caracteres-corruptos',
      severity: 'warning',
      title: 'Caracteres corruptos en el texto extraído',
      explanation: `Se detectaron ${count} caracteres no recuperables o de control en el texto del PDF.`,
      action: 'Revisar PDF',
      target: undefined,
      origin: 'pdf',
    },
  ];
}

function visibleSectionKeys(visible: VisibleResume): Set<SectionKey> {
  return new Set(visible.blocks.map((b) => b.key));
}

function checkFechasData(
  data: ReturnType<typeof effectiveResume>,
  visible: VisibleResume,
): Finding[] {
  const findings: Finding[] = [];
  const keys = visibleSectionKeys(visible);

  const checkRange = (
    section: string,
    items: { id: string; startDate?: { year: number; month?: number }; endDate?: { year: number; month?: number } }[],
  ) => {
    items.forEach((item, index) => {
      if (
        item.startDate &&
        item.endDate &&
        isEndDateBeforeStartDate(item.startDate, item.endDate)
      ) {
        findings.push({
          id: 'fecha-contradictoria',
          severity: 'warning',
          title: 'Fechas contradictorias en una entrada',
          explanation: `${SECTION_LABEL[section]} ${index + 1}: la fecha final es anterior a la inicial.`,
          action: 'Revisar fechas',
          target: `${section}.${item.id}`,
          record: `${section}.${item.id}`,
          origin: 'editor',
        });
      }
    });
  };

  if (keys.has('workExperience')) checkRange('workExperience', data.workExperience);
  if (keys.has('education')) checkRange('education', data.education);
  if (keys.has('projects')) checkRange('projects', data.projects);
  if (keys.has('volunteerExperience'))
    checkRange('volunteerExperience', data.volunteerExperience);

  if (keys.has('certifications')) {
    data.certifications.forEach((item, index) => {
      if (
        item.date &&
        item.expirationDate &&
        isEndDateBeforeStartDate(item.date, item.expirationDate)
      ) {
        findings.push({
          id: 'fecha-contradictoria',
          severity: 'warning',
          title: 'Fechas contradictorias en una certificación',
          explanation: `Certificaciones ${index + 1}: la fecha de vencimiento es anterior a la de emisión.`,
          action: 'Revisar fechas',
          target: `certifications.${item.id}`,
          record: `certifications.${item.id}`,
          origin: 'editor',
        });
      }
    });
  }

  return findings;
}

function checkSeccionesIncompletas(
  data: ReturnType<typeof effectiveResume>,
  visible: VisibleResume,
): Finding[] {
  const findings: Finding[] = [];
  const keys = visibleSectionKeys(visible);

  const addIncomplete = (
    section: string,
    item: { id: string },
    index: number,
    missing: string[],
  ) => {
    if (missing.length === 0) return;
    findings.push({
      id: 'registro-incompleto',
      severity: 'warning',
      title: `Falta información en ${SECTION_LABEL[section]}`,
      explanation: `A la entrada ${index + 1} le falta ${missing.join(' y ')}. Completala para que tu currículum se entienda mejor.`,
      action: 'Completar registro',
      target: `${section}.${item.id}`,
      record: `${section}.${item.id}`,
      origin: 'editor',
    });
  };

  if (keys.has('workExperience')) {
    data.workExperience.forEach((item, index) => {
      const missing: string[] = [];
      if (!item.position.trim()) missing.push('puesto');
      if (!item.company.trim()) missing.push('empresa');
      addIncomplete('workExperience', item, index, missing);
    });
  }
  if (keys.has('education')) {
    data.education.forEach((item, index) => {
      const missing: string[] = [];
      if (!item.degree.trim()) missing.push('título');
      if (!item.institution.trim()) missing.push('institución');
      addIncomplete('education', item, index, missing);
    });
  }
  if (keys.has('projects')) {
    data.projects.forEach((item, index) => {
      const missing: string[] = [];
      if (!item.name.trim()) missing.push('nombre');
      addIncomplete('projects', item, index, missing);
    });
  }
  if (keys.has('certifications')) {
    data.certifications.forEach((item, index) => {
      const missing: string[] = [];
      if (!item.name.trim()) missing.push('nombre');
      addIncomplete('certifications', item, index, missing);
    });
  }
  if (keys.has('volunteerExperience')) {
    data.volunteerExperience.forEach((item, index) => {
      const missing: string[] = [];
      if (!item.role.trim()) missing.push('rol');
      if (!item.organization.trim()) missing.push('organización');
      addIncomplete('volunteerExperience', item, index, missing);
    });
  }
  if (keys.has('references')) {
    data.references.forEach((item, index) => {
      const missing: string[] = [];
      if (!item.name.trim()) missing.push('nombre');
      addIncomplete('references', item, index, missing);
    });
  }

  return findings;
}

function visibleBullets(
  visible: VisibleResume,
): { text: string; target: string; record: string }[] {
  const bullets: { text: string; target: string; record: string }[] = [];
  for (const block of visible.blocks) {
    block.entries.forEach((entry, entryIndex) => {
      let bulletIndex = 0;
      for (const line of entry) {
        if (line.kind !== 'bullet') continue;
        bullets.push({
          text: line.text,
          target: `${block.key}.${entryIndex}.achievements.${bulletIndex++}`,
          record: `${block.key}.${entryIndex}`,
        });
      }
    });
  }
  return bullets;
}

function checkDuplicadosVisible(
  visible: VisibleResume,
  preservedText: string | null,
): { findings: Finding[]; comparedPdf: boolean } {
  const findings: Finding[] = [];

  for (const block of visible.blocks) {
    block.entries.forEach((entry, entryIndex) => {
      const seen = new Set<string>();
      for (const line of entry) {
        if (line.kind !== 'bullet') continue;
        const key = compactKey(line.text);
        if (seen.has(key)) {
          findings.push({
            id: 'viñeta-duplicada',
            severity: 'warning',
            title: 'Viñeta repetida en el editor',
            explanation: `${block.title || SECTION_LABEL[block.key]}, entrada ${entryIndex + 1}: la misma viñeta aparece más de una vez en el registro.`,
            action: 'Revisar registro',
            target: `${block.key}.${entryIndex}`,
            record: `${block.key}.${entryIndex}`,
            origin: 'editor',
          });
        }
        seen.add(key);
      }
    });
  }

  if (preservedText === null) return { findings, comparedPdf: false };

  const compactText = compactExact(preservedText);
  const expectedCounts = new Map<string, { text: string; count: number; record: string }>();
  for (const bullet of visibleBullets(visible)) {
    const key = compactExact(bullet.text);
    if (key.length < 12) continue;
    const existing = expectedCounts.get(key);
    if (existing) existing.count += 1;
    else expectedCounts.set(key, { text: bullet.text, count: 1, record: bullet.record });
  }
  for (const [key, entry] of expectedCounts) {
    const actual = countOccurrences(compactText, key);
    if (actual <= entry.count) continue;
    findings.push({
      id: 'viñeta-duplicada',
      severity: 'warning',
      title: 'Viñeta repetida en el PDF',
      explanation: `Una viñeta de la entrada ${entry.record} aparece ${actual} veces en el PDF y ${entry.count} en la versión visible. Puede ser una repetición introducida al generar o leer el PDF.`,
      action: 'Revisar PDF',
      target: entry.record,
      record: entry.record,
      origin: 'pdf',
    });
  }

  return { findings, comparedPdf: true };
}

function checkRedaccionVisible(visible: VisibleResume): Finding[] {
  const findings: Finding[] = [];
  const seen = new Set<string>();
  const pattern = /^\s*(responsable|encargad[oa])\s+(de|del|de la)\b/iu;
  for (const bullet of visibleBullets(visible)) {
    if (!pattern.test(bullet.text)) continue;
    const key = compactKey(bullet.text);
    if (seen.has(key)) continue;
    seen.add(key);
    findings.push({
      id: 'redaccion-verbo',
      severity: 'info',
      title: 'Sugerencia de redacción para una viñeta',
      explanation:
        'La viñeta empieza con "Responsable de..." o "Encargado de...", que describe una función más que un logro. Podés probar con un verbo de acción: "Coordiné...", "Organicé...", "Atendí...". Es una sugerencia opcional.',
      action: 'Editar viñeta',
      target: bullet.target,
      record: bullet.record,
      origin: 'suggestion',
    });
  }
  return findings;
}

function checkExtension(pageCount: number, firstJob: boolean): Finding[] {
  if (firstJob && pageCount > 1) {
    return [
      {
        id: 'extension-primer-empleo',
        severity: 'info',
        title: `El currículum ocupa ${pageCount} páginas`,
        explanation:
          'Para un primer empleo, se sugiere revisar si el contenido puede condensarse en una página.',
        action: 'Revisar contenido',
        target: 'sectionOrder',
        origin: 'suggestion',
      },
    ];
  }
  return [];
}

function expectedNameFrom(visible: VisibleResume | undefined, fallback?: string): string {
  if (visible) {
    for (const block of visible.blocks) {
      for (const entry of block.entries) {
        for (const line of entry) {
          if (line.kind === 'name' && line.text.trim()) return line.text.trim();
        }
      }
    }
  }
  return (fallback ?? '').trim();
}

function contactFromData(
  data: ReturnType<typeof effectiveResume> | undefined,
): ContactoOptions | undefined {
  if (!data) return undefined;
  return { email: data.personalInfo.email, phone: data.personalInfo.phone };
}

function firstJobFrom(
  data: ReturnType<typeof effectiveResume> | undefined,
  explicit?: boolean,
): boolean {
  if (typeof explicit === 'boolean') return explicit;
  if (!data) return false;
  return data.workExperience.length === 0;
}

export function runAtsReview(input: AtsReviewInput): AtsReport {
  const pages = input.pages
    .slice()
    .sort((a, b) => a.pageNumber - b.pageNumber)
    .map((p) => ({ ...p, text: p.text.normalize('NFC') }));
  const totalPages = input.totalPages ?? pages.length;
  const pageErrors = input.pageErrors ?? [];
  const extractionError = input.extractionError?.trim() || null;
  const preservedText = extractPreservedText(pages);
  const extractedText = extractFindableText(pages);
  const usable = pages.some((p) => p.text.trim().length > 0);
  const emptyPages = pages.filter((p) => p.text.trim().length === 0);
  const partial = pageErrors.length > 0 || emptyPages.length > 0;

  let visible = input.visible;
  let data: ReturnType<typeof effectiveResume> | undefined;
  if (!visible && input.profile && input.version) {
    if (input.version.profileId === input.profile.id) {
      visible = projectResume(input.profile, input.version);
      data = effectiveResume(input.profile, input.version);
    }
  } else if (visible && input.profile && input.version) {
    if (input.version.profileId === input.profile.id) {
      data = effectiveResume(input.profile, input.version);
    } else {
      visible = undefined;
    }
  }

  const checks: AtsCheck[] = [];

  // 1. Lectura
  const lecturaFindings: Finding[] = [];
  if (extractionError) {
    const isWorker =
      input.extractionErrorKind === 'worker' ||
      (input.extractionErrorKind === undefined &&
        /worker|trabajador|dynamically imported module/i.test(extractionError));
    lecturaFindings.push(
      findingWithCheck('lectura', {
        id: isWorker ? 'lector-worker-fallido' : 'lectura-fallida',
        severity: 'error',
        title: isWorker
          ? 'No se pudo iniciar el lector de PDF'
          : 'No se pudo leer el PDF',
        explanation: isWorker
          ? 'El componente que extrae el texto del PDF no respondió. Esto no significa que el PDF esté vacío.'
          : `El lector no pudo abrir el documento (${extractionError.slice(0, 180)}). Esto no significa que el PDF esté vacío.`,
        action: 'Reintentar lectura',
        origin: 'pdf',
      }),
    );
  } else {
    if (pageErrors.length > 0) {
      lecturaFindings.push(
        findingWithCheck('lectura', {
          id: 'paginas-no-leidas',
          severity: 'error',
          title:
            pageErrors.length === 1
              ? '1 página no se pudo leer'
              : `${pageErrors.length} páginas no se pudieron leer`,
          explanation: `Se leyeron ${pages.length} de ${totalPages} ${totalPages === 1 ? 'página' : 'páginas'}. No se evaluaron las comprobaciones que dependen de las páginas faltantes.`,
          action: 'Reintentar lectura',
          page: pageErrors[0]?.pageNumber,
          origin: 'pdf',
        }),
      );
    }
    if (!usable && pageErrors.length < totalPages) {
      lecturaFindings.push(
        findingWithCheck('lectura', {
          id: 'pdf-sin-texto',
          severity: 'error',
          title: 'PDF sin texto extraíble',
          explanation:
            'La lectura terminó sin texto recuperable. El documento puede ser una imagen escaneada o el texto no se pudo imprimir. La descarga sigue disponible.',
          action: 'Reintentar lectura',
          origin: 'pdf',
        }),
      );
    } else if (usable && emptyPages.length > 0) {
      for (const page of emptyPages) {
        lecturaFindings.push(
          findingWithCheck('lectura', {
            id: 'pagina-sin-texto',
            severity: 'warning',
            title: `La página ${page.pageNumber} no contiene texto recuperable`,
            explanation:
              'Esa página no devolvió texto. Puede ser una imagen o una página en blanco; las comprobaciones dependientes quedan sin evaluar.',
            action: 'Ver página',
            page: page.pageNumber,
            origin: 'pdf',
          }),
        );
      }
    }
  }
  checks.push(
    makeCheck(
      'lectura',
      lecturaFindings,
      pages.length === 1 && totalPages === 1
        ? 'Se leyó 1 de 1 página.'
        : `Se leyeron ${pages.length} de ${totalPages} ${totalPages === 1 ? 'página' : 'páginas'}.`,
    ),
  );

  const readingFailed = Boolean(extractionError) || !usable;
  const textReady = usable && !partial;
  const skippedNote = extractionError
    ? 'No se evaluó porque falló la lectura del PDF.'
    : !usable
      ? 'No se evaluó porque el PDF no devolvió texto recuperable.'
      : 'No se evaluó porque faltan páginas del PDF.';

  // 2. Caracteres
  if (!usable) {
    checks.push(skipped('caracteres', 'not_evaluable', skippedNote));
  } else {
    checks.push(
      makeCheck(
        'caracteres',
        checkCaracteres(preservedText),
        partial ? 'Evaluado solo sobre las páginas que se pudieron leer.' : undefined,
      ),
    );
  }

  // 3. Integridad
  if (readingFailed || !textReady) {
    checks.push(skipped('integridad', 'not_evaluable', skippedNote));
  } else if (!visible) {
    checks.push(
      skipped('integridad', 'omitted', 'Sin versión visible para comparar contenido.'),
    );
  } else {
    checks.push(makeCheck('integridad', checkIntegridad(visible, preservedText)));
  }

  // 4. Nombre
  const expectedName = expectedNameFrom(visible, input.expectedName);
  if (readingFailed || !textReady) {
    checks.push(skipped('nombre', 'not_evaluable', skippedNote));
  } else if (!expectedName) {
    checks.push(skipped('nombre', 'omitted', 'Sin nombre visible para comparar.'));
  } else {
    const nameFinding = checkNombre(preservedText, expectedName);
    checks.push(makeCheck('nombre', nameFinding ? [nameFinding] : []));
  }

  // 5. Contacto
  if (readingFailed || !textReady) {
    checks.push(skipped('contacto', 'not_evaluable', skippedNote));
  } else if (visible || data) {
    const contact = contactFromData(data) ?? { email: '', phone: '' };
    if (!contact.email && !contact.phone) {
      checks.push(
        skipped('contacto', 'omitted', 'Sin correo ni teléfono visibles para comparar.'),
      );
    } else {
      checks.push(
        makeCheck('contacto', findContactFindings(preservedText, contact)),
      );
    }
  } else {
    const legacyContact = checkContacto(extractedText);
    checks.push(makeCheck('contacto', legacyContact ? [legacyContact] : []));
  }

  // 6. Fechas
  if (readingFailed) {
    checks.push(skipped('fechas', 'not_evaluable', skippedNote));
  } else if (!data || !visible) {
    checks.push(skipped('fechas', 'omitted', 'Sin versión efectiva para revisar fechas.'));
  } else {
    checks.push(makeCheck('fechas', checkFechasData(data, visible)));
  }

  // 7. Secciones / entradas completas
  if (readingFailed) {
    checks.push(skipped('secciones', 'not_evaluable', skippedNote));
  } else if (!data || !visible) {
    checks.push(skipped('secciones', 'omitted', 'Sin versión efectiva para revisar entradas.'));
  } else {
    checks.push(makeCheck('secciones', checkSeccionesIncompletas(data, visible)));
  }

  // 8. Orden de secciones
  if (readingFailed || !textReady) {
    checks.push(skipped('orden', 'not_evaluable', skippedNote));
  } else if (visible) {
    const titles = visible.blocks.map((b) => b.title).filter((t) => t.trim());
    if (titles.length === 0) {
      checks.push(skipped('orden', 'omitted', 'Sin títulos visibles para revisar orden.'));
    } else {
      const order = checkOrdenLectura(preservedText, titles);
      if (order.missingTitles.length > 0) {
        checks.push(
          skipped(
            'orden',
            'not_evaluable',
            'No se evaluó el orden porque faltan títulos en el texto extraído; el hallazgo de integridad ya lo explica.',
          ),
        );
      } else {
        checks.push(makeCheck('orden', order.findings));
      }
    }
  } else if (input.sectionOrder && input.sectionOrder.length > 0) {
    checks.push(makeCheck('orden', checkOrdenSecciones(extractedText, input.sectionOrder)));
  } else {
    checks.push(skipped('orden', 'omitted', 'Sin orden de secciones para comparar.'));
  }

  // 9. Extensión
  if (totalPages > 0 && !readingFailed) {
    const findings = checkExtension(totalPages, firstJobFrom(data, input.firstJob));
    checks.push(makeCheck('extension', findings, `${totalPages} ${totalPages === 1 ? 'página' : 'páginas'}.`));
  } else {
    checks.push(skipped('extension', 'not_evaluable', 'No se conoce el total de páginas del PDF.'));
  }

  // 10. Viñetas
  if (readingFailed) {
    checks.push(skipped('vinietas', 'not_evaluable', skippedNote));
  } else if (visible) {
    const limit = input.bulletLimitWords ?? 35;
    checks.push(makeCheck('vinietas', checkBulletTexts(visibleBullets(visible), limit)));
  } else {
    const legacy = checkViñetas(extractedText);
    checks.push(makeCheck('vinietas', legacy ? [legacy] : []));
  }

  // 11. Duplicados
  if (readingFailed) {
    checks.push(skipped('duplicados', 'not_evaluable', skippedNote));
  } else if (visible) {
    const duplicateResult = checkDuplicadosVisible(
      visible,
      textReady ? preservedText : null,
    );
    if (!textReady && duplicateResult.findings.length === 0) {
      checks.push(
        skipped(
          'duplicados',
          'not_evaluable',
          'Se revisaron repeticiones del editor; no se pudo comparar el texto del PDF porque faltan páginas.',
        ),
      );
    } else {
      checks.push(
        makeCheck(
          'duplicados',
          duplicateResult.findings,
          !textReady
            ? 'Se revisaron repeticiones del editor; no se pudo comparar el texto del PDF porque faltan páginas.'
            : undefined,
        ),
      );
    }
  } else {
    checks.push(makeCheck('duplicados', checkDuplicados(preservedText)));
  }

  // 12. Redacción
  if (readingFailed) {
    checks.push(skipped('redaccion', 'not_evaluable', skippedNote));
  } else if (!visible) {
    checks.push(skipped('redaccion', 'omitted', 'Sin versión visible para sugerir redacción.'));
  } else {
    checks.push(makeCheck('redaccion', checkRedaccionVisible(visible)));
  }

  const findings = checks.flatMap((c) => c.findings);
  const suggestions = findings.filter((f) => f.origin === 'suggestion');
  const technical = findings.filter(
    (f) => f.checkId === 'lectura' || f.checkId === 'caracteres',
  );
  const summary: AtsSummary = {
    ok: checks.filter((c) => c.status === 'ok').length,
    issues: findings.filter((f) => f.origin !== 'suggestion').length,
    suggestions: suggestions.length,
    notEvaluable: checks.filter((c) => c.status === 'not_evaluable').length,
    omitted: checks.filter((c) => c.status === 'omitted').length,
  };

  return {
    extractedText,
    preservedText,
    pagesRead: pages.length,
    totalPages,
    pageErrors,
    checks,
    findings,
    technical,
    suggestions,
    summary,
  };
}

/**
 * Ejecuta todas las reglas de diagnóstico sobre el texto extraído.
 * Se mantiene la forma anterior para compatibilidad con llamadas existentes.
 */
export function runAllDiagnostics(
  pages: AtsTextPage[],
  expectedName?: string,
  sectionOrder?: string[],
) {
  const report = runAtsReview({ pages, expectedName, sectionOrder });
  const content = report.findings.filter(
    (f) => f.checkId !== 'lectura' && f.origin !== 'suggestion',
  );
  return {
    extractedText: report.extractedText,
    technical: report.technical.filter((f) => f.checkId === 'lectura' || f.checkId === 'caracteres'),
    content,
    suggestions: report.suggestions,
    report,
  };
}
