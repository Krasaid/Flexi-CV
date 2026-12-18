import type { ResumeProfile } from '@/domain/schemas/resume.schema';
import { formatPartialDate } from '@/domain/schemas/resume.schema';
import { targetSchema, type AssistantDraft } from '@/domain/schemas/assistant-draft.schema';
import { entries, summarize } from '../services/assistant-mapping';
import { targets } from '../services/assistant-service';
import type { StepProps } from './Activities';

type Props = StepProps & { profile: ResumeProfile };
export function Destination({ profile, d, p, change }: Props) {
  const options = entries(profile, d.targetSection);
  const project = d.targetSection === 'projects';
  const work = d.targetSection === 'workExperience';
  const entry = d.entry;
  const patch = (data: Partial<AssistantDraft['entry']>) =>
    change({ ...d, entry: { ...entry, ...data } });
  function dates(start: boolean) {
    const title = start ? 'Fecha inicial' : 'Fecha final';
    const month = start ? 'startMonth' : 'endMonth';
    const year = start ? 'startYear' : 'endYear';
    return (
      <fieldset>
        <legend>{title} (opcional)</legend>
        <div className="as-dates">
          <input
            type="text"
            inputMode="numeric"
            placeholder="Año"
            aria-label={title + ' año'}
            maxLength={4}
            className="field-input"
            value={entry[year]}
            onChange={(e) => patch({ [year]: e.target.value })}
          />
          <select
            className="field-input"
            value={entry[month]}
            aria-label={title + ' mes'}
            onChange={(e) => patch({ [month]: e.target.value })}
          >
            <option value="">Mes</option>
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i + 1} value={i + 1}>
                {new Date(2020, i, 1).toLocaleString('es-SV', { month: 'long' })}
              </option>
            ))}
          </select>
        </div>
      </fieldset>
    );
  }
  return (
    <>
      <p>
        Elegí la sección que mejor describe tu participación. Un apoyo informal no requiere un
        contrato.
      </p>
      <div className="as-stack">
        <label>
          Sección de destino
          <select
            className="field-input"
            value={d.targetSection}
            onChange={(e) =>
              change({
                ...d,
                targetSection: targetSchema.parse(e.target.value),
                targetEntryId: undefined,
              })
            }
          >
            {targetSchema.options.map((key) => (
              <option value={key} key={key}>
                {targets[key]}
              </option>
            ))}
          </select>
        </label>
        <label>
          Registro
          <select
            className="field-input"
            value={d.targetEntryId ?? ''}
            onChange={(e) => change({ ...d, targetEntryId: e.target.value || undefined })}
          >
            <option value="">Crear un registro nuevo</option>
            {options.map((e, i) => (
              <option key={e.id} value={e.id}>
                Agregar a {e.name || e.role || 'registro ' + (i + 1)}
                {e.name && e.role ? ' · ' + e.role : ''}
              </option>
            ))}
          </select>
        </label>
        {d.targetEntryId ? (
          <p>Se conservarán tus descripciones y actividades anteriores.</p>
        ) : (
          <>
            <label>
              {project
                ? 'Nombre del proyecto'
                : work
                  ? 'Nombre del negocio'
                  : 'Nombre de la institución'}
              <input
                className="field-input"
                value={entry.name}
                onChange={(e) => patch({ name: e.target.value })}
              />
            </label>
            <div>
              <label>
                Cargo o participación
                <input
                  className="field-input"
                  value={entry.role}
                  onChange={(e) => patch({ role: e.target.value })}
                />
              </label>
              {p && (
                <button className="as-link" onClick={() => patch({ role: p.puestoSugerido })}>
                  Usar sugerencia · {p.puestoSugerido}
                </button>
              )}
            </div>
            {!project && (
              <label>
                Ubicación (opcional)
                <input
                  className="field-input"
                  value={entry.location}
                  onChange={(e) => patch({ location: e.target.value })}
                />
              </label>
            )}
            <div className="as-grid">
              {dates(true)}
              {(project || !entry.current) && dates(false)}
            </div>
            {!project && (
              <label className="as-option">
                <input
                  type="checkbox"
                  checked={entry.current}
                  onChange={(e) => patch({ current: e.target.checked })}
                />
                Actualmente realizo esta actividad
              </label>
            )}
          </>
        )}
      </div>
    </>
  );
}
export function Skills({ d, change, options }: StepProps & { options: string[] }) {
  return (
    <>
      <p>
        Es opcional. Marcá solo las que reconocés como propias o continuá sin seleccionar ninguna.
      </p>
      <div className="as-stack">
        {options.map((s) => (
          <label className="as-option" key={s}>
            <input
              type="checkbox"
              checked={d.skills.includes(s)}
              onChange={(e) =>
                change({
                  ...d,
                  skills: e.target.checked ? [...d.skills, s] : d.skills.filter((v) => v !== s),
                })
              }
            />
            {s}
          </label>
        ))}
      </div>
    </>
  );
}
export function Summary({ profile, d, p, change }: Props) {
  const result = summarize(profile, d, p);
  const dates = [
    formatPartialDate(result.startDate),
    result.current ? 'Actual' : formatPartialDate(result.endDate),
  ]
    .filter(Boolean)
    .join(' – ');
  return (
    <div className="as-stack">
      <div className="as-card">
        <small>
          {targets[d.targetSection]} · {result.selected ? 'Registro existente' : 'Registro nuevo'}
        </small>
        <h3>{[result.name, result.role].filter(Boolean).join(' · ') || 'Registro sin título'}</h3>
        {!result.selected && (
          <p>
            {[d.targetSection !== 'projects' && d.entry.location, dates]
              .filter(Boolean)
              .join(' · ')}
          </p>
        )}
      </div>
      <h3>Actividades nuevas ({result.additions.length})</h3>
      <ul>
        {result.additions.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>
      {result.duplicates.length > 0 && (
        <div className="as-quote">
          <strong>Estas coincidencias no se agregarán de nuevo.</strong>
          <ul>
            {result.duplicates.map((s, i) => (
              <li key={s + i}>{s}</li>
            ))}
          </ul>
        </div>
      )}
      {result.skills.length > 0 && <p>Habilidades elegidas · {result.skills.join(', ')}</p>}
      <button className="as-link" onClick={() => change({ ...d, step: 'review' })}>
        Volver a revisar
      </button>
    </div>
  );
}
