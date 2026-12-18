import {
  createProject,
  createVolunteerExperience,
  createWorkExperience,
  createSkill,
  touchProfile,
} from '@/domain/models/resume-factory';
import {
  isEndDateBeforeStartDate,
  partialDateSchema,
  resumeProfileSchema,
  type ResumeProfile,
} from '@/domain/schemas/resume.schema';
import {
  assistantDraftSchema,
  type AssistantDraft,
  type Target,
} from '@/domain/schemas/assistant-draft.schema';
import {
  lines,
  normalize,
  suggestSkills,
  validateActivities,
  type CatalogProfile,
} from './assistant-service';

export class InvalidResumeError extends Error {}

export function entries(profile: ResumeProfile, target: Target) {
  return profile[target].map((e) => ({
    id: e.id,
    name: 'company' in e ? e.company : 'organization' in e ? e.organization : e.name,
    role: 'position' in e ? e.position : e.role,
    achievements: e.achievements,
    description: e.description,
  }));
}

function date(year: string, month: string) {
  if (!year && !month) return undefined;
  const parsed = partialDateSchema.safeParse({
    year: Number(year),
    month: month ? Number(month) : undefined,
  });
  if (!/^\d{4}$/u.test(year) || !parsed.success)
    throw new Error('Ingresá un año entre 1900 y 2100. El mes es opcional.');
  return parsed.data;
}

export function summarize(profile: ResumeProfile, d: AssistantDraft, p?: CatalogProfile) {
  if (profile.id !== d.profileId) throw new Error('El perfil activo cambió.');
  validateActivities(d);
  const all = entries(profile, d.targetSection);
  const selected = all.find((e) => e.id === d.targetEntryId);
  if (d.targetEntryId !== undefined && !selected) throw new Error('Elegí un registro disponible.');
  const name = (selected?.name ?? d.entry.name).trim();
  const role = (selected?.role ?? d.entry.role).trim();
  if (!selected && !name && !role)
    throw new Error('Escribí un nombre o tu participación para identificar el registro.');
  const startDate = selected ? undefined : date(d.entry.startYear, d.entry.startMonth);
  const current = d.targetSection !== 'projects' && d.entry.current;
  const endDate = selected || current ? undefined : date(d.entry.endYear, d.entry.endMonth);
  if (startDate && endDate && isEndDateBeforeStartDate(startDate, endDate))
    throw new Error('La fecha final debe ser igual o posterior a la inicial.');
  const matches = selected
    ? [selected]
    : all.filter(
        (e) => normalize(e.name) === normalize(name) && normalize(e.role) === normalize(role),
      );
  const known = new Set(
    matches.flatMap((e) => [...e.achievements, ...e.description.split('\n')]).map(normalize),
  );
  const additions: string[] = [],
    duplicates: string[] = [];
  for (const line of lines(d)) {
    const key = normalize(line);
    if (known.has(key)) duplicates.push(line);
    else {
      additions.push(line);
      known.add(key);
    }
  }
  const skills = suggestSkills(
    d,
    p,
    profile.skills.map((s) => s.name),
  ).filter((s) => d.skills.includes(s));
  return { name, role, current, startDate, endDate, additions, duplicates, skills, selected };
}
export function incorporate(profile: ResumeProfile, input: AssistantDraft, p?: CatalogProfile) {
  const d = assistantDraftSchema.parse(input);
  const summary = summarize(profile, d, p);
  const { additions, skills, selected, name, role, startDate, endDate, current } = summary;
  if (!additions.length) throw new Error('No hay actividades nuevas confirmadas.');
  if (!selected && profile[d.targetSection].some((e) => e.id === d.id))
    throw new Error('Este borrador ya se aplicó.');
  const next = touchProfile(profile);
  const common = { id: d.id, startDate, endDate, achievements: additions };
  const location = d.entry.location.trim();
  const append = <T extends { id: string; achievements: string[] }>(items: T[], fresh: T): T[] =>
    selected
      ? items.map((e) =>
          e.id === selected.id ? { ...e, achievements: [...e.achievements, ...additions] } : e,
        )
      : [...items, fresh];
  switch (d.targetSection) {
    case 'workExperience':
      next.workExperience = append(
        profile.workExperience,
        createWorkExperience({ ...common, company: name, position: role, location, current }),
      );
      break;
    case 'projects':
      next.projects = append(profile.projects, createProject({ ...common, name, role }));
      break;
    case 'volunteerExperience':
      next.volunteerExperience = append(
        profile.volunteerExperience,
        createVolunteerExperience({ ...common, organization: name, role, location, current }),
      );
      break;
  }
  next.skills = [...profile.skills, ...skills.map((s) => createSkill(s))];
  const valid = resumeProfileSchema.safeParse(next);
  if (!valid.success)
    throw new InvalidResumeError(
      'Hay campos inválidos en tu currículum. Guardá el borrador y revisá el editor.',
    );
  return { profile: valid.data, count: additions.length };
}
