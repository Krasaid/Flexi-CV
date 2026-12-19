// Solo para las descargas de los recorridos sintéticos de Flexi CV 6.8.
// Lee archivos. No modifica respaldos ni imprime contenido del currículum.
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {Buffer} from 'node:buffer'
const dir=process.argv[2]
if (!dir || process.argv.length !== 3) {
  console.error('Uso: node verificar-rescate.mjs DIRECTORIO_DE_RESPALDOS')
  process.exit(2)
}
let total=0
for (const motor of ['chromium','firefox','webkit']) {
  const errores=[]
  const comprobar=(ok,msg)=>{ if(!ok) errores.push(msg) }
  const leer=nombre=>JSON.parse(readFileSync(join(dir,nombre+'.json'),'utf8'))
  try {
    const completo=leer(motor==='webkit'?'webkit-foto-exportado':motor+'-exportado')
    const rescate=leer(motor+'-rescate')
    for(const [tipo,doc] of [['normal',completo],['rescate',rescate]]){
      comprobar(doc.format==='flexicv-backup' && doc.formatVersion===1,tipo+' formato')
      comprobar(!!doc.profile.id && doc.versions.every(v=>v.profileId===doc.profile.id),tipo+' asociación')
    }
    comprobar(completo.versions.length===2 && new Set(completo.versions.map(v=>v.id)).size===2,'se necesitan dos versiones distintas')
    const foto=completo.assets.find(a=>a.id===completo.profile.personalInfo.photoId)
    comprobar(!!foto?.id && foto.kind==='photo' && foto.profileId===completo.profile.id,'foto ausente o sin asociación')
    const png=Buffer.from(foto?.dataUrl?.split(',')[1]||'','base64')
    comprobar(foto?.dataUrl?.startsWith('data:image/png;base64,') && png.length>24 &&
      png.subarray(0,8).toString('hex')==='89504e470d0a1a0a' &&
      png.readUInt32BE(16)===48 && png.readUInt32BE(20)===48,'cabecera de foto PNG 48×48')
    comprobar(rescate.versions.length===1 && rescate.versions[0].id==='version-b-sintetica-6-8','versión vigente del rescate')
    comprobar(rescate.profile.personalInfo.email==='rescate@example.test','última edición en memoria')
    comprobar(rescate.assets.length===0,'se esperaba un rescate parcial sin adjuntos')
    comprobar(rescate.profile.personalInfo.photoId==null,'photoId apunta a una foto ausente')
    comprobar(rescate.versions[0]?.appearance?.showPhoto===false,'showPhoto debe quedar desactivado en la copia de rescate')
  } catch { errores.push('archivo faltante, ilegible o con estructura inesperada') }
  console.log(motor,errores.length?errores.join(' · '):'OK')
  if(errores.length) total++
}
process.exitCode=total?1:0
