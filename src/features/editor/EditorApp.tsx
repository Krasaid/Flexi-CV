import React, { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import AssistantEntryCard from '../assistant/components/AssistantEntryCard';
import PdfActions from '../pdf/PdfActions';
import ResumePreview from './ResumePreview';
import { useResumeStore, flushPendingSave, type SaveStatus } from '@/stores/resume-store';
import { useAutosaveLifecycle } from '@/hooks/useAutosaveLifecycle';
import { useDocumentScale } from '@/hooks/useDocumentScale';
import {
  createWorkExperience,
  createEducation,
  createProject,
  createSkill,
  createLanguage,
  createCertification,
  createVolunteerExperience,
  createReference,
  getFullName,
} from '@/domain/models/resume-factory';
import type { ResumeProfile, PartialDate } from '@/domain/schemas/resume.schema';
import type { ResumeVersion, SectionKey } from '@/domain/schemas/resume-version.schema';
import { firstJobOrder, defaultSectionOrder } from '@/domain/schemas/resume-version.schema';
import {
  exportProfileBackup,
  exportMemoryBackup,
  serializeBackup,
  parseBackupFile,
  inspectBackupImport,
  formatImportConfirmationMessage,
  importBackup,
  downloadJson,
} from '@/infrastructure/storage/backup-service';
import { createId } from '@/utils/id';
import {
  User, FileText, Briefcase, GraduationCap, FolderKanban, Wrench, Languages, BadgeCheck, HeartHandshake, ContactRound, PlusSquare, SlidersHorizontal, Settings2,
  Pencil, Eye, Menu, ZoomIn, ZoomOut, ChevronUp, ChevronDown, X, Trash2, Download, Upload,
} from 'lucide-react';

type EditorSection = SectionKey | 'customization' | 'settings';

interface SectionMeta {
  key: EditorSection;
  label: string;
  icon: string;
  description: string;
}

const iconBySection: Record<EditorSection, React.ComponentType<{ size?: number; className?: string }>> = {
  personalInfo: User,
  professionalSummary: FileText,
  workExperience: Briefcase,
  education: GraduationCap,
  projects: FolderKanban,
  skills: Wrench,
  languages: Languages,
  certifications: BadgeCheck,
  volunteerExperience: HeartHandshake,
  references: ContactRound,
  additionalInformation: PlusSquare,
  customization: SlidersHorizontal,
  settings: Settings2,
};

const sectionMeta: SectionMeta[] = [
  { key: 'personalInfo', label: 'Datos personales', icon: 'personalInfo', description: 'Tu información de contacto y título profesional.' },
  { key: 'professionalSummary', label: 'Perfil profesional', icon: 'professionalSummary', description: 'Un resumen breve de quién sos y qué buscás.' },
  { key: 'workExperience', label: 'Experiencia laboral', icon: 'workExperience', description: 'Trabajos, empleos formales o experiencias informales.' },
  { key: 'education', label: 'Educación', icon: 'education', description: 'Estudios, cursos o formación en progreso.' },
  { key: 'projects', label: 'Proyectos', icon: 'projects', description: 'Proyectos académicos, personales o comunitarios.' },
  { key: 'skills', label: 'Habilidades', icon: 'skills', description: 'Herramientas y habilidades que sabés usar.' },
  { key: 'languages', label: 'Idiomas', icon: 'languages', description: 'Idiomas que hablás y tu nivel.' },
  { key: 'certifications', label: 'Certificaciones', icon: 'certifications', description: 'Cursos, diplomas o certificaciones.' },
  { key: 'volunteerExperience', label: 'Voluntariado', icon: 'volunteerExperience', description: 'Actividades sociales o de servicio comunitario.' },
  { key: 'references', label: 'Referencias', icon: 'references', description: 'Personas que pueden dar referencia tuya (opcional).' },
  { key: 'additionalInformation', label: 'Información adicional', icon: 'additionalInformation', description: 'Otros datos relevantes que quieras incluir.' },
  { key: 'customization', label: 'Personalización', icon: 'customization', description: 'Plantilla, formato y secciones visibles.' },
  { key: 'settings', label: 'Configuración', icon: 'settings', description: 'Respaldo, privacidad y datos locales.' },
];

function isDataSection(key: EditorSection): key is SectionKey {
  return (defaultSectionOrder as string[]).includes(key);
}

function completionFor(section: SectionKey, profile: ResumeProfile): 'empty' | 'partial' | 'complete' {
  const p = profile;
  switch (section) {
    case 'personalInfo': {
      const i = p.personalInfo;
      const score = [i.firstName, i.lastName, i.email, i.phone, i.professionalTitle].filter((x) => x.trim()).length;
      if (score === 0) return 'empty';
      if (i.firstName && i.lastName && i.email && i.phone) return 'complete';
      return 'partial';
    }
    case 'professionalSummary':
      return p.professionalSummary.trim() ? 'complete' : 'empty';
    case 'workExperience':
      return p.workExperience.length ? 'complete' : 'empty';
    case 'education':
      return p.education.length ? 'complete' : 'empty';
    case 'projects':
      return p.projects.length ? 'complete' : 'empty';
    case 'skills':
      return p.skills.length ? 'complete' : 'empty';
    case 'languages':
      return p.languages.length ? 'complete' : 'empty';
    case 'certifications':
      return p.certifications.length ? 'complete' : 'empty';
    case 'volunteerExperience':
      return p.volunteerExperience.length ? 'complete' : 'empty';
    case 'references':
      return p.references.length ? 'complete' : 'empty';
    case 'additionalInformation':
      return p.additionalInformation.length ? 'complete' : 'empty';
    default:
      return 'empty';
  }
}

function formatSavedTime(iso?: string) {
  if (!iso) return '';
  try {
    return new Intl.DateTimeFormat('es-SV', { hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
  } catch { return ''; }
}

function monthValue(d?: PartialDate) { return d?.month ? String(d.month) : ''; }
function yearValue(d?: PartialDate) { return d?.year ? String(d.year) : ''; }

export default function EditorApp() {
  const store = useResumeStore();
  const { profile, version, hydrate, hydrated, saveStatus, saveError, persistenceEnabled } = store;
  useAutosaveLifecycle();

  const [active, setActive] = useState<EditorSection>('personalInfo');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [viewMode, setViewMode] = useState<'edit' | 'preview'>('edit');
  const [notice, setNotice] = useState<string | null>(null);
  const [noticeDetail, setNoticeDetail] = useState<string | null>(null);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);
  const [confirmDeleteProfile, setConfirmDeleteProfile] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);
  const drawerRef = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLDivElement>(null);
  const [isDesktop, setIsDesktop] = useState(false);

  useEffect(() => {
    const mql = window.matchMedia('(min-width: 1280px)');
    const apply = () => setIsDesktop(mql.matches);
    apply();
    mql.addEventListener('change', apply);
    return () => mql.removeEventListener('change', apply);
  }, []);

  const showPreview = viewMode === 'preview';
  const desktopSplit = !showPreview && isDesktop;
  const mode = showPreview ? 'preview' : desktopSplit ? 'split' : null;
  const { viewportRef, documentRef, scaledSize, zoom, zoomIn, zoomOut, resetZoom } =
    useDocumentScale(hydrated && profile && version ? mode : null, version?.pageSize);

  useEffect(() => {
    const wide = window.matchMedia('(min-width: 980px)');
    const close = () => { if (wide.matches) drawerRef.current?.close(); };
    wide.addEventListener('change', close);
    return () => wide.removeEventListener('change', close);
  }, []);

  useEffect(() => {
    if (!hydrated) void hydrate();
  }, [hydrated, hydrate]);

  useEffect(() => {
    if (hydrated && !profile) {
      window.location.replace('/crear');
    }
  }, [hydrated, profile]);

  useEffect(() => {
    const onBeforeNavigate = () => { void flushPendingSave(); };
    window.addEventListener('beforeunload', onBeforeNavigate);
    return () => window.removeEventListener('beforeunload', onBeforeNavigate);
  }, []);

  const orderedSections = useMemo(() => {
    const base = sectionMeta;
    if (!version) return base;
    const dataKeys = version.sectionOrder;
    const dataMetas = dataKeys.map((k) => base.find((s) => s.key === k)).filter(Boolean) as SectionMeta[];
    const extras = base.filter((s) => !isDataSection(s.key));
    // keep personalInfo first if present
    const personal = dataMetas.find((s) => s.key === 'personalInfo');
    const rest = dataMetas.filter((s) => s.key !== 'personalInfo');
    return [personal, ...rest, ...extras].filter(Boolean) as SectionMeta[];
  }, [version]);

  if (!hydrated || !profile || !version) {
    return (
      <main id="contenido" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', background: 'var(--background)' }}>
        <p style={{ color: 'var(--text-secondary)' }}>Cargando editor…</p>
      </main>
    );
  }

  const setP = (updater: (prev: ResumeProfile) => ResumeProfile) => store.setProfile(updater);
  const setV = (updater: (prev: ResumeVersion) => ResumeVersion) => store.setVersion(updater);

  const activeMeta = sectionMeta.find((s) => s.key === active) ?? sectionMeta[0];
  const activeIndex = orderedSections.findIndex((s) => s.key === active);

  function goTo(section: EditorSection) {
    void flushPendingSave();
    setActive(section);
    drawerRef.current?.close();
    setViewMode('edit');
    formRef.current?.scrollTo(0, 0);
  }
  function goNext() { const next = orderedSections[activeIndex + 1]; if (next) goTo(next.key); }
  function goPrev() { const prev = orderedSections[activeIndex - 1]; if (prev) goTo(prev.key); }

  function focusAtsElement(el: HTMLElement) {
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const field = el.matches('input, textarea') ? el : el.querySelector<HTMLElement>('input, textarea');
    (field ?? el).focus({ preventScroll: true });
    el.classList.add('ats-focus-flash');
    window.setTimeout(() => el.classList.remove('ats-focus-flash'), 1800);
  }

  function goToAtsTarget(target: string) {
    const personal: Record<string, string> = {
      'personalInfo.email': 'Correo electrónico',
      'personalInfo.phone': 'Teléfono',
      email: 'Correo electrónico',
      'personalInfo.fullName': 'Nombre completo',
      phone: 'Teléfono',
    };
    const label = personal[target];
    if (label) {
      goTo('personalInfo');
      window.setTimeout(() => {
        const host = formRef.current?.querySelector<HTMLElement>(`[data-ats="${target}"]`);
        if (host) focusAtsElement(host);
      }, 60);
      return;
    }
    if (target === 'sectionOrder') {
      goTo('customization');
      return;
    }
    const parts = target.split('.');
    const key = parts[0] as EditorSection;
    const record = parts[1];
    if (sectionMeta.some((s) => s.key === key)) {
      goTo(key);
      window.setTimeout(() => {
        const scope = formRef.current?.querySelector<HTMLElement>(`[data-record="${key}.${record}"]`);
        if (!scope) return;
        const listLabel = key === 'workExperience' ? 'Logro' : 'Actividad';
        const bullet = parts[2] === 'achievements' ? Number(parts[3]) : NaN;
        const field = Number.isInteger(bullet)
          ? scope.querySelector<HTMLElement>(`[aria-label="${listLabel} ${bullet + 1}"]`)
          : scope.querySelector<HTMLElement>('input, textarea');
        if (field) {
          focusAtsElement(field);
          return;
        }
        focusAtsElement(scope);
      }, 60);
    }
  }

  const completionCount = defaultSectionOrder.filter((k) => completionFor(k, profile) === 'complete').length;
  const progress = Math.round((completionCount / defaultSectionOrder.length) * 100);

  const saveText = !persistenceEnabled
    ? 'Sesión temporal'
    : saveStatus === 'saving' ? 'Guardando…'
    : saveStatus === 'saved' ? 'Guardado en este dispositivo'
    : saveStatus === 'error' ? 'Error al guardar'
    : 'Cambios pendientes';


  async function handleExport() {
    if (!profile || !version) return;
    try {
      if (saveStatus === 'saving') await flushPendingSave();
      const state = useResumeStore.getState();
      const isFull = state.persistenceEnabled && state.saveStatus !== 'error';
      const backup = isFull
        ? await exportProfileBackup(profile.id)
        : exportMemoryBackup(profile, version, store.settings);
      const name = getFullName(profile.personalInfo).replace(/\s+/g, '_') || 'curriculum';
      downloadJson(`flexicv_${name}.json`, serializeBackup(backup));
      setNotice(
        isFull
          ? 'Respaldo exportado correctamente.'
          : 'Copia de emergencia descargada. Incluye la versión actual, sin foto ni otras versiones.',
      );
      setNoticeDetail(null);
    } catch (e) {
      setNotice('No pudimos exportar el respaldo. Reintentá; si sigue fallando, copiá tus datos desde el editor.');
      setNoticeDetail(e instanceof Error ? e.message : null);
    }
  }

  async function handleImport(file: File | null) {
    if (!file) return;
    try {
      const backup = await parseBackupFile(file);
      const inspection = await inspectBackupImport(backup);
      const ok = window.confirm(formatImportConfirmationMessage(backup, inspection));
      if (!ok) return;
      await importBackup(backup);
      await store.hydrate();
      await store.openProfile(backup.profile.id);
      setNotice(
        inspection.hadOrphanPhoto
          ? 'Respaldo importado correctamente. El archivo no incluía la fotografía, así que se recuperó el contenido sin foto.'
          : 'Respaldo importado correctamente.',
      );
      setNoticeDetail(null);
    } catch (e) {
      setNotice('El archivo no tiene un formato válido de respaldo de Flexi CV. Verificá que sea el JSON exportado desde Flexi CV e intentá de nuevo.');
      setNoticeDetail(e instanceof Error && !/no tiene un formato válido/.test(e.message) ? e.message : null);
    } finally {
      if (importRef.current) importRef.current.value = '';
    }
  }

  async function handleDeleteProfile() {
    await flushPendingSave();
    await store.deleteAllLocalData();
    window.location.href = '/crear';
  }

  const sectionButton = (s: SectionMeta) => {
    const status = isDataSection(s.key) ? completionFor(s.key, profile) : 'empty';
    const hidden = isDataSection(s.key) && version.hiddenSections.includes(s.key);
    const activeNow = active === s.key;
    const Icon = iconBySection[s.key];
    return (
      <button
        key={s.key}
        type="button"
        className={`ed-nav-btn ${activeNow ? 'active' : ''}`}
        onClick={() => goTo(s.key)}
        aria-current={activeNow ? 'true' : undefined}
      >
        <Icon size={16} className="ed-nav-icon" aria-hidden="true" />
        <span className="ed-nav-label">{s.label}</span>
        {hidden ? <span style={{ fontSize: '0.67rem', color: 'var(--text-muted)' }}>Oculta</span> : status === 'complete'
          ? <span className="ed-nav-status" style={{ background: 'var(--success)' }} aria-label="Completada" />
          : status === 'partial'
            ? <span className="ed-nav-status" style={{ background: 'var(--primary)' }} aria-label="En progreso" />
            : <span className="ed-nav-status" style={{ background: 'var(--border-strong)' }} aria-label="Sin completar" />}
      </button>
    );
  };

  const previewNode = (
    <div className="ed-preview-shell">
      <div className="ed-preview-toolbar">
        <div>
          <p style={{ margin: 0, fontWeight: 600, fontSize: '0.92rem' }}>Vista previa</p>
          <p style={{ margin: '0.2rem 0 0', fontSize: '0.75rem', color: 'var(--text-secondary)' }}>Vista instantánea. Revisá los saltos de página en el PDF.</p>
        </div>
        <div style={{ display: 'flex', gap: '0.35rem', alignItems: 'center', flexWrap: 'wrap' }}>
          <button type="button" className="ed-small-btn" aria-label="Reducir zoom" onClick={() => zoomOut()}><ZoomOut size={16} /></button>
          <button type="button" className="ed-small-btn" onClick={resetZoom} aria-label="Ajustar al ancho">Ajustar</button>
          <button type="button" className="ed-small-btn" aria-label="Aumentar zoom" onClick={() => zoomIn()}><ZoomIn size={16} /></button>
          <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)', minWidth: 46, textAlign: 'center' }}>{Math.round(zoom * 100)}%</span>
        </div>
      </div>
      <div className="ed-preview-viewport" ref={viewportRef}>
        <div className="ed-preview-scale-wrap" style={scaledSize}>
          <div className="ed-preview-doc" ref={documentRef} style={{ width: version.pageSize === 'a4' ? '210mm' : '8.5in', minHeight: version.pageSize === 'a4' ? '297mm' : '11in', transform: `scale(${zoom})`, padding: version.pageSize === 'a4' ? '18mm 16mm' : '0.85in 0.75in' }}>
            <ResumePreview profile={profile} version={version} />
          </div>
        </div>
      </div>
    </div>
  );

  const contentNav = (
    <div className="ed-nav-group">
      <p className="ed-nav-title">Contenido</p>
      <nav className="ed-nav" aria-label="Secciones de contenido">
        {orderedSections.filter((s) => isDataSection(s.key)).map(sectionButton)}
      </nav>
    </div>
  );
  const docNav = (
    <div className="ed-nav-group">
      <p className="ed-nav-title">Documento</p>
      <nav className="ed-nav" aria-label="Configuración del documento">
        {orderedSections.filter((s) => !isDataSection(s.key)).map(sectionButton)}
      </nav>
    </div>
  );

  return (
    <div id="contenido" className="ed-root">
      <style>{`
        .ed-root { height: 100vh; height: 100dvh; display:flex; flex-direction:column; background: var(--background); color: var(--text-primary); }
        .ed-layout { display: grid; grid-template-columns: minmax(0,1fr); grid-template-rows: minmax(0,1fr); min-height:0; flex:1; }
        .ed-sidebar { display: none; border-right: 1px solid var(--border); background: var(--mint); padding: 1rem 0.75rem; overflow: auto; }
        .ed-main { min-width: 0; min-height:0; padding: 1rem; overflow:auto; }
        .ed-layout.full-preview { grid-template-columns:minmax(0,1fr); }
        .full-preview .ed-sidebar { display:none; }
        .ed-preview-pane { display: none; border-left: 1px solid var(--border); background: var(--mint-strong); padding: 1rem; min-width: 0; min-height:0; }
        .ed-top { flex:none; position: sticky; top: 0; z-index: 40; border-bottom: 1px solid var(--border); background: rgba(245,247,243,0.94); backdrop-filter: blur(10px); }
        .ed-top-inner { min-height: 64px; display:flex; align-items:center; justify-content:space-between; gap:0.75rem; padding: 0.5rem 1rem; }
        .ed-brand { display:inline-flex; justify-content:center; min-width:44px; min-height:44px; align-items:center; gap:0.6rem; font-weight:700; color:var(--primary); text-decoration:none; flex:none; }
        .ed-brand-mark { display:block; width:36px; height:36px; flex:none; }
        .ed-docmeta { min-width:0; flex:1; }
        .ed-docname { min-height:44px; font-weight: 700; font-size: 0.95rem; border: none; background: transparent; min-width: 0; width: 100%; max-width: 320px; padding: 0.35rem 0; color: var(--text-primary); border-radius: 0; }
        .ed-docname:focus { outline: none; box-shadow: inset 0 -2px 0 var(--primary); }
        .ed-save { font-size: 0.74rem; color: var(--text-muted); display:flex; gap:0.45rem; align-items:center; min-width:0; }
        .ed-save-dot { width:7px; height:7px; border-radius:999px; flex:none; }
        .ed-save-alert { margin: 0.75rem 1rem 0; padding: 0.85rem 1rem; border-radius: 10px; background: #FDF7F7; border: 1px solid #F1D2D2; color: #8F1D1D; font-size: 0.9rem; display: flex; justify-content: space-between; align-items: flex-start; gap: 0.75rem 1rem; flex-wrap: wrap; max-width: calc(100% - 2rem); box-sizing: border-box; overflow-wrap: anywhere; }
        .ed-save-alert-copy { flex: 1 1 220px; min-width: 0; line-height: 1.45; }
        .ed-top-actions { display:flex; align-items:center; gap:0.5rem; flex:none; }
        .ed-icon-btn { min-height:44px; min-width:44px; padding:0.6rem 0.95rem; border-radius:999px; border:1px solid var(--control-border); background:var(--surface); color:var(--text-primary); display:inline-flex; align-items:center; gap:0.5rem; font-size:0.84rem; font-weight: 700; }
        .ed-icon-btn:hover { background: var(--mint); border-color: var(--primary); }
        .ed-icon-btn.primary { background: var(--primary); color:#fff; border-color: var(--primary); }
        .ed-icon-btn.primary:hover { background: var(--primary-hover); border-color: var(--primary-hover); }
        .ed-icon-btn:disabled { opacity: 0.55; cursor: not-allowed; }
        .ed-icon-btn .btn-label { display:none; }
        .ed-mobile-bar { flex:none; background: rgba(255,255,255,0.97); backdrop-filter: blur(10px); border-top: 1px solid var(--border); padding: 0.45rem 0.6rem calc(0.45rem + env(safe-area-inset-bottom)); display: grid; grid-template-columns: repeat(4,1fr); gap: 0.35rem; }
        .ed-mobile-bar button { border: none; background: transparent; padding: 0.55rem 0.2rem; border-radius: 12px; font-size: 0.7rem; font-weight: 700; color: var(--text-secondary); display:flex; flex-direction:column; align-items:center; gap:0.25rem; min-height:48px; }
        .ed-mobile-bar button.active { background: var(--mint-strong); color: var(--primary); }
        .ed-mobile-bar svg { width:18px; height:18px; }
        .ed-drawer { position:fixed; inset:0; width:100%; height:100%; max-width:none; max-height:none; margin:0; padding:0; border:0; background:transparent; }
        .ed-drawer::backdrop { background:transparent; }
        .ed-drawer-back { position:absolute; inset:0; background: rgb(18 63 56 / 38%); }
        .ed-drawer-panel { position:absolute; left:0; top:0; bottom:0; width:min(332px, calc(100% - 1.5rem)); background: var(--surface); border-right:1px solid var(--border); padding:1rem; overflow:auto; box-shadow: var(--shadow-float); }
        .ed-section-card { container-type:inline-size; overflow-wrap:anywhere; background: var(--surface); border: 1px solid var(--border); border-radius: 20px; padding: 1.25rem; box-shadow: var(--shadow-card); max-width: 980px; }
        .ed-section-card .btn { white-space:normal; max-width:100%; }
        .ed-section-card label:has(input[type=checkbox]), .ed-section-card a { min-height:44px; }
        .ed-field-grid { display:grid; gap:1rem; grid-template-columns: 1fr; }
        .ed-item-card { border:1px solid var(--border); border-radius:14px; padding:1rem; background:#F8FBF8; }
        .ed-item-head { display:flex; flex-wrap:wrap; justify-content:space-between; gap:0.75rem; align-items:flex-start; margin-bottom:0.75rem; }
        .ed-item-actions { display:flex; gap:0.35rem; flex-wrap:wrap; }
        .ed-small-btn { min-height:44px; min-width:44px; padding:0.45rem 0.8rem; border-radius:999px; border:1px solid var(--border-strong); background: var(--surface); font-size:0.78rem; font-weight: 700; color:var(--text-secondary); display:inline-flex; align-items:center; justify-content:center; gap:0.35rem; }
        .ed-small-btn:hover { background: var(--mint); color: var(--primary); border-color: var(--primary); }
        .ats-focus-flash { outline: 2px solid var(--primary); outline-offset: 2px; border-radius: 12px; transition: outline-color 0.3s ease; }
        .ed-nav-group { margin-bottom: 1rem; }
        .ed-nav-title { margin: 0 0 0.5rem; padding: 0 0.65rem; font-size: 0.68rem; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--text-muted); }
        .ed-nav { display:grid; gap:0.1rem; }
        .ed-nav-btn { width:100%; text-align:left; padding:0.68rem 0.7rem; border-radius:11px; border:none; background:transparent; color:var(--text-secondary); display:flex; align-items:center; gap:0.7rem; font-size:0.88rem; min-height:44px; }
        .ed-nav-btn:hover { background: var(--mint-strong); color: var(--text-primary); }
        .ed-nav-btn.active { background: var(--surface); color: var(--primary); font-weight: 700; box-shadow: inset 0 0 0 1px var(--border), 0 2px 8px rgb(18 63 56 / 6%); }
        .ed-nav-icon { width:16px; height:16px; color:var(--text-muted); flex:none; }
        .ed-nav-btn.active .ed-nav-icon { color: var(--primary); }
        .ed-nav-label { flex:1; min-width:0; }
        .ed-nav-status { width:8px; height:8px; border-radius:999px; flex:none; }
        .ed-preview-shell { min-width:0; height:100%; display:flex; flex-direction:column; }
        .ed-preview-toolbar { display:flex; justify-content:space-between; align-items:flex-start; gap:0.75rem; margin-bottom:0.75rem; flex-wrap:wrap; }
        .ed-preview-toolbar p { color: var(--text-secondary); }
        .ed-preview-viewport { overflow:auto; padding:0.75rem; background: var(--mint-strong); border-radius:16px; min-height:0; flex:1; max-width:100%; overscroll-behavior:contain; }
        /* La caja de desplazamiento debe seguir la hoja transformada, incluso con zoom manual. */
        .ed-preview-scale-wrap { margin:0 auto; overflow:clip; box-shadow:var(--shadow-doc); }
        .ed-preview-doc { background: white; margin: 0; overflow-wrap:anywhere; border: 1px solid var(--border); transform-origin: top left; }
        .ed-form-section { display:grid; gap:1rem; }
        .ed-form-block { border:1px solid var(--border); border-radius:16px; padding:1rem; background:#F8FBF8; }
        .ed-form-block h2 { margin:0; font-size:0.92rem; font-weight:700; color:var(--text-primary); }
        .ed-form-block p.desc { margin:0.3rem 0 0; font-size:0.8rem; color:var(--text-muted); line-height:1.6; }
        @media (max-width: 420px) {
          .ed-top-inner { padding: 0.5rem 0.75rem; gap:0.5rem; }
          .ed-docname { max-width: 170px; font-size:0.9rem; }
          .ed-save { font-size:0.68rem; gap:0.35rem; min-width:0; flex-wrap:wrap; }
          .ed-save-text { white-space:normal; overflow:visible; min-width:0; line-height:1.25; }
          .ed-save-time { display:none; }
          .ed-save-warning { font-size:0.68rem; white-space:normal; }
          .ed-save-alert { margin: 0.5rem 0.75rem 0; padding: 0.75rem 0.85rem; max-width: calc(100% - 1.5rem); font-size: 0.84rem; }
          .ed-brand-mark { width:36px; height:36px; }
        }
        @media (min-width: 700px) {
          .ed-icon-btn .btn-label { display:inline; }
        }
        @container (min-width: 560px) {
          .ed-field-grid.two { grid-template-columns: repeat(2, minmax(0,1fr)); }
        }
        @media (min-width: 980px) {
          .ed-layout { grid-template-columns: 260px minmax(0, 1fr); }
          .ed-sidebar { display: block; }
          .ed-main { padding: 1.5rem; padding-bottom: 2rem; }
          .ed-mobile-bar { display: none; }
          .full-preview .ed-main { padding: 0.5rem 1rem; }
          .ed-layout.desktop-preview { grid-template-columns: 260px minmax(0, 1fr) minmax(380px, 44%); }
          .ed-preview-pane { display: block; }
          .ed-preview-pane.hidden { display: none; }
        }
      `}</style>

      <header className="ed-top">
        <div className="ed-top-inner">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: 0, flex: 1 }}>
            <a href="/" className="ed-brand" onClick={() => void flushPendingSave()} aria-label="Ir al inicio de Flexi CV">
              <img src="/brand/simbolo.svg" width={36} height={36} alt="" className="ed-brand-mark" />
            </a>
            <div className="ed-docmeta">
              <input className="ed-docname" value={version.name} onChange={(e) => setV((v) => ({ ...v, name: e.target.value || 'Mi currículum' }))} aria-label="Nombre del documento" />
              <div className={!persistenceEnabled || saveStatus === 'error' ? 'ed-save ed-save-warning' : 'ed-save'} aria-live="polite">
                <span className="ed-save-dot" style={{ background: saveStatus === 'error' ? 'var(--danger)' : !persistenceEnabled || saveStatus === 'saving' ? '#C98A2E' : 'var(--success)' }} aria-hidden="true"></span>
                <span className="ed-save-text">
                  {saveText}
                  {saveStatus === 'saved' && profile.updatedAt ? <span className="ed-save-time">{` · ${formatSavedTime(profile.updatedAt)}`}</span> : ''}
                </span>
              </div>
            </div>
          </div>
          <div className="ed-top-actions">
            <button
              type="button"
              className={`ed-icon-btn ${showPreview ? 'primary' : ''}`}
              onClick={() => { resetZoom(); setViewMode((m) => m === 'preview' ? 'edit' : 'preview'); }}
              aria-pressed={showPreview}
              aria-label={showPreview ? 'Volver a editar' : 'Ver vista previa'}
            >
              {showPreview ? <Pencil size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
              <span className="btn-label">{showPreview ? 'Editar' : 'Vista previa'}</span>
            </button>
            <button type="button" className="ed-icon-btn" onClick={() => goTo('settings')} aria-label="Abrir ajustes">
              <Settings2 size={16} aria-hidden="true" />
              <span className="btn-label">Ajustes</span>
            </button>
          </div>
          <PdfActions profile={profile} version={version} persistent={persistenceEnabled} onNavigate={goToAtsTarget} />
        </div>
      </header>

      {saveError && (
        <div role="alert" className="ed-save-alert">
          <span className="ed-save-alert-copy">
            No pudimos guardar tu último cambio en este dispositivo. Tus cambios siguen en esta pestaña. Descargá la copia de emergencia antes de cerrarla. Incluye la versión actual, sin foto ni otras versiones.
            <details style={{ marginTop: '0.35rem' }}>
              <summary style={{ cursor: 'pointer' }}>Detalle técnico</summary>
              <code style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{saveError}</code>
            </details>
          </span>
          <button type="button" className="ed-small-btn" onClick={() => void handleExport()}><Download size={14} aria-hidden="true" /> Exportar respaldo</button>
        </div>
      )}
      {notice && (
        <div role="status" style={{ margin: '0.75rem 1rem 0', padding: '0.85rem 1rem', borderRadius: 10, background: '#F7F8F6', border: '1px solid #E3E5E0', color: 'var(--text-secondary)', fontSize: '0.9rem' }}>
          {notice}
          {noticeDetail && (
            <details style={{ marginTop: '0.35rem' }}>
              <summary style={{ cursor: 'pointer' }}>Detalle técnico</summary>
              <code style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>{noticeDetail}</code>
            </details>
          )}
        </div>
      )}

      <div className={`ed-layout ${showPreview ? 'full-preview' : desktopSplit ? 'desktop-preview' : ''}`}>
        <aside className="ed-sidebar" aria-label="Secciones del currículum">
          <div style={{ padding: '0.35rem 0.65rem 1rem' }}>
            <p style={{ margin: 0, fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em', fontWeight: 700 }}>Progreso</p>
            <div style={{ marginTop: '0.55rem', height: 6, background: 'var(--mint-strong)', borderRadius: 999, overflow: 'hidden' }}>
              <div style={{ width: `${progress}%`, height: '100%', background: 'var(--primary)', borderRadius: 999 }} />
            </div>
            <p style={{ margin: '0.45rem 0 0', fontSize: '0.76rem', color: 'var(--text-secondary)' }}>{progress}% completado</p>
          </div>
          {contentNav}
          {docNav}
        </aside>

        <main className="ed-main" ref={formRef} id="contenido-editor">
          {showPreview ? previewNode : (
            <div className="ed-section-card">
              <div style={{ marginBottom: '1.25rem' }}>
                <h1 style={{ margin: '0.7rem 0 0', fontSize: 'clamp(1.5rem, 4vw, 2.1rem)', lineHeight: 1.15, letterSpacing: '-0.02em' }}>{activeMeta.label}</h1>
                <p style={{ margin: '0.6rem 0 0', color: 'var(--text-secondary)', lineHeight: 1.75 }}>{activeMeta.description}</p>
              </div>

              <AssistantEntryCard key={profile.id + String(persistenceEnabled)} profile={profile} persistent={persistenceEnabled} active={active}
                firstJob={version.sectionOrder.join() === firstJobOrder.join()}
                onApplied={(target, message) => { setNotice(message); goTo(target); }} />
              {renderSection(active, profile, version, setP, setV, { setNotice, importRef, handleExport, handleImport, confirmDeleteAll, setConfirmDeleteAll, confirmDeleteProfile, setConfirmDeleteProfile, handleDeleteProfile, persistenceEnabled, saveStatus, setPersistenceEnabled: store.setPersistenceEnabled })}

              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '0.75rem', marginTop: '1.5rem', paddingTop: '1rem', borderTop: '1px solid var(--border)', flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-secondary" onClick={goPrev} disabled={activeIndex <= 0}>Anterior</button>
                <button type="button" className="btn btn-primary" onClick={goNext} disabled={activeIndex >= orderedSections.length - 1}>Siguiente</button>
              </div>
            </div>
          )}
        </main>

        <aside className={`ed-preview-pane ${desktopSplit ? '' : 'hidden'}`} aria-label="Vista previa del documento">
          {desktopSplit ? previewNode : null}
        </aside>
      </div>

      <nav className="ed-mobile-bar" aria-label="Navegación del editor">
        <button type="button" onClick={() => { drawerRef.current?.showModal(); setMobileNavOpen(true); }} aria-label="Abrir secciones" aria-expanded={mobileNavOpen}>
          <Menu aria-hidden="true" /><span>Secciones</span>
        </button>
        <button type="button" className={!showPreview ? 'active' : ''} onClick={() => { resetZoom(); setViewMode('edit'); }} aria-pressed={!showPreview}>
          <Pencil aria-hidden="true" /><span>Editar</span>
        </button>
        <button type="button" className={showPreview ? 'active' : ''} onClick={() => { resetZoom(); setViewMode('preview'); }} aria-pressed={showPreview}>
          <Eye aria-hidden="true" /><span>Vista previa</span>
        </button>
        <button type="button" onClick={() => goTo('settings')}>
          <Settings2 aria-hidden="true" /><span>Ajustes</span>
        </button>
      </nav>

      <dialog ref={drawerRef} className="ed-drawer" aria-label="Secciones del currículum" onClose={() => setMobileNavOpen(false)}>
        <div className="ed-drawer-back" onClick={() => drawerRef.current?.close()} />
        <div className="ed-drawer-panel">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <p style={{ margin: 0, fontWeight: 600 }}>Secciones</p>
            <button type="button" className="ed-small-btn" onClick={() => drawerRef.current?.close()} aria-label="Cerrar menú"><X size={16} aria-hidden="true" /></button>
          </div>
          <div style={{ marginBottom: '1rem', padding: '0 0.25rem' }}>
            <div style={{ height: 6, background: 'var(--mint-strong)', borderRadius: 999, overflow: 'hidden' }}><div style={{ width: `${progress}%`, height: '100%', background: 'var(--primary)' }} /></div>
            <p style={{ margin: '0.45rem 0 0', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>{progress}% completado</p>
          </div>
          {contentNav}
          {docNav}
        </div>
      </dialog>
    </div>
  );
}
function Field({ label, hint, error, children, required }: { label: string; hint?: string; error?: string; children: ReactNode; required?: boolean }) {
  const child = React.isValidElement(children)
    ? React.cloneElement(children as React.ReactElement<Record<string, unknown>>, { 'aria-label': (children as React.ReactElement<Record<string, unknown>>).props['aria-label'] ?? label })
    : children;
  return (
    <label style={{ display: 'block' }}>
      <span className="input-label">{label}{required ? ' *' : ''}</span>
      {child}
      {hint && !error && <span className="input-hint" style={{ display: 'block' }}>{hint}</span>}
      {error && <span className="input-error" role="alert" style={{ display: 'block' }}>{error}</span>}
    </label>
  );
}

function Activities({items,onChange}:{items:string[];onChange:(next:string[])=>void}){
  if(!items.length)return null;
  return <div style={{display:'grid',gap:'0.6rem',marginTop:'1rem'}}>
    <p className="input-label">Logros o actividades</p>
    {items.map((text,i)=><div key={i} style={{display:'flex',gap:'0.5rem'}}>
      <TextArea rows={2} aria-label={`Actividad ${i+1}`} value={text} onChange={e=>onChange(items.map((v,j)=>i===j?e.target.value:v))}/>
      <button type="button" className="ed-small-btn" aria-label="Eliminar actividad" onClick={()=>onChange(items.filter((_,j)=>i!==j))}><X size={14}/></button>
    </div>)}
  </div>;
}

function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...props} className={`field-input ${props.className ?? ''}`.trim()} />;
}
function TextArea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea {...props} className={`field-input field-textarea ${props.className ?? ''}`.trim()} />;
}
function SelectInput(props: React.SelectHTMLAttributes<HTMLSelectElement>) {
  return <select {...props} className={`field-input ${props.className ?? ''}`.trim()} />;
}

function DateFields({
  label, value, onChange, allowCurrent, current, onCurrentChange, disabledEnd
}: {
  label: string;
  value?: PartialDate;
  onChange: (next?: PartialDate) => void;
  allowCurrent?: boolean;
  current?: boolean;
  onCurrentChange?: (v: boolean) => void;
  disabledEnd?: boolean;
}) {
  const [pendingMonth, setPendingMonth] = useState<number>();
  const months = ['Mes', 'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'];
  return (
    <div>
      <span className="input-label">{label}</span>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
        <SelectInput value={value || disabledEnd ? monthValue(value) : pendingMonth ?? ''} onChange={(e) => {
          const m = e.target.value ? Number(e.target.value) : undefined;
          if (value) onChange({ year: value.year, month: m });
          else setPendingMonth(m);
        }} disabled={disabledEnd} aria-label={`${label} mes`}>
          {months.map((m, i) => <option key={m} value={i === 0 ? '' : String(i)}>{m}</option>)}
        </SelectInput>
        <TextInput inputMode="numeric" placeholder="Año" value={yearValue(value)} onChange={(e) => {
          const raw = e.target.value.replace(/\D/g, '').slice(0, 4);
          const y = raw ? Number(raw) : undefined;
          const month = value?.month ?? pendingMonth;
          setPendingMonth(undefined);
          onChange(y ? { year: y, month } : undefined);
        }} disabled={disabledEnd} aria-label={`${label} año`} />
      </div>
      {!!pendingMonth && !value && !disabledEnd && (
        <small role="status">Ingresá el año para guardar el mes.</small>
      )}
      {allowCurrent && onCurrentChange && (
        <label style={{ display: 'inline-flex', gap: '0.55rem', alignItems: 'center', marginTop: '0.7rem', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
          <input type="checkbox" checked={!!current} onChange={(e) => onCurrentChange(e.target.checked)} />
          <span>Actualmente aquí</span>
        </label>
      )}
    </div>
  );
}

function moveItem<T>(arr: T[], index: number, dir: -1 | 1): T[] {
  const next = [...arr];
  const j = index + dir;
  if (j < 0 || j >= next.length) return arr;
  const [item] = next.splice(index, 1);
  next.splice(j, 0, item);
  return next;
}

type Ctx = {
  setNotice: (s: string | null) => void;
  importRef: React.RefObject<HTMLInputElement | null>;
  handleExport: () => Promise<void>;
  handleImport: (file: File | null) => Promise<void>;
  confirmDeleteAll: boolean;
  setConfirmDeleteAll: (v: boolean) => void;
  confirmDeleteProfile: boolean;
  setConfirmDeleteProfile: (v: boolean) => void;
  handleDeleteProfile: () => Promise<void>;
  persistenceEnabled: boolean;
  saveStatus: SaveStatus;
  setPersistenceEnabled: (enabled: boolean) => Promise<void>;
};

function renderSection(
  key: EditorSection,
  profile: ResumeProfile,
  version: ResumeVersion,
  setP: (updater: (prev: ResumeProfile) => ResumeProfile) => void,
  setV: (updater: (prev: ResumeVersion) => ResumeVersion) => void,
  ctx: Ctx,
) {
  const p = profile.personalInfo;

  if (key === 'personalInfo') {
    return (
      <div className="ed-form-section">
        <div className="ed-form-block">
          <h2>Identidad</h2>
          <p className="desc">Cómo querés que te identifiquen en el CV.</p>
          <div className="ed-field-grid two" style={{ marginTop: '1rem' }}>
            <Field label="Nombres"><TextInput value={p.firstName} onChange={(e) => setP((prev) => ({ ...prev, personalInfo: { ...prev.personalInfo, firstName: e.target.value } }))} placeholder="Ej. Ana Sofía" autoComplete="given-name" /></Field>
            <Field label="Apellidos"><TextInput value={p.lastName} onChange={(e) => setP((prev) => ({ ...prev, personalInfo: { ...prev.personalInfo, lastName: e.target.value } }))} placeholder="Ej. Ramírez" autoComplete="family-name" /></Field>
            <div style={{ gridColumn: '1 / -1' }}>
              <Field label="Título profesional" hint="El puesto o perfil que querés comunicar. Ej: Auxiliar administrativa, Estudiante de ingeniería.">
                <TextInput value={p.professionalTitle} onChange={(e) => setP((prev) => ({ ...prev, personalInfo: { ...prev.personalInfo, professionalTitle: e.target.value } }))} placeholder="Ej. Asistente administrativa" />
              </Field>
            </div>
          </div>
        </div>

        <div className="ed-form-block">
          <h2>Contacto</h2>
          <p className="desc">Datos para que te puedan contactar.</p>
          <div className="ed-field-grid two" style={{ marginTop: '1rem' }}>
            <div data-ats="personalInfo.email"><Field label="Correo electrónico"><TextInput type="email" value={p.email} onChange={(e) => setP((prev) => ({ ...prev, personalInfo: { ...prev.personalInfo, email: e.target.value } }))} placeholder="nombre@ejemplo.com" autoComplete="email" /></Field></div>
            <div data-ats="personalInfo.phone"><Field label="Teléfono" hint="Incluí código de país si aplica."><TextInput value={p.phone} onChange={(e) => setP((prev) => ({ ...prev, personalInfo: { ...prev.personalInfo, phone: e.target.value } }))} placeholder="+503 0000 0000" autoComplete="tel" /></Field></div>
          </div>
        </div>

        <div className="ed-form-block">
          <h2>Ubicación</h2>
          <p className="desc">Opcional, pero útil para vacantes locales.</p>
          <div className="ed-field-grid two" style={{ marginTop: '1rem' }}>
            <Field label="País"><TextInput value={p.country} onChange={(e) => setP((prev) => ({ ...prev, personalInfo: { ...prev.personalInfo, country: e.target.value } }))} placeholder="El Salvador" /></Field>
            <Field label="Departamento"><TextInput value={p.department} onChange={(e) => setP((prev) => ({ ...prev, personalInfo: { ...prev.personalInfo, department: e.target.value } }))} placeholder="San Salvador" /></Field>
            <Field label="Ciudad / municipio"><TextInput value={p.city} onChange={(e) => setP((prev) => ({ ...prev, personalInfo: { ...prev.personalInfo, city: e.target.value } }))} placeholder="San Salvador" /></Field>
          </div>
        </div>

        <div className="ed-form-block">
          <h2>Enlaces</h2>
          <p className="desc">Opcional. Agregá solo los que aporten valor al puesto.</p>
          <div className="ed-field-grid two" style={{ marginTop: '1rem' }}>
            <Field label="LinkedIn"><TextInput value={p.linkedin} onChange={(e) => setP((prev) => ({ ...prev, personalInfo: { ...prev.personalInfo, linkedin: e.target.value } }))} placeholder="https://linkedin.com/in/tu-perfil" /></Field>
            <Field label="GitHub"><TextInput value={p.github} onChange={(e) => setP((prev) => ({ ...prev, personalInfo: { ...prev.personalInfo, github: e.target.value } }))} placeholder="https://github.com/tu-usuario" /></Field>
            <Field label="Portafolio"><TextInput value={p.portfolio} onChange={(e) => setP((prev) => ({ ...prev, personalInfo: { ...prev.personalInfo, portfolio: e.target.value } }))} placeholder="https://tu-portafolio.com" /></Field>
            <Field label="Sitio web"><TextInput value={p.website} onChange={(e) => setP((prev) => ({ ...prev, personalInfo: { ...prev.personalInfo, website: e.target.value } }))} placeholder="https://ejemplo.com" /></Field>
          </div>
        </div>

        <div className="ed-form-block" style={{ background: '#FAFAF8' }}>
          <h2>Fotografía</h2>
          <p className="desc">Opcional y desactivada por defecto. Para empleos en El Salvador y CVs ATS, normalmente es mejor no incluir foto.</p>
          <p style={{ margin: '0.75rem 0 0', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>Podés activar la foto en la sección <strong>Personalización</strong> cuando lo necesités.</p>
        </div>
      </div>
    );
  }

  if (key === 'professionalSummary') {
    const value = profile.professionalSummary;
    return (
      <div>
        <Field label="Resumen profesional" hint="Recomendación: 2 a 4 líneas. Contá quién sos, qué sabés hacer y qué tipo de oportunidad buscás.">
          <TextArea value={value} onChange={(e) => setP((prev) => ({ ...prev, professionalSummary: e.target.value }))} placeholder="Ej. Estudiante de administración con interés en atención al cliente y organización de documentos. Me caracterizo por la responsabilidad y las ganas de aprender." rows={6} />
        </Field>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '1rem', marginTop: '0.5rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
          <span>{value.trim().length} caracteres</span>
          <span>{value.trim().length < 80 ? 'Podés agregar un poco más de contexto.' : value.trim().length > 500 ? 'Intentá hacerlo más breve.' : 'Buena longitud.'}</span>
        </div>
        <div style={{ marginTop: '1rem', padding: '1rem', borderRadius: 12, background: '#FAFAF8', border: '1px solid #ECECEA' }}>
          <p style={{ margin: 0, fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-primary)' }}>Ejemplos orientativos</p>
          <ul style={{ margin: '0.6rem 0 0', paddingLeft: '1.1rem', color: 'var(--text-secondary)', lineHeight: 1.75, fontSize: '0.86rem' }}>
            <li>“Estudiante de bachillerato con interés en atención al cliente. Responsable, puntual y con disposición para aprender.”</li>
            <li>“Auxiliar administrativo con experiencia en organización de archivos y atención a usuarios. Busco aportar orden y seguimiento a un equipo de trabajo.”</li>
          </ul>
        </div>
      </div>
    );
  }

  if (key === 'workExperience') {
    const items = profile.workExperience;
    return (
      <div style={{ display: 'grid', gap: '1rem' }}>
        {items.length === 0 && <p style={{ margin: 0, color: 'var(--text-secondary)', lineHeight: 1.75 }}>Agregá trabajos formales, informales o experiencias familiares. Si es tu primer empleo, también podés usar proyectos o voluntariado.</p>}
        {items.map((item, index) => (
          <div className="ed-item-card" key={item.id} data-record={`workExperience.${index}`}>
            <div className="ed-item-head">
              <div>
                <p style={{ margin: 0, fontWeight: 600, fontSize: '0.95rem' }}>{item.position || 'Experiencia'}</p>
                <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>{item.company || 'Sin empresa aún'}</p>
              </div>
              <div className="ed-item-actions">
                <button type="button" className="ed-small-btn" onClick={() => setP((prev) => ({ ...prev, workExperience: moveItem(prev.workExperience, index, -1) }))} aria-label="Mover arriba"><ChevronUp size={14} /></button>
                <button type="button" className="ed-small-btn" onClick={() => setP((prev) => ({ ...prev, workExperience: moveItem(prev.workExperience, index, 1) }))} aria-label="Mover abajo"><ChevronDown size={14} /></button>
                <button type="button" className="ed-small-btn" onClick={() => setP((prev) => ({ ...prev, workExperience: prev.workExperience.filter((x) => x.id !== item.id) }))}><Trash2 size={14} aria-hidden="true" /> Eliminar</button>
              </div>
            </div>
            <div className="ed-field-grid two">
              <Field label="Cargo o rol"><TextInput value={item.position} onChange={(e) => setP((prev) => ({ ...prev, workExperience: prev.workExperience.map((x) => x.id === item.id ? { ...x, position: e.target.value } : x) }))} placeholder="Ej. Auxiliar de tienda" /></Field>
              <Field label="Empresa o lugar"><TextInput value={item.company} onChange={(e) => setP((prev) => ({ ...prev, workExperience: prev.workExperience.map((x) => x.id === item.id ? { ...x, company: e.target.value } : x) }))} placeholder="Ej. Negocio familiar" /></Field>
              <Field label="Ubicación"><TextInput value={item.location} onChange={(e) => setP((prev) => ({ ...prev, workExperience: prev.workExperience.map((x) => x.id === item.id ? { ...x, location: e.target.value } : x) }))} placeholder="San Salvador, El Salvador" /></Field>
              <Field label="Tipo de experiencia"><TextInput value={item.employmentType} onChange={(e) => setP((prev) => ({ ...prev, workExperience: prev.workExperience.map((x) => x.id === item.id ? { ...x, employmentType: e.target.value } : x) }))} placeholder="Tiempo completo, informal, familiar..." /></Field>
              <DateFields label="Fecha de inicio" value={item.startDate} onChange={(d) => setP((prev) => ({ ...prev, workExperience: prev.workExperience.map((x) => x.id === item.id ? { ...x, startDate: d } : x) }))} />
              <DateFields label="Fecha de fin" value={item.endDate} onChange={(d) => setP((prev) => ({ ...prev, workExperience: prev.workExperience.map((x) => x.id === item.id ? { ...x, endDate: d } : x) }))} allowCurrent current={item.current} disabledEnd={item.current} onCurrentChange={(checked) => setP((prev) => ({ ...prev, workExperience: prev.workExperience.map((x) => x.id === item.id ? { ...x, current: checked, endDate: checked ? undefined : x.endDate } : x) }))} />
            </div>
            <div style={{ marginTop: '1rem' }}>
              <Field label="Descripción breve" hint="Opcional. Podés resumir el contexto en una línea.">
                <TextArea value={item.description} onChange={(e) => setP((prev) => ({ ...prev, workExperience: prev.workExperience.map((x) => x.id === item.id ? { ...x, description: e.target.value } : x) }))} placeholder="Ej. Apoyo en atención al cliente y organización del local." rows={3} />
              </Field>
            </div>
            <div style={{ marginTop: '1rem' }}>
              <p className="input-label">Logros o actividades</p>
              <div style={{ display: 'grid', gap: '0.6rem' }}>
                {item.achievements.map((ach, i) => (
                  <div key={i} style={{ display: 'flex', gap: '0.5rem' }}>
                    <TextInput value={ach} onChange={(e) => setP((prev) => ({ ...prev, workExperience: prev.workExperience.map((x) => x.id === item.id ? { ...x, achievements: x.achievements.map((a, ai) => ai === i ? e.target.value : a) } : x) }))} placeholder="Ej. Atendí consultas de clientes por WhatsApp." aria-label={`Logro ${i + 1}`} />
                    <button type="button" className="ed-small-btn" onClick={() => setP((prev) => ({ ...prev, workExperience: prev.workExperience.map((x) => x.id === item.id ? { ...x, achievements: x.achievements.filter((_, ai) => ai !== i) } : x) }))} aria-label="Eliminar logro"><X size={14} /></button>
                  </div>
                ))}
              </div>
              <button type="button" className="ed-small-btn" style={{ marginTop: '0.7rem' }} onClick={() => setP((prev) => ({ ...prev, workExperience: prev.workExperience.map((x) => x.id === item.id ? { ...x, achievements: [...x.achievements, ''] } : x) }))}>+ Agregar actividad</button>
            </div>
          </div>
        ))}
        <div><button type="button" className="btn btn-secondary" onClick={() => setP((prev) => ({ ...prev, workExperience: [...prev.workExperience, createWorkExperience()] }))}>+ Agregar experiencia</button></div>
      </div>
    );
  }

  if (key === 'education') {
    const items = profile.education;
    return (
      <div style={{ display: 'grid', gap: '1rem' }}>
        {items.map((item, index) => (
          <div className="ed-item-card" key={item.id} data-record={`education.${index}`}>
            <div className="ed-item-head">
              <div>
                <p style={{ margin: 0, fontWeight: 600, fontSize: '0.95rem' }}>{item.degree || 'Estudio'}</p>
                <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>{item.institution || 'Sin institución aún'}</p>
              </div>
              <div className="ed-item-actions">
                <button type="button" className="ed-small-btn" onClick={() => setP((prev) => ({ ...prev, education: moveItem(prev.education, index, -1) }))} aria-label="Mover arriba"><ChevronUp size={14} /></button>
                <button type="button" className="ed-small-btn" onClick={() => setP((prev) => ({ ...prev, education: moveItem(prev.education, index, 1) }))} aria-label="Mover abajo"><ChevronDown size={14} /></button>
                <button type="button" className="ed-small-btn" onClick={() => setP((prev) => ({ ...prev, education: prev.education.filter((x) => x.id !== item.id) }))}><Trash2 size={14} aria-hidden="true" /> Eliminar</button>
              </div>
            </div>
            <div className="ed-field-grid two">
              <Field label="Institución"><TextInput value={item.institution} onChange={(e) => setP((prev) => ({ ...prev, education: prev.education.map((x) => x.id === item.id ? { ...x, institution: e.target.value } : x) }))} placeholder="Ej. Universidad de El Salvador" /></Field>
              <Field label="Título o estudio"><TextInput value={item.degree} onChange={(e) => setP((prev) => ({ ...prev, education: prev.education.map((x) => x.id === item.id ? { ...x, degree: e.target.value } : x) }))} placeholder="Ej. Bachillerato técnico" /></Field>
              <Field label="Especialidad / área"><TextInput value={item.fieldOfStudy} onChange={(e) => setP((prev) => ({ ...prev, education: prev.education.map((x) => x.id === item.id ? { ...x, fieldOfStudy: e.target.value } : x) }))} placeholder="Ej. Administración" /></Field>
              <DateFields label="Fecha de inicio" value={item.startDate} onChange={(d) => setP((prev) => ({ ...prev, education: prev.education.map((x) => x.id === item.id ? { ...x, startDate: d } : x) }))} />
              <DateFields label="Fecha de fin" value={item.endDate} onChange={(d) => setP((prev) => ({ ...prev, education: prev.education.map((x) => x.id === item.id ? { ...x, endDate: d } : x) }))} allowCurrent current={item.current} disabledEnd={item.current} onCurrentChange={(checked) => setP((prev) => ({ ...prev, education: prev.education.map((x) => x.id === item.id ? { ...x, current: checked, endDate: checked ? undefined : x.endDate } : x) }))} />
            </div>
            <div style={{ marginTop: '1rem' }}>
              <Field label="Información adicional"><TextArea value={item.description} onChange={(e) => setP((prev) => ({ ...prev, education: prev.education.map((x) => x.id === item.id ? { ...x, description: e.target.value } : x) }))} placeholder="Ej. Participación en proyecto de servicio social." rows={3} /></Field>
            </div>
          </div>
        ))}
        <div><button type="button" className="btn btn-secondary" onClick={() => setP((prev) => ({ ...prev, education: [...prev.education, createEducation()] }))}>+ Agregar educación</button></div>
      </div>
    );
  }

  if (key === 'projects') {
    return (
      <div style={{ display: 'grid', gap: '1rem' }}>
        {profile.projects.map((item, index) => (
          <div className="ed-item-card" key={item.id} data-record={`projects.${index}`}>
            <div className="ed-item-head">
              <div>
                <p style={{ margin: 0, fontWeight: 600, fontSize: '0.95rem' }}>{item.name || 'Proyecto'}</p>
                <p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>{item.role || 'Sin rol aún'}</p>
              </div>
              <div className="ed-item-actions">
                <button type="button" className="ed-small-btn" onClick={() => setP((prev) => ({ ...prev, projects: moveItem(prev.projects, index, -1) }))} aria-label="Mover arriba"><ChevronUp size={14} /></button>
                <button type="button" className="ed-small-btn" onClick={() => setP((prev) => ({ ...prev, projects: moveItem(prev.projects, index, 1) }))} aria-label="Mover abajo"><ChevronDown size={14} /></button>
                <button type="button" className="ed-small-btn" onClick={() => setP((prev) => ({ ...prev, projects: prev.projects.filter((x) => x.id !== item.id) }))}><Trash2 size={14} aria-hidden="true" /> Eliminar</button>
              </div>
            </div>
            <div className="ed-field-grid two">
              <Field label="Nombre del proyecto"><TextInput value={item.name} onChange={(e) => setP((prev) => ({ ...prev, projects: prev.projects.map((x) => x.id === item.id ? { ...x, name: e.target.value } : x) }))} placeholder="Ej. Inventario para tienda" /></Field>
              <Field label="Tu participación"><TextInput value={item.role} onChange={(e) => setP((prev) => ({ ...prev, projects: prev.projects.map((x) => x.id === item.id ? { ...x, role: e.target.value } : x) }))} placeholder="Ej. Creador / Colaborador" /></Field>
              <Field label="Tecnologías o herramientas" hint="Separadas por coma."><TextInput value={item.technologies.join(', ')} onChange={(e) => setP((prev) => ({ ...prev, projects: prev.projects.map((x) => x.id === item.id ? { ...x, technologies: e.target.value.split(',').map((t) => t.trim()).filter(Boolean) } : x) }))} placeholder="Excel, Canva, React..." /></Field>
              <Field label="Enlace"><TextInput value={item.url} onChange={(e) => setP((prev) => ({ ...prev, projects: prev.projects.map((x) => x.id === item.id ? { ...x, url: e.target.value } : x) }))} placeholder="https://..." /></Field>
              <DateFields label="Fecha de inicio" value={item.startDate} onChange={(d) => setP((prev) => ({ ...prev, projects: prev.projects.map((x) => x.id === item.id ? { ...x, startDate: d } : x) }))} />
              <DateFields label="Fecha de fin" value={item.endDate} onChange={(d) => setP((prev) => ({ ...prev, projects: prev.projects.map((x) => x.id === item.id ? { ...x, endDate: d } : x) }))} />
            </div>
            <div style={{ marginTop: '1rem' }}>
              <Field label="Descripción"><TextArea value={item.description} onChange={(e) => setP((prev) => ({ ...prev, projects: prev.projects.map((x) => x.id === item.id ? { ...x, description: e.target.value } : x) }))} rows={3} placeholder="Qué hiciste y para qué sirvió." /></Field>
            </div>
            <Activities items={item.achievements} onChange={achievements=>setP(prev=>({...prev, projects:prev.projects.map(x=>x.id===item.id?{...x,achievements}:x)}))}/>
          </div>
        ))}
        <div><button type="button" className="btn btn-secondary" onClick={() => setP((prev) => ({ ...prev, projects: [...prev.projects, createProject()] }))}>+ Agregar proyecto</button></div>
      </div>
    );
  }

  if (key === 'skills') {
    return (
      <div>
        <p style={{ marginTop: 0, color: 'var(--text-secondary)', lineHeight: 1.75 }}>Agregá habilidades técnicas o personales. Evitá porcentajes o barras; lo importante es que sean claras.</p>
        <div style={{ display: 'flex', gap: '0.5rem', marginTop: '1rem', flexWrap: 'wrap' }}>
          <TextInput id="skillInput" aria-label="Nueva habilidad" placeholder="Ej. Microsoft Excel" onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            const input = e.currentTarget;
            const name = input.value.trim();
            if (!name) return;
            const exists = profile.skills.some((s) => s.name.toLowerCase() === name.toLowerCase());
            if (exists) { ctx.setNotice('Esa habilidad ya está en la lista.'); return; }
            setP((prev) => ({ ...prev, skills: [...prev.skills, createSkill(name)] }));
            input.value = '';
            ctx.setNotice(null);
          }} />
        </div>
        <p className="input-hint">Escribí una habilidad y presioná Enter.</p>
        <div style={{ display: 'grid', gap: '0.6rem', marginTop: '1rem' }}>
          {profile.skills.map((skill, index) => (
            <div key={skill.id} className="ed-item-card" style={{ padding: '0.75rem 1rem' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 180px), 1fr))', gap: '0.6rem', alignItems: 'end' }}>
                <TextInput value={skill.name} onChange={(e) => setP((prev) => ({ ...prev, skills: prev.skills.map((s) => s.id === skill.id ? { ...s, name: e.target.value } : s) }))} aria-label="Nombre de habilidad" />
                <TextInput value={skill.category} onChange={(e) => setP((prev) => ({ ...prev, skills: prev.skills.map((s) => s.id === skill.id ? { ...s, category: e.target.value } : s) }))} placeholder="Categoría (opcional)" aria-label="Categoría" />
                <div className="ed-item-actions">
                  <button type="button" className="ed-small-btn" onClick={() => setP((prev) => ({ ...prev, skills: moveItem(prev.skills, index, -1) }))} aria-label="Mover arriba"><ChevronUp size={14} /></button>
                  <button type="button" className="ed-small-btn" onClick={() => setP((prev) => ({ ...prev, skills: moveItem(prev.skills, index, 1) }))} aria-label="Mover abajo"><ChevronDown size={14} /></button>
                  <button type="button" className="ed-small-btn" onClick={() => setP((prev) => ({ ...prev, skills: prev.skills.filter((s) => s.id !== skill.id) }))} aria-label="Eliminar habilidad"><X size={14} /></button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (key === 'languages') {
    const labels: Record<string, string> = { basico: 'Básico (A1-A2)', intermedio: 'Intermedio (B1-B2)', avanzado: 'Avanzado (C1)', nativo: 'Nativo (C2)' };
    return (
      <div style={{ display: 'grid', gap: '1rem' }}>
        {profile.languages.map((item, index) => (
          <div className="ed-item-card" key={item.id} data-record={`languages.${index}`}>
            <div className="ed-field-grid two" style={{ alignItems: 'end' }}>
              <Field label="Idioma"><TextInput value={item.name} onChange={(e) => setP((prev) => ({ ...prev, languages: prev.languages.map((x) => x.id === item.id ? { ...x, name: e.target.value } : x) }))} placeholder="Ej. Inglés" /></Field>
              <Field label="Nivel">
                <SelectInput value={item.proficiency} onChange={(e) => {
                  const value = e.target.value;
                  if (value === 'basico' || value === 'intermedio' || value === 'avanzado' || value === 'nativo') {
                    setP((prev) => ({ ...prev, languages: prev.languages.map((x) => x.id === item.id ? { ...x, proficiency: value } : x) }));
                  }
                }}>
                  {Object.entries(labels).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                </SelectInput>
              </Field>
              <div className="ed-item-actions" style={{ gridColumn: '1 / -1' }}>
                <button type="button" className="ed-small-btn" onClick={() => setP((prev) => ({ ...prev, languages: moveItem(prev.languages, index, -1) }))} aria-label="Mover arriba"><ChevronUp size={14} /></button>
                <button type="button" className="ed-small-btn" onClick={() => setP((prev) => ({ ...prev, languages: moveItem(prev.languages, index, 1) }))} aria-label="Mover abajo"><ChevronDown size={14} /></button>
                <button type="button" className="ed-small-btn" onClick={() => setP((prev) => ({ ...prev, languages: prev.languages.filter((x) => x.id !== item.id) }))}><Trash2 size={14} aria-hidden="true" /> Eliminar</button>
              </div>
            </div>
          </div>
        ))}
        <div><button type="button" className="btn btn-secondary" onClick={() => setP((prev) => ({ ...prev, languages: [...prev.languages, createLanguage('', 'intermedio')] }))}>+ Agregar idioma</button></div>
      </div>
    );
  }

  if (key === 'certifications') {
    return (
      <div style={{ display: 'grid', gap: '1rem' }}>
        {profile.certifications.map((item, index) => (
          <div className="ed-item-card" key={item.id} data-record={`certifications.${index}`}>
            <div className="ed-item-head">
              <div><p style={{ margin: 0, fontWeight: 600 }}>{item.name || 'Certificación'}</p><p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>{item.issuer || 'Emisor'}</p></div>
              <div className="ed-item-actions">
                <button type="button" className="ed-small-btn" onClick={() => setP((prev) => ({ ...prev, certifications: moveItem(prev.certifications, index, -1) }))} aria-label="Mover arriba"><ChevronUp size={14} /></button>
                <button type="button" className="ed-small-btn" onClick={() => setP((prev) => ({ ...prev, certifications: moveItem(prev.certifications, index, 1) }))} aria-label="Mover abajo"><ChevronDown size={14} /></button>
                <button type="button" className="ed-small-btn" onClick={() => setP((prev) => ({ ...prev, certifications: prev.certifications.filter((x) => x.id !== item.id) }))}><Trash2 size={14} aria-hidden="true" /> Eliminar</button>
              </div>
            </div>
            <div className="ed-field-grid two">
              <Field label="Nombre"><TextInput value={item.name} onChange={(e) => setP((prev) => ({ ...prev, certifications: prev.certifications.map((x) => x.id === item.id ? { ...x, name: e.target.value } : x) }))} /></Field>
              <Field label="Emisor"><TextInput value={item.issuer} onChange={(e) => setP((prev) => ({ ...prev, certifications: prev.certifications.map((x) => x.id === item.id ? { ...x, issuer: e.target.value } : x) }))} /></Field>
              <DateFields label="Fecha" value={item.date} onChange={(d) => setP((prev) => ({ ...prev, certifications: prev.certifications.map((x) => x.id === item.id ? { ...x, date: d } : x) }))} />
              <Field label="ID de credencial"><TextInput value={item.credentialId} onChange={(e) => setP((prev) => ({ ...prev, certifications: prev.certifications.map((x) => x.id === item.id ? { ...x, credentialId: e.target.value } : x) }))} /></Field>
              <div style={{ gridColumn: '1 / -1' }}><Field label="URL"><TextInput value={item.url} onChange={(e) => setP((prev) => ({ ...prev, certifications: prev.certifications.map((x) => x.id === item.id ? { ...x, url: e.target.value } : x) }))} placeholder="https://..." /></Field></div>
            </div>
          </div>
        ))}
        <div><button type="button" className="btn btn-secondary" onClick={() => setP((prev) => ({ ...prev, certifications: [...prev.certifications, createCertification()] }))}>+ Agregar certificación</button></div>
      </div>
    );
  }

  if (key === 'volunteerExperience') {
    return (
      <div style={{ display: 'grid', gap: '1rem' }}>
        {profile.volunteerExperience.map((item, index) => (
          <div className="ed-item-card" key={item.id} data-record={`volunteerExperience.${index}`}>
            <div className="ed-item-head">
              <div><p style={{ margin: 0, fontWeight: 600 }}>{item.role || 'Voluntariado'}</p><p style={{ margin: '0.2rem 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>{item.organization || 'Organización'}</p></div>
              <div className="ed-item-actions">
                <button type="button" className="ed-small-btn" onClick={() => setP((prev) => ({ ...prev, volunteerExperience: moveItem(prev.volunteerExperience, index, -1) }))} aria-label="Mover arriba"><ChevronUp size={14} /></button>
                <button type="button" className="ed-small-btn" onClick={() => setP((prev) => ({ ...prev, volunteerExperience: moveItem(prev.volunteerExperience, index, 1) }))} aria-label="Mover abajo"><ChevronDown size={14} /></button>
                <button type="button" className="ed-small-btn" onClick={() => setP((prev) => ({ ...prev, volunteerExperience: prev.volunteerExperience.filter((x) => x.id !== item.id) }))}><Trash2 size={14} aria-hidden="true" /> Eliminar</button>
              </div>
            </div>
            <div className="ed-field-grid two">
              <Field label="Rol"><TextInput value={item.role} onChange={(e) => setP((prev) => ({ ...prev, volunteerExperience: prev.volunteerExperience.map((x) => x.id === item.id ? { ...x, role: e.target.value } : x) }))} /></Field>
              <Field label="Organización"><TextInput value={item.organization} onChange={(e) => setP((prev) => ({ ...prev, volunteerExperience: prev.volunteerExperience.map((x) => x.id === item.id ? { ...x, organization: e.target.value } : x) }))} /></Field>
              <Field label="Ubicación"><TextInput value={item.location} onChange={(e) => setP((prev) => ({ ...prev, volunteerExperience: prev.volunteerExperience.map((x) => x.id === item.id ? { ...x, location: e.target.value } : x) }))} /></Field>
              <DateFields label="Fecha de inicio" value={item.startDate} onChange={(d) => setP((prev) => ({ ...prev, volunteerExperience: prev.volunteerExperience.map((x) => x.id === item.id ? { ...x, startDate: d } : x) }))} />
              <DateFields label="Fecha de fin" value={item.endDate} onChange={(d) => setP((prev) => ({ ...prev, volunteerExperience: prev.volunteerExperience.map((x) => x.id === item.id ? { ...x, endDate: d } : x) }))} allowCurrent current={item.current} disabledEnd={item.current} onCurrentChange={(checked) => setP((prev) => ({ ...prev, volunteerExperience: prev.volunteerExperience.map((x) => x.id === item.id ? { ...x, current: checked, endDate: checked ? undefined : x.endDate } : x) }))} />
            </div>
            <div style={{ marginTop: '1rem' }}><Field label="Descripción"><TextArea value={item.description} onChange={(e) => setP((prev) => ({ ...prev, volunteerExperience: prev.volunteerExperience.map((x) => x.id === item.id ? { ...x, description: e.target.value } : x) }))} rows={3} /></Field></div>
            <Activities items={item.achievements} onChange={achievements=>setP(prev=>({...prev, volunteerExperience:prev.volunteerExperience.map(x=>x.id===item.id?{...x,achievements}:x)}))}/>
          </div>
        ))}
        <div><button type="button" className="btn btn-secondary" onClick={() => setP((prev) => ({ ...prev, volunteerExperience: [...prev.volunteerExperience, createVolunteerExperience()] }))}>+ Agregar voluntariado</button></div>
      </div>
    );
  }

  if (key === 'references') {
    return (
      <div style={{ display: 'grid', gap: '1rem' }}>
        <p style={{ marginTop: 0, color: 'var(--text-secondary)', lineHeight: 1.75 }}>Opcional. Solo agregá referencias si te lo pidieron o si la persona ya aceptó ser contactada.</p>
        {profile.references.map((item, index) => (
          <div className="ed-item-card" key={item.id} data-record={`references.${index}`}>
            <div className="ed-item-head">
              <div><p style={{ margin: 0, fontWeight: 600 }}>{item.name || 'Referencia'}</p></div>
              <div className="ed-item-actions">
                <button type="button" className="ed-small-btn" onClick={() => setP((prev) => ({ ...prev, references: moveItem(prev.references, index, -1) }))} aria-label="Mover arriba"><ChevronUp size={14} /></button>
                <button type="button" className="ed-small-btn" onClick={() => setP((prev) => ({ ...prev, references: moveItem(prev.references, index, 1) }))} aria-label="Mover abajo"><ChevronDown size={14} /></button>
                <button type="button" className="ed-small-btn" onClick={() => setP((prev) => ({ ...prev, references: prev.references.filter((x) => x.id !== item.id) }))}><Trash2 size={14} aria-hidden="true" /> Eliminar</button>
              </div>
            </div>
            <div className="ed-field-grid two">
              <Field label="Nombre"><TextInput value={item.name} onChange={(e) => setP((prev) => ({ ...prev, references: prev.references.map((x) => x.id === item.id ? { ...x, name: e.target.value } : x) }))} /></Field>
              <Field label="Relación"><TextInput value={item.relationship} onChange={(e) => setP((prev) => ({ ...prev, references: prev.references.map((x) => x.id === item.id ? { ...x, relationship: e.target.value } : x) }))} placeholder="Ej. Supervisora" /></Field>
              <Field label="Contacto"><TextInput value={item.contact} onChange={(e) => setP((prev) => ({ ...prev, references: prev.references.map((x) => x.id === item.id ? { ...x, contact: e.target.value } : x) }))} placeholder="Correo o teléfono" /></Field>
            </div>
          </div>
        ))}
        <div><button type="button" className="btn btn-secondary" onClick={() => setP((prev) => ({ ...prev, references: [...prev.references, createReference()] }))}>+ Agregar referencia</button></div>
      </div>
    );
  }

  if (key === 'additionalInformation') {
    return (
      <div style={{ display: 'grid', gap: '1rem' }}>
        {profile.additionalInformation.map((section, index) => (
          <div className="ed-item-card" key={section.id}>
            <div className="ed-item-head">
              <div style={{ flex: 1 }}>
                <Field label="Título de sección"><TextInput value={section.title} onChange={(e) => setP((prev) => ({ ...prev, additionalInformation: prev.additionalInformation.map((s) => s.id === section.id ? { ...s, title: e.target.value } : s) }))} placeholder="Ej. Logros, cursos, intereses" /></Field>
              </div>
              <div className="ed-item-actions">
                <button type="button" className="ed-small-btn" onClick={() => setP((prev) => ({ ...prev, additionalInformation: moveItem(prev.additionalInformation, index, -1) }))} aria-label="Mover arriba"><ChevronUp size={14} /></button>
                <button type="button" className="ed-small-btn" onClick={() => setP((prev) => ({ ...prev, additionalInformation: moveItem(prev.additionalInformation, index, 1) }))} aria-label="Mover abajo"><ChevronDown size={14} /></button>
                <button type="button" className="ed-small-btn" onClick={() => setP((prev) => ({ ...prev, additionalInformation: prev.additionalInformation.filter((s) => s.id !== section.id) }))}><Trash2 size={14} aria-hidden="true" /> Eliminar</button>
              </div>
            </div>
            <div style={{ display: 'grid', gap: '0.6rem', marginTop: '0.75rem' }}>
              {section.items.map((item, i) => (
                <div key={i} style={{ display: 'flex', gap: '0.5rem' }}>
                  <TextInput value={item} onChange={(e) => setP((prev) => ({ ...prev, additionalInformation: prev.additionalInformation.map((s) => s.id === section.id ? { ...s, items: s.items.map((it, ii) => ii === i ? e.target.value : it) } : s) }))} placeholder="Elemento" aria-label={`Elemento ${i + 1}`} />
                  <button type="button" className="ed-small-btn" onClick={() => setP((prev) => ({ ...prev, additionalInformation: prev.additionalInformation.map((s) => s.id === section.id ? { ...s, items: s.items.filter((_, ii) => ii !== i) } : s) }))} aria-label="Eliminar elemento"><X size={14} /></button>
                </div>
              ))}
              <div><button type="button" className="ed-small-btn" onClick={() => setP((prev) => ({ ...prev, additionalInformation: prev.additionalInformation.map((s) => s.id === section.id ? { ...s, items: [...s.items, ''] } : s) }))}>+ Agregar elemento</button></div>
            </div>
          </div>
        ))}
        <div><button type="button" className="btn btn-secondary" onClick={() => setP((prev) => ({ ...prev, additionalInformation: [...prev.additionalInformation, { id: createId(), title: '', items: [] }] }))}>+ Agregar sección</button></div>
      </div>
    );
  }

  if (key === 'customization') {
    return (
      <div style={{ display: 'grid', gap: '1.25rem' }}>
        <div className="ed-item-card">
          <p style={{ margin: 0, fontWeight: 600 }}>Plantilla</p>
          <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.75rem', flexWrap: 'wrap' }}>
            {([['harvard-classic', 'Harvard Classic'], ['minimal', 'Minimal']] as const).map(([id, label]) => (
              <button key={id} type="button" className={version.templateId === id ? 'btn btn-primary' : 'btn btn-secondary'} onClick={() => setV((v) => ({ ...v, templateId: id }))}>{label}</button>
            ))}
          </div>
        </div>
        <div className="ed-item-card">
          <p style={{ margin: 0, fontWeight: 600 }}>Formato</p>
          <div style={{ display: 'flex', gap: '0.75rem', marginTop: '0.75rem', flexWrap: 'wrap' }}>
            {([['letter', 'Carta'], ['a4', 'A4']] as const).map(([id, label]) => (
              <button key={id} type="button" className={version.pageSize === id ? 'btn btn-primary' : 'btn btn-secondary'} onClick={() => setV((v) => ({ ...v, pageSize: id }))}>{label}</button>
            ))}
          </div>
        </div>
        <div className="ed-item-card">
          <p style={{ margin: 0, fontWeight: 600 }}>Fotografía</p>
          <p style={{ margin: '0.35rem 0 0', color: 'var(--text-secondary)', fontSize: '0.88rem', lineHeight: 1.7 }}>Desactivada por defecto. La foto no se mostrará en la vista previa si esta opción está apagada.</p>
          <label style={{ display: 'inline-flex', gap: '0.6rem', alignItems: 'center', marginTop: '0.9rem', fontSize: '0.92rem' }}>
            <input type="checkbox" checked={version.appearance.showPhoto} onChange={(e) => setV((v) => ({ ...v, appearance: { ...v.appearance, showPhoto: e.target.checked } }))} />
            <span>Mostrar fotografía en el CV</span>
          </label>
        </div>
        <div className="ed-item-card">
          <p style={{ margin: 0, fontWeight: 600 }}>Secciones visibles</p>
          <p style={{ margin: '0.35rem 0 0', color: 'var(--text-secondary)', fontSize: '0.88rem', lineHeight: 1.7 }}>Ocultá secciones que no querés mostrar. La información no se borra.</p>
          <div style={{ display: 'grid', gap: '0.65rem', marginTop: '0.9rem' }}>
            {defaultSectionOrder.map((section) => {
              const meta = sectionMeta.find((s) => s.key === section);
              const hidden = version.hiddenSections.includes(section);
              return (
                <label key={section} style={{ display: 'flex', alignItems: 'center', gap: '0.7rem', fontSize: '0.9rem' }}>
                  <input type="checkbox" checked={!hidden} onChange={(e) => {
                    const visible = e.target.checked;
                    setV((v) => {
                      const next = new Set(v.hiddenSections);
                      if (visible) next.delete(section); else next.add(section);
                      return { ...v, hiddenSections: Array.from(next) };
                    });
                  }} />
                  <span>{meta?.label ?? section}</span>
                </label>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // settings
  return (
    <div style={{ display: 'grid', gap: '1rem' }}>
      <div className="ed-item-card">
        <p style={{ margin: 0, fontWeight: 600 }}>Guardado local</p>
        <p style={{ margin: '0.35rem 0 0', color: 'var(--text-secondary)', fontSize: '0.88rem', lineHeight: 1.7 }}>Tus datos se guardan en este navegador. No se envían a servidores.</p>
        <label style={{ display: 'inline-flex', gap: '0.6rem', alignItems: 'center', marginTop: '0.9rem', fontSize: '0.92rem' }}>
          <input type="checkbox" checked={ctx.persistenceEnabled} onChange={(e) => void ctx.setPersistenceEnabled(e.target.checked)} />
          <span>Guardar datos localmente en este dispositivo</span>
        </label>
      </div>

      <div className="ed-item-card">
        <p style={{ margin: 0, fontWeight: 600 }}>Respaldo</p>
        <p style={{ margin: '0.35rem 0 0', color: 'var(--text-secondary)', fontSize: '0.88rem', lineHeight: 1.7 }}>
          {!ctx.persistenceEnabled || ctx.saveStatus === 'error'
            ? 'Tus cambios siguen en esta pestaña. Descargá la copia de emergencia antes de cerrarla. Incluye la versión actual, sin foto ni otras versiones.'
            : 'Exportá un archivo JSON completo con todas tus versiones y fotografía para mover tu información a otro dispositivo o conservar una copia.'}
        </p>
        <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1rem', flexWrap: 'wrap' }}>
          <button type="button" className="btn btn-secondary" onClick={() => void ctx.handleExport()}><Download size={15} aria-hidden="true" /> Exportar respaldo JSON</button>
          <button type="button" className="btn btn-secondary" onClick={() => ctx.importRef.current?.click()}><Upload size={15} aria-hidden="true" /> Importar respaldo</button>
          <input aria-label="Importar respaldo JSON" ref={ctx.importRef} type="file" accept="application/json,.json" style={{ display: 'none' }} onChange={(e) => void ctx.handleImport(e.target.files?.[0] ?? null)} />
        </div>
      </div>

      <div className="ed-item-card">
        <p style={{ margin: 0, fontWeight: 600 }}>Privacidad</p>
        <p style={{ margin: '0.35rem 0 0', color: 'var(--text-secondary)', fontSize: '0.88rem', lineHeight: 1.7 }}>Flexi CV no usa cuentas ni nube. Podés borrar tus datos locales cuando quieras.</p>
        <a href="/privacidad" style={{ display: 'inline-block', marginTop: '0.75rem', fontSize: '0.88rem', color: '#6B5614', textDecoration: 'underline' }}>Ver política de privacidad</a>
      </div>

      <div className="ed-item-card" style={{ borderColor: '#F1D2D2', background: '#FFFCFC' }}>
        <p style={{ margin: 0, fontWeight: 600, color: '#8F1D1D' }}>Borrar datos locales</p>
        <p style={{ margin: '0.35rem 0 0', color: '#7A4A4A', fontSize: '0.88rem', lineHeight: 1.7 }}>Esto elimina perfiles, versiones y configuración guardados en este navegador. Exportá un respaldo antes si querés conservarlos.</p>
        {!ctx.confirmDeleteProfile ? (
          <button type="button" className="btn btn-danger" style={{ marginTop: '1rem' }} onClick={() => ctx.setConfirmDeleteProfile(true)}>Borrar todos los datos locales</button>
        ) : (
          <div style={{ marginTop: '1rem', display: 'flex', gap: '0.75rem', flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: '0.88rem', color: '#8F1D1D' }}>¿Confirmás el borrado total?</span>
            <button type="button" className="btn btn-danger" onClick={() => void ctx.handleDeleteProfile()}>Sí, borrar todo</button>
            <button type="button" className="btn btn-secondary" onClick={() => ctx.setConfirmDeleteProfile(false)}>Cancelar</button>
          </div>
        )}
      </div>
    </div>
  );
}
