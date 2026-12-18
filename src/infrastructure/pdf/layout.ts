import type { Content, TDocumentDefinitions } from 'pdfmake/interfaces';
import type { PageSize, TemplateId } from '@/domain/schemas/resume-version.schema';
import type { VisibleResume } from '@/domain/services/visible-resume';

export const paper = { letter: { width: 612, height: 792 }, a4: { width: 595.28, height: 841.89 } };
const styles = {
  'harvard-classic': {
    font: 'LiberationSerif',
    body: 11,
    heading: 12,
    spacing: 8,
    alignment: 'center',
  },
  minimal: { font: 'LiberationSans', body: 10.75, heading: 12.5, spacing: 10, alignment: 'left' },
} as const;

export function layout(
  resume: VisibleResume,
  template: TemplateId,
  size: PageSize,
  photo?: string,
): TDocumentDefinitions {
  const style = styles[template];
  const classic = template === 'harvard-classic';
  const content: Content[] = [];
  const margin = 48;
  const width = paper[size].width - margin * 2;
  for (const block of resume.blocks) {
    const header = block.key === 'personalInfo';
    const alignment = header ? style.alignment : 'left';
    if (header && resume.photoId && photo)
      content.push({ image: photo, fit: [60, 65], alignment, margin: [0, 0, 0, 4] });
    if (block.title) {
      content.push({
        text: block.title,
        bold: true,
        fontSize: style.heading,
        headlineLevel: 1,
        margin: [0, style.spacing, 0, classic ? 2 : 4],
      });
      if (classic)
        content.push({
          canvas: [{ type: 'line', x1: 0, y1: 0, x2: width, y2: 0, lineWidth: 0.55 }],
          margin: [0, 0, 0, 4],
        });
    }
    block.entries.forEach((entry, index) => {
      entry.forEach(({ text, kind, link }, i) => {
        const name = kind === 'name';
        const heading = kind === 'title';
        content.push({
          text: kind === 'bullet' ? '• ' + text : text,
          alignment,
          ...(link ? { link, decoration: 'underline' as const } : {}),
          ...(heading && entry.length > 1 ? { headlineLevel: 2 } : {}),
          bold: name || heading,
          fontSize: name ? 21 : kind === 'contact' || kind === 'meta' ? 10.5 : style.body,
          margin: [kind === 'bullet' ? 8 : 0, index > 0 && i === 0 ? 5 : 0, 0, name ? 4 : 2],
        });
      });
    });
  }
  return {
    pageSize: { ...paper[size] },
    pageMargins: margin,
    defaultStyle: { font: style.font, fontSize: style.body, lineHeight: 1.12, color: '#000000' },
    content,
    // Solo se reserva el inicio. El resto de la entrada puede cruzar páginas.
    pageBreakBefore(node, query) {
      if (!node.headlineLevel || node.startPosition.verticalRatio === 0) return false;
      const following = query.getFollowingNodesOnPage().filter((n) => n.text);
      if (!following.length) return true;
      if (node.headlineLevel === 1 && following[0].headlineLevel === 2) {
        return following.length < 2;
      }
      return false;
    },
  };
}
