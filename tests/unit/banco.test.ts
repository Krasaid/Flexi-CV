import { describe, expect, it, vi } from 'vitest';
import {
  BancoSchema,
  crearBorradores,
  editar,
  confirmar,
  paraCV,
} from '@/infrastructure/catalog/banco';
import { bancoLocal as b, cargarBanco } from '@/infrastructure/catalog/catalogo';

const op = (accionId: string, detalle?: string, resultado?: string) => ({
  tipo: 'opcion' as const,
  accionId,
  detalle,
  resultado,
});

const crear = (...actividades: unknown[]) =>
  crearBorradores(b, { perfilId: 'tienda', actividades });

// Se usa any para mutar copias a formas inválidas y comprobar el rechazo del esquema.
type MutableBanco = any; // eslint-disable-line @typescript-eslint/no-explicit-any

const cambiar = (f: (copia: MutableBanco) => void) => {
  const copia = structuredClone(b);
  f(copia);
  return copia;
};

const validarError = (f: (copia: MutableBanco) => void) => {
  expect(BancoSchema.safeParse(cambiar(f)).success).toBe(false);
};

const opciones = (x: MutableBanco) => x.perfiles[0].preguntas[0].opciones;

describe('Banco v2 integrado', () => {
  it('8 perfiles y 24 actividades distintas con identificadores estables', () => {
    expect(b.perfiles.map((x) => x.id)).toEqual([
      'tienda',
      'ventas',
      'comida',
      'estudios',
      'social',
      'soporte',
      'practicas',
      'desarrollo',
    ]);
    for (const p of b.perfiles) {
      expect(p.preguntas[0].opciones.map((o) => o.id)).toEqual(
        [1, 2, 3].map((i) => p.id + '_' + i),
      );
    }
  });

  it('los 8 ejemplos coinciden y las 24 opciones funcionan sin datos inventados', () => {
    for (const p of b.perfiles) {
      const e = p.ejemplo;
      const borradores = (actividades: unknown[]) =>
        crearBorradores(b, { perfilId: p.id, actividades });
      expect(borradores([op(e.accion, e.detalle, e.resultado)])).toEqual([
        { texto: e.texto, confirmada: false },
      ]);
      const lista = borradores(p.preguntas[0].opciones.map((o) => op(o.id)));
      expect(lista.map((x) => x.texto)).toEqual(p.preguntas[0].opciones.map((o) => o.inicio + '.'));
      expect(paraCV(lista)).toEqual([]);
    }
  });

  it('conserva detalle, resultado y orden por actividad', () => {
    const r = crear(
      op('tienda_3', '  en   Excel. ', 'evité duplicados..'),
      op('tienda_1', undefined, 'recibí una felicitación.'),
      op('tienda_2', '   '),
    );
    expect(r.map((x) => x.texto)).toEqual([
      'Registré las ventas del día en Excel. Evité duplicados.',
      'Atendí consultas sobre productos. Recibí una felicitación.',
      'Conté las existencias de productos.',
    ]);
  });

  it('actividad libre con tildes, eñe y signo final', () => {
    const r = crear({
      tipo: 'otra',
      inicio: 'enseñé diseño gráfico',
      detalle: 'los sábados,',
      resultado: '¡El grupo terminó!',
    });
    expect(r[0].texto).toBe('Enseñé diseño gráfico los sábados. ¡El grupo terminó!');
  });

  it('confirmación individual y nueva aprobación después de editar', () => {
    const [uno, dos] = crear(op('tienda_1'), op('tienda_2'));
    const listo = confirmar(uno);
    expect(paraCV([listo, dos])).toEqual([uno.texto]);
    expect(paraCV([editar(listo, 'Texto editado.'), dos])).toEqual([]);
    expect(() => confirmar(editar(listo, ' '))).toThrow();
  });

  it('rechaza entradas vacías, ajenas, repetidas o inyectadas', () => {
    for (const a of [
      [],
      [op('tienda_1'), op('tienda_1')],
      [op('comida_1')],
      [op('inventada')],
      [{ ...op('tienda_1'), confirmada: true }],
      [{ tipo: 'otra', inicio: ' ' }],
    ]) {
      expect(() => crear(...(a as unknown[]))).toThrow();
    }
    expect(() => crearBorradores(b, { perfilId: 'otro', actividades: [op('tienda_1')] })).toThrow();
    expect(() =>
      crearBorradores(
        cambiar((x) => (x.perfiles[0].preguntas[0].permitirOtra = false)),
        {
          perfilId: 'tienda',
          actividades: [{ tipo: 'otra', inicio: 'Hice una tarea' }],
        },
      ),
    ).toThrow();
  });

  it('rechaza identificadores duplicados y ejemplos ajenos', () => {
    validarError((x) => (x.perfiles[1].id = 'tienda'));
    validarError((x) => (opciones(x)[1].id = 'ventas_1'));
    validarError((x) => (x.perfiles[0].ejemplo.accion = 'ventas_1'));
    validarError((x) => (x.version = 1));
  });

  it('cargarBanco usa copia local sin URL y maneja fallos remotos', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch');
    const sinUrl = await cargarBanco();
    expect(sinUrl.origen).toBe('local');
    expect(sinUrl.banco).toBe(b);
    expect(fetchMock).not.toHaveBeenCalled();

    fetchMock.mockResolvedValueOnce(new Response(null, { status: 404 }));
    const fallo = await cargarBanco('https://example.invalid/v2/r1/questions/es-SV.json');
    expect(fallo.origen).toBe('local');
    expect(fallo.aviso).toBeTruthy();
    fetchMock.mockRestore();
  });
});
