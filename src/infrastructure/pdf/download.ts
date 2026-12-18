export function pdfFilename(name: string) {
  const slug = name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, '_')
    .slice(0, 80)
    .replace(/^_+|_+$/gu, '');
  return slug ? 'CV_' + slug + '.pdf' : 'CV.pdf';
}
export function downloadPdf(blob: Blob, name: string) {
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = pdfFilename(name);
  document.body.append(a);
  try {
    a.click();
  } finally {
    a.remove();
    // El navegador puede leer el blob después de desmontar el diálogo.
    setTimeout(() => URL.revokeObjectURL(href), 60000);
  }
}
