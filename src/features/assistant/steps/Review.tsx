import { useState } from 'react';
import { Check } from 'lucide-react';
import type { Suggestion } from '@/domain/schemas/assistant-draft.schema';
import type { StepProps } from './Activities';
import { approved, keyOf, labelFor, revise } from '../services/assistant-service';

function SuggestionCard({ b, d, p, change }: StepProps & { b: Suggestion }) {
  const [editing, setEditing] = useState(false);
  const a = d.actividades.find((x) => keyOf(x) === b.key);
  const status = b.descartada
    ? 'Descartada'
    : b.confirmada
      ? 'Confirmada'
      : b.original !== b.texto
        ? 'Editada'
        : 'Pendiente';
  function update(next: Suggestion) {
    change({
      ...d,
      borradores: d.borradores.map((item) => (item === b ? next : item)),
      skills: [],
    });
  }
  return (
    <section className="as-card" data-status={status}>
      <div className="as-row">
        <h3>{a && labelFor(p, a)}</h3>
        <span className="as-status">{status}</span>
      </div>
      {a?.detalle && <small>Cómo lo hiciste · {a.detalle}</small>}
      {a?.resultado && <small>Resultado · {a.resultado}</small>}
      {editing ? (
        <label>
          Propuesta profesional
          <textarea
            autoFocus
            rows={4}
            value={b.texto}
            className="field-input"
            onChange={(e) => update(revise(b, 'edit', e.target.value))}
          />
        </label>
      ) : (
        <p className="as-quote">{b.texto || 'Escribí una propuesta para confirmarla.'}</p>
      )}
      <div className="as-actions">
        {!b.descartada && (
          <>
            {!b.confirmada && (
              <button
                className="btn btn-secondary"
                disabled={!/[\p{L}\p{N}]/u.test(b.texto)}
                onClick={() => {
                  update(revise(b, 'confirm'));
                  setEditing(false);
                }}
              >
                <Check size={15} aria-hidden="true" />
                Confirmar
              </button>
            )}
            <button className="as-link" onClick={() => setEditing(!editing)}>
              {editing ? 'Listo' : 'Editar'}
            </button>
            <button
              className="as-link"
              onClick={() => {
                update(revise(b, 'discard'));
                setEditing(false);
              }}
            >
              Descartar
            </button>
          </>
        )}
        {(b.descartada || b.texto !== b.original || b.confirmada) && (
          <button
            className="as-link"
            onClick={() => {
              update(revise(b, 'restore'));
              setEditing(false);
            }}
          >
            Restaurar propuesta original
          </button>
        )}
      </div>
    </section>
  );
}
export function Review(props: StepProps) {
  const { d } = props;
  const count = approved(d).length;
  return (
    <>
      <p>Revisá cada propuesta y asegurate de que describa lo que realmente hiciste.</p>
      <p role="status">
        <strong>
          {count} de {d.borradores.length} propuestas confirmadas.
        </strong>{' '}
        {count < d.borradores.length && 'Las demás quedarán fuera del currículum.'}
      </p>
      <div className="as-stack">
        {d.borradores.map((b) => (
          <SuggestionCard key={b.key} {...props} b={b} />
        ))}
      </div>
    </>
  );
}
