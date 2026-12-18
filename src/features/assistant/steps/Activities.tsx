import { useMemo } from 'react';
import {
  Store,
  ShoppingBag,
  Utensils,
  GraduationCap,
  HeartHandshake,
  Monitor,
  Files,
  CodeXml,
  PenLine,
  Check,
  Plus,
  X,
  type LucideIcon,
} from 'lucide-react';
import type { Activity, AssistantDraft } from '@/domain/schemas/assistant-draft.schema';
import type { Banco } from '@/infrastructure/catalog/banco';
import { createId } from '@/utils/id';
import {
  changeActivities,
  chooseProfile,
  keyOf,
  labelFor,
  optionFor,
  previewActivity,
  type CatalogProfile,
} from '../services/assistant-service';

const icons: Record<string, LucideIcon> = {
  tienda: Store,
  ventas: ShoppingBag,
  comida: Utensils,
  estudios: GraduationCap,
  social: HeartHandshake,
  soporte: Monitor,
  practicas: Files,
  desarrollo: CodeXml,
};
export interface StepProps {
  bank: Banco;
  d: AssistantDraft;
  p?: CatalogProfile;
  change: (next: AssistantDraft) => void;
}
export function ProfileSelection({ bank, d, change }: StepProps) {
  function select(profile?: CatalogProfile) {
    if (
      d.perfilId !== (profile?.id ?? 'manual') &&
      d.actividades.length &&
      !window.confirm(
        'Cambiar de experiencia quitará las actividades, las propuestas y los datos del registro de este borrador. ¿Querés cambiar?',
      )
    )
      return;
    change(chooseProfile(d, profile));
  }
  return (
    <>
      <p>
        También cuentan las actividades que realizaste en tus estudios, en casa, en un negocio
        familiar o ayudando a otras personas.
      </p>
      {d.perfilId && d.perfilId !== 'manual' && !bank.perfiles.some((p) => p.id === d.perfilId) && (
        <p role="alert">
          Esta experiencia requiere una actualización del catálogo. Podés cerrar y retomar el
          borrador con conexión.
        </p>
      )}
      <div className="as-grid">
        {[...bank.perfiles, undefined].map((profile) => {
          const id = profile?.id ?? 'manual';
          const Icon = icons[id] ?? PenLine;
          const selected = d.perfilId === id;
          return (
            <button
              key={id}
              className="as-option"
              aria-pressed={selected}
              onClick={() => select(profile)}
            >
              <Icon aria-hidden="true" size={20} />
              <span>
                <strong>{profile?.nombre ?? 'Otra experiencia'}</strong>
                <small>
                  {profile?.preguntas[0].texto ?? 'Describí con tus palabras lo que hiciste.'}
                </small>
              </span>
              {selected && <Check size={17} aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </>
  );
}
export function ActivitySelection({ d, p, change }: StepProps) {
  const question = p?.preguntas[0];
  const update = (list: Activity[]) => change(changeActivities(d, list));
  const remove = (a: Activity) => update(d.actividades.filter((x) => x !== a));
  const count = d.actividades.length;
  return (
    <>
      <p aria-live="polite">
        {count} {count === 1 ? 'actividad seleccionada' : 'actividades seleccionadas'}. Marcá solo
        lo que hiciste.
      </p>
      <div className="as-stack">
        {question?.opciones.map((o) => {
          const a = d.actividades.find((x) => keyOf(x) === o.id);
          return (
            <label className="as-option" key={o.id}>
              <input
                type="checkbox"
                checked={!!a}
                onChange={() =>
                  a ? remove(a) : update([...d.actividades, { tipo: 'opcion', accionId: o.id }])
                }
              />
              {o.texto}
            </label>
          );
        })}
        {d.actividades.map((a) =>
          a.tipo === 'otra' ? (
            <div key={a.id} className="as-card">
              <label>
                Otra actividad
                <textarea
                  rows={2}
                  className="field-input"
                  value={a.inicio}
                  placeholder="Escribí qué hiciste"
                  onChange={(e) =>
                    update(
                      d.actividades.map((x) => (x === a ? { ...a, inicio: e.target.value } : x)),
                    )
                  }
                />
              </label>
              <small>
                {question?.ayudaOtra ??
                  'Usá un verbo en primera persona, por ejemplo «Organicé los pedidos».'}
              </small>
              <button className="as-link" onClick={() => remove(a)}>
                Eliminar actividad
              </button>
            </div>
          ) : null,
        )}
        {(!question || question.permitirOtra) && (
          <button
            className="as-link"
            onClick={() => update([...d.actividades, { tipo: 'otra', id: createId(), inicio: '' }])}
          >
            <Plus size={17} aria-hidden="true" />
            Agregar otra actividad
          </button>
        )}
      </div>
    </>
  );
}

function DetailCard({ bank, d, p, change, a, index }: StepProps & { a: Activity; index: number }) {
  const option = optionFor(p, a);
  const phrase = useMemo(() => previewActivity(bank, d.perfilId, a), [bank, d.perfilId, a]);
  const patch = (part: Partial<Pick<Activity, 'detalle' | 'resultado'>>) =>
    change(
      changeActivities(
        d,
        d.actividades.map((x) => (x === a ? { ...a, ...part } : x)),
      ),
    );
  return (
    <section className="as-card">
      <div className="as-row">
        <h3>
          {index + 1}. {option?.inicio ?? labelFor(p, a)}
        </h3>
        <button
          className="as-icon"
          aria-label={'Quitar actividad ' + (index + 1)}
          onClick={() => {
            const next = changeActivities(
              d,
              d.actividades.filter((x) => x !== a),
            );
            change(next.actividades.length ? next : { ...next, step: 'activities' });
          }}
        >
          <X size={17} />
        </button>
      </div>
      <label>
        ¿Cómo lo hacías?
        <textarea
          rows={2}
          className="field-input"
          placeholder={option?.placeholderDetalle ?? 'Ej.: cada sábado'}
          value={a.detalle ?? ''}
          onChange={(e) => patch({ detalle: e.target.value })}
        />
      </label>
      <label>
        ¿Qué resultado pudiste comprobar?
        <textarea
          rows={2}
          className="field-input"
          placeholder={option?.placeholderResultado ?? 'Dejalo vacío si no lo sabés.'}
          value={a.resultado ?? ''}
          onChange={(e) => patch({ resultado: e.target.value })}
        />
      </label>
      <div className="as-quote">
        <small>Vista preliminar</small>
        {phrase}
      </div>
      {p && (
        <details>
          <summary>Ver ejemplo orientativo</summary>
          <p>{p.ejemplo.texto}</p>
          <small>Es ficticio. No se copiará a tu currículum.</small>
        </details>
      )}
    </section>
  );
}
export function ActivityDetails(props: StepProps) {
  return (
    <>
      <p>Ambas preguntas son opcionales. Podés dejarlas en blanco y continuar.</p>
      <div className="as-stack">
        {props.d.actividades.map((a, index) => (
          <DetailCard {...props} key={keyOf(a)} a={a} index={index} />
        ))}
      </div>
    </>
  );
}
