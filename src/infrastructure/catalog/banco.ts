import { z } from 'zod';

const texto = z.string().trim().min(1);
const id = texto.regex(/^[a-z][a-z0-9_-]*$/);
const inicio = texto
  .regex(/[\p{L}\p{N}]/u)
  .regex(/[^.,;:!?…]$/u, 'Dejá el inicio sin puntuación final');
const campo = z.string().trim().optional();
const fragmento = (s: string) => s.replace(/\s+/gu, ' ').replace(/^[\s.,;:]+|[\s.,;:]+$/gu, '');

function oracion(s: string): string {
  const limpio = fragmento(s);
  if (!limpio) return '';
  const frase = limpio.replace(/^\p{Ll}/u, (c) => c.toLocaleUpperCase('es'));
  return /[!?…]$/u.test(frase) ? frase : frase + '.';
}

function ensamblar(accion: string, detalle = '', resultado = '') {
  const primera = [fragmento(accion), fragmento(detalle)].filter(Boolean).join(' ');
  return [oracion(primera), oracion(resultado)].filter(Boolean).join(' ');
}

const opcion = z.strictObject({
  id,
  texto,
  inicio,
  placeholderDetalle: texto,
  placeholderResultado: texto,
  temas: z.array(texto).min(1),
});

function preguntaPorActividad<T extends 'detalle' | 'resultado'>(clave: T) {
  return z.strictObject({
    id: z.literal(clave),
    tipo: z.literal('texto_opcional'),
    ambito: z.literal('por_actividad'),
    texto,
  });
}

const perfil = z.strictObject({
  id,
  nombre: texto,
  puestoSugerido: texto,
  seccionSugerida: z.enum(['Experiencia', 'Voluntariado', 'Proyectos']),
  preguntas: z.tuple([
    z.strictObject({
      id: z.literal('accion'),
      tipo: z.literal('seleccion_multiple'),
      texto,
      opciones: z.array(opcion).min(1),
      permitirOtra: z.boolean(),
      ayudaOtra: texto,
      opcional: z.literal(false),
    }),
    preguntaPorActividad('detalle'),
    preguntaPorActividad('resultado'),
  ]),
  ejemplo: z.strictObject({ accion: id, detalle: campo, resultado: campo, texto }),
});

export const BancoSchema = z
  .strictObject({
    version: z.literal(2),
    revision: z.number().int().positive(),
    idioma: z.literal('es-SV'),
    titulo: texto,
    ayuda: texto,
    uso: z.strictObject({ contenido: texto, redaccion: texto, temas: texto, privacidad: texto }),
    perfiles: z.array(perfil).min(1),
  })
  .superRefine((banco, ctx) => {
    const ids = new Set<string>();
    function registrar(valor: string, ruta: (number | string)[]) {
      if (ids.has(valor))
        ctx.addIssue({ code: 'custom', message: 'Identificador repetido', path: ruta });
      ids.add(valor);
    }
    banco.perfiles.forEach((p, i) => {
      if (p.id === 'manual')
        ctx.addIssue({
          code: 'custom',
          message: 'Identificador reservado para respuestas libres',
          path: ['perfiles', i, 'id'],
        });
      registrar(p.id, ['perfiles', i, 'id']);
      const opciones = p.preguntas[0].opciones;
      opciones.forEach((o, j) =>
        registrar(o.id, ['perfiles', i, 'preguntas', 0, 'opciones', j, 'id']),
      );
      const e = p.ejemplo;
      const o = opciones.find((opcionItem) => opcionItem.id === e.accion);
      if (!o || ensamblar(o.inicio, e.detalle, e.resultado) !== e.texto) {
        ctx.addIssue({
          code: 'custom',
          path: ['perfiles', i, 'ejemplo'],
          message: 'Ejemplo ajeno al perfil o mal ensamblado',
        });
      }
    });
  });

export type Banco = z.infer<typeof BancoSchema>;

// Una respuesta pertenece a una experiencia. Cada actividad conserva su propio contexto.
export const RespuestaSchema = z
  .strictObject({
    perfilId: id,
    actividades: z
      .array(
        z.discriminatedUnion('tipo', [
          z.strictObject({
            tipo: z.literal('opcion'),
            accionId: id,
            detalle: campo,
            resultado: campo,
          }),
          z.strictObject({ tipo: z.literal('otra'), inicio, detalle: campo, resultado: campo }),
        ]),
      )
      .min(1),
  })
  .superRefine(({ actividades }, ctx) => {
    const vistas = new Set<string>();
    actividades.forEach((a, i) => {
      const clave =
        a.tipo === 'opcion' ? 'id:' + a.accionId : 'libre:' + a.inicio.toLocaleLowerCase('es');
      if (vistas.has(clave))
        ctx.addIssue({ code: 'custom', path: ['actividades', i], message: 'Actividad repetida' });
      vistas.add(clave);
    });
  });

export type Respuesta = z.infer<typeof RespuestaSchema>;
export type Borrador = { texto: string; confirmada: boolean };

export function crearBorradores(banco: Banco, datos: unknown): Borrador[] {
  const r = RespuestaSchema.parse(datos);
  const p = banco.perfiles.find((perfilItem) => perfilItem.id === r.perfilId);
  // La ruta manual admite exclusivamente actividades libres, sin crear un perfil público.
  if (r.perfilId === 'manual') {
    return r.actividades.map((a) => {
      if (a.tipo !== 'otra') throw new Error('Escribí tu propia actividad');
      return { texto: ensamblar(a.inicio, a.detalle, a.resultado), confirmada: false };
    });
  }
  if (!p) throw new Error('Perfil desconocido');
  const pregunta = p.preguntas[0];
  return r.actividades.map((a) => {
    if (a.tipo === 'otra' && !pregunta.permitirOtra)
      throw new Error('Actividad libre deshabilitada');
    const base =
      a.tipo === 'otra' ? a.inicio : pregunta.opciones.find((o) => o.id === a.accionId)?.inicio;
    if (!base) throw new Error('La actividad no pertenece al perfil');
    return { texto: ensamblar(base, a.detalle, a.resultado), confirmada: false };
  });
}

export function editar(b: Borrador, contenido: string): Borrador {
  return { ...b, texto: contenido, confirmada: false };
}

export function confirmar(b: Borrador): Borrador {
  return { texto: texto.regex(/[\p{L}\p{N}]/u).parse(b.texto), confirmada: true };
}

export function paraCV(lista: readonly Borrador[]): string[] {
  return lista.filter((b) => b.confirmada === true).map((b) => b.texto);
}
