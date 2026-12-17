import { useEffect, useState } from 'react';
import { useResumeStore } from '@/stores/resume-store';
import { bancoLocal } from '@/infrastructure/catalog/catalogo';
import { getFullName } from '@/domain/models/resume-factory';

export default function FoundationDemo() {
  const {
    profile,
    version,
    hydrated,
    saveStatus,
    saveError,
    persistenceEnabled,
    hydrate,
    createNewResume,
    setProfile,
    setPersistenceEnabled,
    deleteAllLocalData,
  } = useResumeStore();

  const [nameInput, setNameInput] = useState('');

  useEffect(() => {
    void hydrate();
  }, [hydrate]);

  useEffect(() => {
    if (profile) {
      setNameInput(profile.personalInfo.firstName);
    } else {
      setNameInput('');
    }
  }, [profile?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const statusLabel: Record<string, string> = {
    idle: 'Listo',
    saving: 'Guardando…',
    saved: 'Guardado localmente',
    error: 'Error al guardar',
    disabled: 'Persistencia desactivada',
  };

  return (
    <div className="mx-auto grid w-full max-w-5xl gap-6 px-4 py-10 md:grid-cols-2">
      <section className="card-surface p-6">
        <p className="mb-2 text-sm font-medium tracking-wide text-[var(--accent)]">
          Fundación del proyecto
        </p>
        <h1 className="text-3xl font-semibold tracking-tight text-[var(--text)]">Flexi CV</h1>
        <p className="mt-3 text-sm leading-6 text-[var(--text-secondary)]">
          Base técnica inicial (fases 0–2). Esta pantalla verifica Astro + React + Tailwind, el
          modelo de datos, Zustand y la persistencia local con IndexedDB.
        </p>

        <div className="mt-6 grid gap-3 text-sm">
          <div className="flex items-center justify-between rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2">
            <span className="text-[var(--text-secondary)]">Estado de hidratación</span>
            <span className="font-medium">{hydrated ? 'Cargado' : 'Cargando…'}</span>
          </div>
          <div className="flex items-center justify-between rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2">
            <span className="text-[var(--text-secondary)]">Guardado</span>
            <span className="font-medium">{statusLabel[saveStatus] ?? saveStatus}</span>
          </div>
          <div className="flex items-center justify-between rounded-md border border-[var(--border)] bg-[var(--bg)] px-3 py-2">
            <span className="text-[var(--text-secondary)]">Persistencia local</span>
            <button
              type="button"
              className="rounded-md border border-[var(--border)] bg-white px-3 py-1.5 text-xs font-medium hover:bg-[var(--bg)]"
              onClick={() => void setPersistenceEnabled(!persistenceEnabled)}
            >
              {persistenceEnabled ? 'Activada' : 'Desactivada'}
            </button>
          </div>
        </div>

        {saveError && (
          <p className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
            {saveError}
          </p>
        )}

        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            className="rounded-md bg-[var(--primary)] px-4 py-2 text-sm font-medium text-white hover:opacity-90"
            onClick={() => void createNewResume()}
          >
            {profile ? 'Crear otro borrador' : 'Crear borrador local'}
          </button>
          <button
            type="button"
            className="rounded-md border border-[var(--border)] bg-white px-4 py-2 text-sm font-medium text-[var(--text)] hover:bg-[var(--bg)]"
            onClick={() => void deleteAllLocalData()}
          >
            Borrar datos locales
          </button>
        </div>
      </section>

      <section className="card-surface p-6">
        <h2 className="text-lg font-semibold text-[var(--text)]">Prueba de persistencia</h2>
        <p className="mt-2 text-sm text-[var(--text-secondary)]">
          Escribí tu nombre. Se guarda automáticamente en IndexedDB y se recupera al recargar.
        </p>

        {profile ? (
          <div className="mt-5 space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-sm font-medium text-[var(--text)]">Nombre</span>
              <input
                value={nameInput}
                onChange={(e) => {
                  const value = e.target.value;
                  setNameInput(value);
                  setProfile((prev) => ({
                    ...prev,
                    personalInfo: { ...prev.personalInfo, firstName: value },
                  }));
                }}
                className="w-full rounded-md border border-[var(--border)] bg-white px-3 py-2 text-sm outline-none focus:border-[var(--accent)]"
                placeholder="Tu nombre"
                autoComplete="given-name"
              />
            </label>

            <div className="rounded-md border border-[var(--border)] bg-[var(--bg)] p-4 text-sm">
              <p>
                <span className="text-[var(--text-secondary)]">Perfil:</span>{' '}
                <span className="font-medium">
                  {getFullName(profile.personalInfo) || 'Sin nombre'}
                </span>
              </p>
              <p className="mt-1">
                <span className="text-[var(--text-secondary)]">ID:</span>{' '}
                <span className="font-mono text-xs">{profile.id}</span>
              </p>
              <p className="mt-1">
                <span className="text-[var(--text-secondary)]">Versión:</span>{' '}
                {version?.name ?? '—'} ({version?.templateId ?? 'sin plantilla'})
              </p>
              <p className="mt-1">
                <span className="text-[var(--text-secondary)]">Actualizado:</span>{' '}
                {new Date(profile.updatedAt).toLocaleString('es-SV')}
              </p>
            </div>
          </div>
        ) : (
          <div className="mt-6 rounded-md border border-dashed border-[var(--border)] bg-[var(--bg)] p-6 text-sm text-[var(--text-secondary)]">
            No hay un borrador cargado. Creá uno para probar la persistencia local.
          </div>
        )}
      </section>

      <section className="card-surface p-6 md:col-span-2">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-[var(--text)]">
              Banco de actividades integrado
            </h2>
            <p className="mt-1 text-sm text-[var(--text-secondary)]">
              Módulo FlexiCV-Banco-v2 cargado localmente como fuente de redacción.
            </p>
          </div>
          <span className="rounded-full bg-[var(--accent-soft)] px-3 py-1 text-xs font-medium text-[var(--text)]">
            v{bancoLocal.version} · rev {bancoLocal.revision}
          </span>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {bancoLocal.perfiles.map((p) => (
            <div key={p.id} className="rounded-md border border-[var(--border)] bg-white p-3">
              <p className="text-sm font-medium text-[var(--text)]">{p.nombre}</p>
              <p className="mt-1 text-xs text-[var(--text-secondary)]">{p.puestoSugerido}</p>
              <p className="mt-2 text-xs text-[var(--text-secondary)]">
                {p.preguntas[0].opciones.length} actividades · {p.seccionSugerida}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
