import React, { useEffect, useMemo, useState } from 'react';
import {
  FileCode2,
  FileText,
  Globe,
  Loader2,
  Lock,
  Mail,
  Send,
  X,
} from 'lucide-react';
import { adminApi } from '../../../services/api';
import {
  syncExamToDriveAndLogbook,
  syncRosterToGoogleSheet,
} from '../../../services/integrations/googleSheetsService';
import { downloadEncryptedOfflineExamHtml } from '../services/offlineExamBuilder';
import type { DistributionType, Exam } from '../../../types';

interface ShareExamModalProps {
  exam: Exam;
  isOpen: boolean;
  onClose: () => void;
  onExamUpdated: (updated: Exam) => void;
}

export const ShareExamModal: React.FC<ShareExamModalProps> = ({
  exam,
  isOpen,
  onClose,
  onExamUpdated,
}) => {
  const [distributionType, setDistributionType] = useState<DistributionType>('html');
  const [isSavingDist, setIsSavingDist] = useState(false);
  const [isDownloadingHtml, setIsDownloadingHtml] = useState(false);
  const [statusNote, setStatusNote] = useState<string | null>(null);

  const rosterWithEmails = useMemo(
    () => (exam.allowedStudents || []).filter((s) => Boolean(s.email?.trim())),
    [exam.allowedStudents]
  );

  const [selectedStudentIds, setSelectedStudentIds] = useState<Set<string>>(
    () => new Set(rosterWithEmails.map((s) => s.id))
  );

  useEffect(() => {
    setDistributionType('html');
    setSelectedStudentIds(new Set(rosterWithEmails.map((s) => s.id)));
  }, [exam, rosterWithEmails]);

  if (!isOpen) return null;

  const selectedEmails = rosterWithEmails
    .filter((s) => selectedStudentIds.has(s.id))
    .map((s) => s.email.trim());

  const testCode = exam.testCode || 'TIQ-EXAM';
  const timeLockEnabled = exam.timeLockEnabled !== false;
  const formattedDate = timeLockEnabled ? exam.examDate || 'Scheduled Date' : 'Open Anytime';
  const formattedWindow = timeLockEnabled
    ? `${exam.windowStart || '09:00'} – ${exam.windowEnd || '11:00'}`
    : 'No time-window restriction';
  const windowPhrase = timeLockEnabled
    ? 'during your scheduled window'
    : 'whenever you are ready';

  const emailSubject = `${exam.title} – ${testCode}`;
  const passcodeInstruction = exam.passcodeLockEnabled
    ? ' Enter the exam passcode announced in person by your faculty when prompted.'
    : '';
  const includeHtmlLine = exam.geoLockEnabled
    ? `\nOffline HTML Exam: Open the exam via its HTTPS link in Safari (iPhone) or Chrome (Android/Desktop) ${windowPhrase}, and tap Enable Location when prompted.${passcodeInstruction} (Do not open inside WhatsApp's built-in file preview.)`
    : `\nOffline HTML Exam: Open the attached encrypted HTML exam file in Microsoft Edge / Chrome ${windowPhrase}.${passcodeInstruction}`;

  const emailBody = `Dear Student,

You are eligible to attend the ${exam.title}.

Date: ${formattedDate}
Time: ${formattedWindow}
Duration: ${exam.durationMinutes} minutes
Test Code: ${testCode}${includeHtmlLine}

Regards,
${exam.createdByName || 'Talent IQ Examination Team'}`;

  const handleDistributionChange = async (nextDist: DistributionType) => {
    if (nextDist !== 'html') return;
    setDistributionType('html');
    setIsSavingDist(true);
    try {
      const { exam: updated } = await adminApi.updateExam(exam.id, {
        distributionType: 'html',
      });
      onExamUpdated(updated);
    } finally {
      setIsSavingDist(false);
    }
  };

  const handleDownloadHtml = async () => {
    setIsDownloadingHtml(true);
    setStatusNote(null);
    try {
      let examToExport = exam;
      let syncSuffix = '';
      if (navigator.onLine) {
        const syncRes = await syncExamToDriveAndLogbook(exam);
        if (syncRes.ok) {
          let rosterSuffix = '';
          if (
            syncRes.subSheetSynced === undefined &&
            (exam.allowedStudents?.length || 0) > 0 &&
            (syncRes.tabName || exam.subSheetName)
          ) {
            const rosterRes = await syncRosterToGoogleSheet({
              ...exam,
              subSheetName: syncRes.tabName || exam.subSheetName,
            });
            if (rosterRes.ok) {
              rosterSuffix = ` Pre-populated ${exam.allowedStudents!.length} student row(s).`;
            }
          }
          const { exam: updated } = await adminApi.updateExam(exam.id, {
            subSheetName: syncRes.tabName || exam.subSheetName,
            subSheetSyncStatus: 'created',
            subSheetSyncMessage: syncRes.message,
            driveFolderId: syncRes.driveFolderId || exam.driveFolderId,
            driveFolderUrl: syncRes.driveFolderUrl || exam.driveFolderUrl,
            googleDocName: syncRes.googleDocName || exam.googleDocName,
            googleDocId: syncRes.googleDocId || exam.googleDocId,
            googleDocUrl: syncRes.googleDocUrl || exam.googleDocUrl,
            configFileId: syncRes.configFileId || exam.configFileId,
            questionsSyncedAt: new Date().toISOString(),
            logbookSyncedAt: syncRes.logbookSyncedAt || exam.logbookSyncedAt,
          });
          examToExport = updated;
          onExamUpdated(updated);
          syncSuffix = ` Synced Exam_Logbook.${rosterSuffix}`;
        }
      }
      const { filename } = await downloadEncryptedOfflineExamHtml(examToExport);
      setStatusNote(
        `Downloaded "${filename}" (coordinates & passcode stay in Exam_Logbook only). Attach it manually if sharing via Gmail.${syncSuffix}`
      );
    } catch (err) {
      setStatusNote(err instanceof Error ? err.message : 'Add questions before generating HTML.');
    } finally {
      setIsDownloadingHtml(false);
    }
  };

  const handleOpenGmailCompose = () => {
    const gmailUrl = new URL('https://mail.google.com/mail/');
    gmailUrl.searchParams.set('view', 'cm');
    gmailUrl.searchParams.set('fs', '1');
    if (selectedEmails.length > 0) {
      gmailUrl.searchParams.set('bcc', selectedEmails.join(','));
    }
    gmailUrl.searchParams.set('su', emailSubject);
    gmailUrl.searchParams.set('body', emailBody);
    window.open(gmailUrl.toString(), '_blank', 'noopener,noreferrer');
  };

  const toggleAllStudents = () => {
    if (selectedStudentIds.size === rosterWithEmails.length) {
      setSelectedStudentIds(new Set());
    } else {
      setSelectedStudentIds(new Set(rosterWithEmails.map((s) => s.id)));
    }
  };

  const toggleStudent = (id: string) => {
    setSelectedStudentIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-exam-modal-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col rounded-2xl border border-black/[0.08] bg-white/95 backdrop-blur-2xl shadow-[0_24px_64px_rgba(0,0,0,0.2)] overflow-hidden">
        <div className="flex items-center justify-between border-b border-black/[0.06] px-6 py-4 shrink-0">
          <div>
            <h2
              id="share-exam-modal-title"
              className="font-display text-base font-semibold text-[#1D1D1F]"
            >
              Share Examination &amp; Email Candidates
            </h2>
            <p className="text-xs text-[#6E6E73] mt-0.5">
              {exam.title} · <span className="font-mono font-semibold text-[#0071E3]">{testCode}</span>{' '}
              · {formattedDate} ({formattedWindow})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-[#86868B] hover:bg-black/[0.05] hover:text-[#1D1D1F]"
            aria-label="Close share dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {statusNote && (
            <div className="rounded-xl border border-[#248A3D]/25 bg-[#EBF9EE] px-4 py-2.5 text-xs text-[#1E6F31]">
              {statusNote}
            </div>
          )}

          {/* Distribution Method Selector */}
          <div className="rounded-2xl border border-black/[0.08] bg-[#F5F5F7]/75 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#1D1D1F]">
                Choose Exam Distribution Method
              </span>
              {isSavingDist && (
                <span className="text-[11px] text-[#6E6E73] inline-flex items-center gap-1">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Saving...
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {(
                [
                  {
                    id: 'link',
                    title: 'Exam Link (Restricted)',
                    desc: 'Portable link delivery is currently disabled',
                    icon: Globe,
                    restricted: true,
                  },
                  {
                    id: 'html',
                    title: 'Offline HTML File',
                    desc: 'Self-contained offline HTML with Base64 images',
                    icon: FileCode2,
                    restricted: false,
                  },
                  {
                    id: 'both',
                    title: 'Both Link & HTML (Restricted)',
                    desc: 'Disabled while examination links are restricted',
                    icon: Send,
                    restricted: true,
                  },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = distributionType === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={item.restricted}
                    onClick={() => handleDistributionChange(item.id)}
                    className={`rounded-xl border p-3 text-left transition-all ${
                      item.restricted
                        ? 'border-black/[0.06] bg-[#F5F5F7] opacity-60 cursor-not-allowed'
                        : active
                          ? 'border-[#0071E3] bg-[#0071E3]/[0.07] ring-2 ring-[#0071E3]/15'
                          : 'border-black/[0.08] bg-white hover:bg-[#FBFBFD]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-semibold text-[#1D1D1F]">
                      <span className="inline-flex items-center gap-1.5">
                        <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#0071E3]' : 'text-[#6E6E73]'}`} />
                        {item.title}
                      </span>
                      {item.restricted && <Lock className="h-3 w-3 text-[#86868B]" />}
                    </div>
                    <p className="mt-1 text-[11px] text-[#6E6E73]">{item.desc}</p>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleDownloadHtml}
                disabled={isDownloadingHtml || exam.questions.length === 0}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#248A3D] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1E7533] transition-colors disabled:opacity-50 shrink-0"
              >
                {isDownloadingHtml ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileCode2 className="h-3.5 w-3.5" />
                )}
                Download Encrypted HTML
              </button>
            </div>

            {exam.geoLockEnabled && (
              <div className="rounded-xl border border-[#0071E3]/20 bg-[#0071E3]/[0.06] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#1D1D1F]">
                <span className="font-semibold text-[#005BB5]">
                  WhatsApp &amp; Mobile Note (Location Lock Active):
                </span>{' '}
                WhatsApp&apos;s built-in file viewer restricts GPS on iPhone and Android. For reliable
                location access on phones, host this downloaded HTML file on an{' '}
                <span className="font-semibold">HTTPS</span> URL, share that HTTPS link on WhatsApp,
                and instruct students to open it in{' '}
                <span className="font-semibold">Safari (iPhone)</span> or{' '}
                <span className="font-semibold">Chrome (Android)</span>.
              </div>
            )}

            {exam.passcodeLockEnabled && (
              <div className="rounded-xl border border-[#0071E3]/20 bg-[#0071E3]/[0.06] px-3.5 py-2.5 text-[11px] leading-relaxed text-[#1D1D1F]">
                <span className="font-semibold text-[#005BB5]">
                  In-Person Passcode Security Active:
                </span>{' '}
                The passcode is omitted from both the HTML file and email preview so only students
                to whom you announce it in person can unlock the examination.
              </div>
            )}
          </div>

          {/* Drive Doc Quick Reference */}
          {exam.googleDocUrl && (
            <div className="flex flex-wrap items-center gap-3 text-xs text-[#6E6E73]">
              <a
                href={exam.googleDocUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-full border border-[#248A3D]/25 bg-[#EBF9EE] px-3 py-1 font-medium text-[#1E6F31] hover:bg-[#DCF4E1]"
              >
                <FileText className="h-3 w-3" />
                Open QuestionPaper Drive Doc
              </a>
            </div>
          )}

          {/* Recipients + Prefilled Gmail Preview */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
            <div className="md:col-span-5 rounded-2xl border border-black/[0.08] bg-white p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#1D1D1F]">
                  Eligible Recipients ({selectedEmails.length} / {rosterWithEmails.length})
                </span>
                {rosterWithEmails.length > 0 && (
                  <button
                    type="button"
                    onClick={toggleAllStudents}
                    className="text-[11px] font-semibold text-[#0071E3] hover:underline"
                  >
                    {selectedStudentIds.size === rosterWithEmails.length ? 'Deselect All' : 'Select All'}
                  </button>
                )}
              </div>

              {rosterWithEmails.length === 0 ? (
                <p className="text-xs text-[#6E6E73] py-4">
                  No student emails in the roster yet. Add students in the Roster section to prefill
                  Gmail recipients automatically, or open Gmail and paste recipients manually.
                </p>
              ) : (
                <div className="max-h-56 overflow-y-auto divide-y divide-black/[0.06] pr-1">
                  {rosterWithEmails.map((stu) => (
                    <label
                      key={stu.id}
                      className="flex items-center gap-2.5 py-2 text-xs cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={selectedStudentIds.has(stu.id)}
                        onChange={() => toggleStudent(stu.id)}
                        className="h-3.5 w-3.5 rounded border-black/20 text-[#0071E3]"
                      />
                      <div className="min-w-0">
                        <p className="font-medium text-[#1D1D1F] truncate">
                          {stu.name} <span className="font-mono text-[#6E6E73]">({stu.registerNumber})</span>
                        </p>
                        <p className="text-[11px] text-[#86868B] truncate">{stu.email}</p>
                      </div>
                    </label>
                  ))}
                </div>
              )}
            </div>

            <div className="md:col-span-7 rounded-2xl border border-black/[0.08] bg-[#FBFBFD] p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#1D1D1F] inline-flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 text-[#0071E3]" />
                  Email Invitation Preview
                </span>
                <span className="text-[11px] text-[#6E6E73]">Subject: {emailSubject}</span>
              </div>
              <pre className="whitespace-pre-wrap rounded-xl border border-black/[0.06] bg-white p-3 font-sans text-xs leading-relaxed text-[#1D1D1F] max-h-52 overflow-y-auto">
                {emailBody}
              </pre>
              {(distributionType === 'html' || distributionType === 'both') && (
                <p className="text-[11px] text-[#B25000]">
                  Note: Gmail web compose cannot attach files automatically—download the encrypted
                  HTML file above and attach it in the opened Gmail tab before sending.
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-black/[0.06] px-6 py-4 bg-[#FBFBFD]">
          <span className="text-xs text-[#6E6E73]">
            Eligible Roster: {exam.allowedStudents?.length || 0} student(s) · Sub-DataBase:{' '}
            <span className="font-mono text-[#1D1D1F]">{exam.subSheetName || exam.slug}</span>
          </span>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full border border-black/[0.12] bg-white px-4 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
            >
              Done
            </button>
            <button
              type="button"
              onClick={handleOpenGmailCompose}
              className="apple-btn-primary inline-flex items-center gap-1.5 px-5 py-2 text-xs"
            >
              <Mail className="h-3.5 w-3.5" />
              Open Gmail Compose ({selectedEmails.length})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
