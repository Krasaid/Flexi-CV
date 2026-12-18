import pdfMake from 'pdfmake/build/pdfmake';
import serif from './fonts/LiberationSerif-Regular.ttf?url';
import serifBold from './fonts/LiberationSerif-Bold.ttf?url';
import sans from './fonts/LiberationSans-Regular.ttf?url';
import sansBold from './fonts/LiberationSans-Bold.ttf?url';
import type { TemplateId } from '@/domain/schemas/resume-version.schema';

const ready = new Set<string>();
async function load(url: string) {
  const response = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!response.ok) throw new Error('Fuente no disponible');
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (new DataView(bytes.buffer).getUint32(0) !== 0x10000) throw new Error('Fuente dañada');
  let binary = '';
  for (let i = 0; i < bytes.length; i += 8192)
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(binary);
}
export async function installFont(template: TemplateId) {
  const classic = template === 'harvard-classic';
  const family = classic ? 'LiberationSerif' : 'LiberationSans';
  if (ready.has(family)) return;
  const [regular, bold] = await Promise.all(
    (classic ? [serif, serifBold] : [sans, sansBold]).map(load),
  );
  const normalName = family + '-Regular.ttf',
    boldName = family + '-Bold.ttf';
  pdfMake.addVirtualFileSystem({ [normalName]: regular, [boldName]: bold });
  pdfMake.addFonts({
    [family]: { normal: normalName, bold: boldName, italics: normalName, bolditalics: boldName },
  });
  ready.add(family);
}
