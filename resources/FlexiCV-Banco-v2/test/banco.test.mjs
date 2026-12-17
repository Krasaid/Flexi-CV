import test from "node:test";
import assert from "node:assert/strict";
import {BancoSchema, crearBorradores, editar, confirmar, paraCV} from "../src/banco.ts";
import {bancoLocal as b, cargarBanco} from "../src/catalogo.ts";
const op = (accionId, detalle, resultado) => ({tipo:"opcion",accionId,detalle,resultado});
const crear = (...actividades) => crearBorradores(b,{perfilId:"tienda", actividades});
const cambiar = f => {const copia = structuredClone(b); f(copia); return copia};
const validarError = f => assert.equal(BancoSchema.safeParse(cambiar(f)).success,false);
const opciones = x => x.perfiles[0].preguntas[0].opciones;
test("8 perfiles y 24 actividades distintas con identificadores estables", () => {
  assert.deepEqual(b.perfiles.map(x=>x.id),["tienda","ventas","comida","estudios","social","soporte","practicas","desarrollo"]);
  for(const p of b.perfiles) assert.deepEqual(p.preguntas[0].opciones.map(o=>o.id),[1,2,3].map(i=>p.id+"_"+i));
});
test("los 8 ejemplos coinciden con el resultado y las 24 opciones funcionan sin datos inventados",()=>{
  for(const p of b.perfiles){
    const e = p.ejemplo;
    const borradores = actividades => crearBorradores(b,{perfilId:p.id,actividades});
    assert.deepEqual(borradores([op(e.accion,e.detalle,e.resultado)]),[{texto:e.texto,confirmada:false}]);
    const lista = borradores(p.preguntas[0].opciones.map(o=>op(o.id)));
    assert.deepEqual(lista.map(x=>x.texto),p.preguntas[0].opciones.map(o=>o.inicio+"."));
    assert.deepEqual(paraCV(lista),[]);
  }
});
test("cada selección conserva el detalle, resultado y orden propios",()=>{
  const r=crear(op("tienda_3","  en   Excel. ","evité duplicados.."),op("tienda_1",undefined,"recibí una felicitación."),op("tienda_2", "   "));
  assert.deepEqual(r.map(x=>x.texto),["Registré las ventas del día en Excel. Evité duplicados.","Atendí consultas sobre productos. Recibí una felicitación.","Conté las existencias de productos."]);
});
test("actividad libre con tildes, eñe y signo final",()=>{
  assert.equal(crear({tipo:"otra",inicio:"enseñé diseño gráfico",detalle:"los sábados,",resultado:"¡El grupo terminó!"})[0].texto,"Enseñé diseño gráfico los sábados. ¡El grupo terminó!");
});
test("confirmación individual y nueva aprobación después de editar",()=>{
  const [uno,dos]=crear(op("tienda_1"),op("tienda_2"));
  const listo=confirmar(uno);
  assert.deepEqual(paraCV([listo,dos]),[uno.texto]);
  assert.deepEqual(paraCV([editar(listo,"Texto editado."),dos]),[]);
  assert.throws(()=>confirmar(editar(listo," ")));
});
test("rechaza entradas vacías, ajenas, repetidas o con afirmaciones inyectadas",()=>{
  for(const a of [[],[op("tienda_1"),op("tienda_1")],[op("comida_1")],[op("inventada")],[{...op("tienda_1"),confirmada:true}],[{tipo:"otra",inicio:" "}]])assert.throws(()=>crear(...a));
  assert.throws(()=>crearBorradores(b,{perfilId:"otro",actividades:[op("tienda_1")]}));
  assert.throws(()=>crearBorradores(cambiar(x=>x.perfiles[0].preguntas[0].permitirOtra=false),{perfilId:"tienda",actividades:[{tipo:"otra",inicio:"Hice una tarea"}]}));
});
test("rechaza punto o coma final incluso si hay espacios",()=>{
  for(const signo of [".",", "])validarError(x=>opciones(x)[1].inicio+=signo);
});
test("rechaza identificadores duplicados, ejemplos ajenos y esquemas anteriores",()=>{
  validarError(x=>x.perfiles[1].id="tienda");
  validarError(x=>opciones(x)[1].id="ventas_1");
  validarError(x=>x.perfiles[0].ejemplo.accion="ventas_1");
  validarError(x=>x.version=1);
  validarError(x=>x.perfiles[0].preguntas[0].tipo="seleccion_unica");
});
const url="https://example.invalid/v2/r2/questions/es-SV.json";
test("sin URL usa la copia local sin pedir red",async t=>{
  const f=t.mock.method(globalThis,"fetch",()=>{throw Error()});
  assert.equal((await cargarBanco()).banco,b);
  assert.equal(f.mock.callCount(),0);
});
test("acepta un catálogo remoto compatible",async t=>{
  t.mock.method(globalThis,"fetch",async()=>Response.json({...b,revision:2}));
  const r=await cargarBanco(url);
  assert.equal(r.origen,"remoto");
  assert.equal(r.banco.revision,2);
});
test("error HTTP, JSON cortado, red caída o perfiles ausentes conservan todo el banco",async t=>{
  const secuencia=[()=>new Response(null,{status:404}),()=>new Response('{"permitirOtra":true,'),()=>{throw Error()},()=>Response.json({...b,perfiles:b.perfiles.slice(0,1)}),()=>Response.json(cambiar(x=>opciones(x).pop()))];
  t.mock.method(globalThis,"fetch",async()=>secuencia.shift()());
  for(let i=0;i<5;i++){
    const r=await cargarBanco(url);
    assert.equal(r.banco,b);
    assert.ok(r.aviso);
  }
});
test("se cancela una carga demasiado lenta",async t=>{
  t.mock.method(globalThis,"fetch",(_,opts)=>new Promise((_,reject)=>opts.signal.addEventListener("abort",()=>reject(Error()))));
  assert.equal((await cargarBanco(url,5)).origen,"local");
});
