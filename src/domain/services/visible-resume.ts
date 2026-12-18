import {
  formatPartialDate,
  resumeProfileExportSchema,
  type PartialDate,
  type ResumeProfile,
} from '../schemas/resume.schema';
import type { ResumeVersion, SectionKey } from '../schemas/resume-version.schema';

export interface Line {
  kind: 'name' | 'contact' | 'title' | 'meta' | 'body' | 'bullet';
  text: string;
  link?: string;
}
export interface Block {
  key: SectionKey;
  title: string;
  entries: Line[][];
}
export interface VisibleResume {
  blocks: Block[];
  photoId?: string;
}

const levels = {
  basico: 'Básico',
  intermedio: 'Intermedio',
  avanzado: 'Avanzado',
  nativo: 'Nativo',
};
const join = (parts: (string | undefined)[], sep = ' · ') =>
  parts
    .map((x) => x?.trim())
    .filter(Boolean)
    .join(sep);
function period(item: { startDate?: PartialDate; endDate?: PartialDate; current?: boolean }) {
  return join(
    [
      formatPartialDate(item.startDate),
      item.current ? 'Actualidad' : formatPartialDate(item.endDate),
    ],
    ' – ',
  );
}
export function safeLink(text: string) {
  if (!text || /[\s\\]/u.test(text)) return;
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/iu.test(text) ? text : 'https://' + text);
    if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password)
      return url.href;
  } catch {
    return;
  }
}
const line = (text: string, kind: Line['kind'] = 'body'): Line => ({
  text: text.trim().normalize('NFC'),
  kind,
});
const url = (text: string): Line => ({ ...line(text), link: safeLink(text.trim()) });
const bullets = (items: string[]) => items.map((text) => line(text, 'bullet'));

// Las claves de reemplazo pertenecen solo a la versión activa. Una cadena vacía
// borra el texto de esa versión sin recuperar el original por accidente.
export function effectiveResume(profile: ResumeProfile, version: ResumeVersion) {
  const overrides = version.contentOverrides;
  const read = (path: string, original: string) =>
    Object.hasOwn(overrides, path) ? overrides[path] : original;
  const personalInfo = { ...profile.personalInfo };
  for (const key of Object.keys(personalInfo) as (keyof typeof personalInfo)[]) {
    if (key !== 'photoId') personalInfo[key] = read('personalInfo.' + key, personalInfo[key]);
  }
  function items<T extends { id: string }>(section: SectionKey, all: T[]): T[] {
    if (version.hiddenSections.includes(section) || !version.sectionOrder.includes(section))
      return [];
    const ids = version.selectedItems[section];
    return all
      .filter((x) => !ids || ids.includes(x.id))
      .map((x) => {
        const out = { ...x };
        for (const [field, value] of Object.entries(x as object) as [string, unknown][]) {
          if (['id', 'proficiency'].includes(field)) continue;
          const path = [section, x.id, field].join('.');
          if (typeof value === 'string') {
            const fallback = field === 'description' ? read(x.id, value) : value;
            Object.assign(out, { [field]: read(path, fallback) });
          } else if (Array.isArray(value)) {
            Object.assign(out, {
              [field]: value.map((v: string, i) => read(path + '.' + i, v)).filter((v) => v.trim()),
            });
          }
        }
        return out;
      });
  }
  return {
    ...profile,
    personalInfo,
    professionalSummary:
      version.hiddenSections.includes('professionalSummary') ||
      !version.sectionOrder.includes('professionalSummary')
        ? ''
        : (version.summaryOverride ?? read('professionalSummary', profile.professionalSummary)),
    workExperience: items('workExperience', profile.workExperience),
    projects: items('projects', profile.projects),
    education: items('education', profile.education),
    skills: items('skills', profile.skills).filter((x) => x.name.trim()),
    languages: items('languages', profile.languages).filter((x) => x.name.trim()),
    certifications: items('certifications', profile.certifications),
    volunteerExperience: items('volunteerExperience', profile.volunteerExperience),
    references: items('references', profile.references),
    additionalInformation: items('additionalInformation', profile.additionalInformation),
  };
}

function blocksFor(p: ResumeProfile, v: ResumeVersion): VisibleResume {
  const info = p.personalInfo;
  const blocks: Block[] = [];
  for (const key of new Set(v.sectionOrder)) {
    if (v.hiddenSections.includes(key)) continue;
    function add(title: string, groups: Line[][]) {
      const entries = groups.map((g) => g.filter((x) => x.text)).filter((g) => g.length);
      if (entries.length) blocks.push({ key, title, entries });
    }
    switch (key) {
      case 'personalInfo': {
        const location = join([info.city, info.department, info.country], ', ');
        add('', [
          [
            line(join([info.firstName, info.lastName], ' '), 'name'),
            line(info.professionalTitle, 'contact'),
            line(join([location, info.email, info.phone]), 'contact'),
            ...[info.linkedin, info.website, info.portfolio, info.github].map(url),
          ],
        ]);
        break;
      }
      case 'professionalSummary':
        add('Perfil profesional', [[line(p.professionalSummary)]]);
        break;
      case 'workExperience':
        add(
          'Experiencia laboral',
          p.workExperience.map((x) => [
            line(join([x.position, x.company]), 'title'),
            line(join([period(x), x.location, x.employmentType]), 'meta'),
            line(x.description),
            ...bullets(x.achievements),
          ]),
        );
        break;
      case 'projects':
        add(
          'Proyectos',
          p.projects.map((x) => [
            line(join([x.name, x.role]), 'title'),
            line(period(x), 'meta'),
            line(x.description),
            ...bullets(x.achievements),
            line(join(x.technologies, ', ')),
            url(x.url),
          ]),
        );
        break;
      case 'education':
        add(
          'Educación',
          p.education.map((x) => [
            line(join([x.degree, x.fieldOfStudy, x.institution]), 'title'),
            line(period(x), 'meta'),
            line(x.description),
          ]),
        );
        break;
      case 'skills':
        add('Habilidades', [[line(join(p.skills.map((x) => join([x.name, x.category], ' — '))))]]);
        break;
      case 'languages':
        add('Idiomas', [
          [line(join(p.languages.map((x) => x.name.trim() + ' (' + levels[x.proficiency] + ')')))],
        ]);
        break;
      case 'certifications':
        add(
          'Certificaciones',
          p.certifications.map((x) => [
            line(join([x.name, x.issuer]), 'title'),
            line(
              join([
                formatPartialDate(x.date),
                x.expirationDate ? 'Vence en ' + formatPartialDate(x.expirationDate) : '',
                x.credentialId,
              ]),
              'meta',
            ),
            url(x.url),
          ]),
        );
        break;
      case 'volunteerExperience':
        add(
          'Voluntariado',
          p.volunteerExperience.map((x) => [
            line(join([x.role, x.organization]), 'title'),
            line(join([period(x), x.location]), 'meta'),
            line(x.description),
            ...bullets(x.achievements),
          ]),
        );
        break;
      case 'references':
        add(
          'Referencias',
          p.references.map((x) => [line(join([x.name, x.relationship, x.contact]))]),
        );
        break;
      case 'additionalInformation':
        for (const x of p.additionalInformation) add(x.title.trim(), [bullets(x.items)]);
        break;
    }
  }
  return {
    blocks,
    photoId:
      v.appearance.showPhoto && blocks.some((b) => b.key === 'personalInfo')
        ? info.photoId
        : undefined,
  };
}
export function projectResume(profile: ResumeProfile, version: ResumeVersion): VisibleResume {
  if (version.profileId !== profile.id) return { blocks: [] };
  return blocksFor(effectiveResume(profile, version), version);
}
export class ExportError extends Error {}
export function forExport(profile: ResumeProfile, version: ResumeVersion) {
  if (version.profileId !== profile.id)
    throw new ExportError('Volvé a abrir la versión del currículum.');
  const data = effectiveResume(profile, version);
  const visible = blocksFor(data, version);
  if (!visible.blocks.some((b) => b.key !== 'personalInfo'))
    throw new ExportError(
      'Agregá contenido o activá una sección en Personalización antes de exportar.',
    );
  const result = resumeProfileExportSchema.safeParse(data);
  if (!result.success) {
    const issue = result.error.issues[0];
    const label = issue.path[1];
    throw new ExportError(
      issue.code === 'custom'
        ? issue.message
        : label === 'email'
          ? 'Revisá el correo electrónico en Datos personales.'
          : 'Revisá los datos, las fechas y los enlaces del currículum.',
    );
  }
  return visible;
}
