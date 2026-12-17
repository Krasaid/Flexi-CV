import local from '@/data/banco-cv-es-SV.v2.json';
import { BancoSchema, type Banco } from './banco';

export const bancoLocal = BancoSchema.parse(local);

// La interfaz puede arrancar con bancoLocal sin esperar a la red.
// La URL de R2 procede de la configuración de la app, nunca de los datos de una persona.
export async function cargarBanco(
  url?: string,
  esperaMs = 2500,
): Promise<{
  banco: Banco;
  origen: 'local' | 'remoto';
  aviso?: string;
}> {
  if (!url) return { banco: bancoLocal, origen: 'local' };
  const control = new AbortController();
  const tiempo = setTimeout(() => control.abort(), esperaMs);
  try {
    const r = await fetch(url, {
      signal: control.signal,
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
    });
    if (!r.ok) throw new Error('Catálogo inaccesible');
    const remoto = BancoSchema.parse(await r.json());
    if (
      remoto.revision < bancoLocal.revision ||
      !bancoLocal.perfiles.every((p) => {
        const nuevo = remoto.perfiles.find((item) => item.id === p.id);
        return (
          nuevo &&
          p.preguntas[0].opciones.every((o) =>
            nuevo.preguntas[0].opciones.some((n) => n.id === o.id),
          )
        );
      })
    ) {
      throw new Error('Revisión antigua o incompleta');
    }
    return { banco: remoto, origen: 'remoto' };
  } catch {
    return {
      banco: bancoLocal,
      origen: 'local',
      aviso: 'Se usó la copia incluida en la aplicación.',
    };
  } finally {
    clearTimeout(tiempo);
  }
}

export function obtenerUrlBancoPublico(): string | undefined {
  const base = import.meta.env.PUBLIC_R2_BASE_URL?.trim();
  if (!base) return undefined;
  const normalizada = base.replace(/\/+$/u, '');
  return `${normalizada}/v2/r1/questions/es-SV.json`;
}
