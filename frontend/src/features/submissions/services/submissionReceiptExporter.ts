import type { Submission } from '../../../types';
import { triggerBlobDownload } from '../../../shared/utils/fileDownload';

export function downloadSubmissionReceiptJson(
  examSlug: string,
  submission: Submission
): void {
  const safeSlug = examSlug.replace(/[^a-z0-9-_]/gi, '_');
  const safeReg = submission.registerNumber.replace(/[^a-z0-9-_]/gi, '_');
  triggerBlobDownload(
    `${safeSlug}-${safeReg}-submission.json`,
    JSON.stringify(submission, null, 2),
    'application/json;charset=utf-8'
  );
}
