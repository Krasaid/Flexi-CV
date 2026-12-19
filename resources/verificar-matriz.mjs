// Evidencias sintéticas de recorrido.mjs de Flexi CV 6.8 A. Solo lectura.
// Uso: node verificar-matriz.mjs <carpeta con chromium-390, firefox-390, ...>
// Salida 0 = seis filas completas, 1 = parcial o fallo, 2 = entorno no disponible.
import { readFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'

if (process.argv.length !== 3) {
  console.error('Indicá la carpeta de evidencias de los seis recorridos.')
  process.exit(2)
}
const base = resolve(process.argv[2])
const run = (cmd,args) => execFileSync(cmd,args,{
  encoding:'utf8',timeout:15000,stdio:['ignore','pipe','pipe'],env:{...process.env,LC_ALL:'C'}
})
try { for (const cmd of ['pdftotext','pdfinfo']) run(cmd,['-v']) }
catch { console.error('Falta Poppler funcional en PATH (pdftotext y pdfinfo).'); process.exit(2) }

const normalize = t => (t ?? '').normalize('NFC').replace(/\s+/gu,' ').trim()
const original = 'Respondí consultas en el mostrador.'
const final = 'Respondí consultas en español.'
const segunda = 'Conté las existencias de productos.'
const steps = ['creation','persistence','pdf','ats','download','backup','restore']
const filas = []
for (const [width,height] of [[390,844],[1366,768]]) {
  for (const engine of ['chromium','firefox','webkit']) {
    const id = engine + '-' + width
    const folder = join(base,id)
    const errors = new Set(), issues = new Set()
    const test = (ok,reason) => { if (!ok) errors.add(reason) }
    let etapa = 'lectura del resultado'
    let resumen = ''
    try {
      const json = f => JSON.parse(readFileSync(join(folder,f),'utf8'))
      const r = json('resultado.json')
      const c = json('continuar/resultado.json')
      for (const row of [r,c]) {
        test(row.engine===engine && row.width===width && row.height===height && row.version && row.version===r.version,'motor o tamaño')
        test(!row.failure && row.errors?.length===0 && !row.console?.some(x=>x.type==='error'),'error del recorrido o consola')
        if(row.issues?.length!==0) issues.add('incidencias registradas')
        if(!row.focus?.length || !row.focus.every(x=>x.focus && x.visible)) issues.add('foco')
      }
      test(steps.every(s=>r.steps?.[s]===true) && c.steps?.resume===true,'pasos incompletos')
      test(c.tabs>0 && r.focus?.length>=4,'cobertura de teclado')
      if (!r.save?.visible || r.save?.display==='none' || !/guardado/i.test(r.save?.text||'')) issues.add('confirmación de guardado no visible')
      test(r.ink?.length===2 && r.ink.every(n=>n>10),'dibujo')
      test(!!r.ats && !!r.text,'información ATS')
      resumen = r.ats?.match(/\d+\s+hallazgo/i)?.[0]?.split(' ')[0] ?? 'ver detalle'
      test(/^guardando/i.test(r.directStatus) && /^guardando/i.test(r.exportStatus),'operación fuera del guardado')
      test(r.confirm==='confirm','confirmación de importación')
      for (const [file,k,expected,excluded] of [['revisado','review',original,final],['inmediato','immediate',final,original]]) {
        etapa='PDF '+file
        const p=join(folder,file+'.pdf')
        const bytes=readFileSync(p)
        const hash=createHash('sha256').update(bytes).digest('hex')
        const content=normalize(run('pdftotext',['-enc','UTF-8',p,'-']))
        test(/^Pages:\s+1\s*$/m.test(run('pdfinfo',[p])) && r[k].pages===1,etapa+' páginas')
        test(r[k].hash===hash && r[k].bytes===bytes.length && normalize(r[k].text)===content,etapa+' identidad')
        test([expected,segunda].every(t=>content.split(t).length===2) && !content.includes(excluded) && !/MARCADOR-PENDIENTE|Registré las ventas|Atendí consultas/.test(content),etapa+' actividades')
        if (k==='review') {
          test(hash===r.blobHash,'visor y descarga distintos')
          test(normalize(r.text).replace(/^Página 1:\s*/u,'')===content,'texto ATS y PDF distintos')
        } else test(hash!==r.blobHash,'edición sin cambio en PDF')
      }
      etapa='respaldo'
      const b=json('respaldo.json')
      const exp=b.profile.workExperience
      test(b.format==='flexicv-backup' && b.versions.length===1 && b.versions[0].name==='Versión reciente '+width && b.versions[0].profileId===b.profile.id,'versión exportada')
      test(exp.length===1 && exp[0].company==='Tienda Las Flores' && JSON.stringify(exp[0].achievements)===JSON.stringify([final,segunda]),'contenido del respaldo')
    } catch { errors.add('archivo ausente, inválido o ilegible en '+etapa) }
    const resultado = errors.size ? 'FALLO' : issues.size ? 'PARCIAL' : 'APROBADO'
    filas.push({id,resultado,hallazgosATS:resumen,motivo:[...errors,...issues].join(', ')})
  }
}
console.table(filas)
const n = filas.filter(x=>x.resultado==='APROBADO').length
console.log(n+'/6 filas completas. El conteo de hallazgos editoriales es informativo.')
if(n!==6) process.exitCode=1
