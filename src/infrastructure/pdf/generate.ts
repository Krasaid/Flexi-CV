import pdfMake from 'pdfmake/build/pdfmake';
import type { VisibleResume } from '@/domain/services/visible-resume';
import type { ResumeVersion } from '@/domain/schemas/resume-version.schema';
import { layout } from './layout';
import { installFont } from './fonts';

export async function generatePdf(
  resume: VisibleResume,
  version: Pick<ResumeVersion, 'templateId' | 'pageSize'>,
  photo?: string,
) {
  pdfMake.setUrlAccessPolicy(() => false);
  await installFont(version.templateId);
  return pdfMake.createPdf(layout(resume, version.templateId, version.pageSize, photo)).getBlob();
}
