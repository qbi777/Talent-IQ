import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FileUp,
  LayoutDashboard,
  Loader2,
  Play,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { adminApi } from '../../../services/api';
import { downloadResultsWorkbook } from '../exporters/resultsWorkbookExporter';
import {
  getEffectiveExamTotalMarks,
  getSubmissionAnswerForQuestion,
} from '../../../services/evaluationEngine';
import {
  fetchExamConfigFromDrive,
  fetchExamLogbookState,
  fetchSheetSubmissionsForExam,
} from '../../../services/integrations/googleSheetsService';
import {
  isSimulationActivelyTicking,
  startOrEnsureLiveSimulation,
} from '../../../services/playgroundSimulator';
import type { Exam, ExamStatistics, LogbookEntry, Question, Submission } from '../../../types';
import { buildSessionQuestionBreakdown } from '../../analytics/engines/studentIntelligenceEngine';
import { SessionQuestionBreakdownPanel } from '../../analytics/components/SessionQuestionBreakdownPanel';

interface ResultsDashboardProps {
  examId: string;
  onBack: () => void;
  onEditExam: (exam: Exam) => void;
  onOpenDashboard?: (examId: string) => void;
}

function formatDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}m ${String(rem).padStart(2, '0')}s`;
}

function formatAnswerDisplay(
  question: Question,
  submission: Submission,
  questionIndex?: number
): string {
  const rec = getSubmissionAnswerForQuestion(submission, question, questionIndex);
  if (!rec) return 'No response';
  if (question.type === 'short_answer' || question.type === 'descriptive') {
    return rec.textAnswer?.trim() || 'No response';
  }
  const map = new Map(question.options.map((o) => [o.id, o.text]));
  const selected = (rec.selectedOptionIds || []).map((id) => map.get(id) || id);
  if (selected.length > 0) return selected.join(', ');
  if (rec.evaluationState === 'auto_correct') {
    const fallbackCorrect = (question.correctOptionIds || [])
      .map((id) => map.get(id) || id)
      .filter(Boolean);
    return fallbackCorrect.length > 0
      ? `${fallbackCorrect.join(', ')} (Marked Correct in DataBase)`
      : 'Marked Correct in DataBase';
  }
  if (rec.evaluationState === 'auto_incorrect') {
    return rec.textAnswer?.trim()
      ? `${rec.textAnswer.trim()} (Wrong)`
      : 'Incorrect option selected (Marked Wrong in DataBase)';
  }
  if (rec.textAnswer?.trim()) return rec.textAnswer.trim();
  return 'Unanswered';
}

function formatCorrectDisplay(question: Question): string {
  if (question.type === 'short_answer' || question.type === 'descriptive') {
    return question.correctTextAnswer || question.gradingRubric || 'Evaluated manually';
  }
  const map = new Map(question.options.map((o) => [o.id, o.text]));
  const formatted = (question.correctOptionIds || [])
    .map((id) => map.get(id) || id)
    .filter(Boolean)
    .join(', ');
  return formatted || 'Evaluated via Google DataBase';
}

export const ResultsDashboard: React.FC<ResultsDashboardProps> = ({
  examId,
  onBack,
  onEditExam,
  onOpenDashboard,
}) => {
  const [exam, setExam] = useState<Exam | null>(null);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [statistics, setStatistics] = useState<ExamStatistics | null>(null);
  const [logbookMeta, setLogbookMeta] = useState<LogbookEntry | null>(null);
  const [sheetRosterCount, setSheetRosterCount] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isSyncingSheet, setIsSyncingSheet] = useState(false);
  const [sheetSyncNote, setSheetSyncNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending_manual' | 'evaluated'>('all');
  const [sortBy, setSortBy] = useState<'rank' | 'score_desc' | 'recent' | 'name'>('rank');
  const [selectedSubmissionId, setSelectedSubmissionId] = useState<string | null>(null);

  const [manualGrades, setManualGrades] = useState<
    Record<string, { marksAwarded: string; evaluatorNote: string }>
  >({});
  const [isSavingEvaluation, setIsSavingEvaluation] = useState(false);

  const importReceiptRef = useRef<HTMLInputElement | null>(null);

  const loadResults = useCallback(async (syncSheet = true, silent = false) => {
    if (!silent) {
      setIsLoading(true);
      setError(null);
    }
    try {
      const data = await adminApi.getResults(examId);
      let activeExam = data.exam;
      setExam(activeExam);
      setSubmissions(data.submissions);
      setStatistics(data.statistics);
      if (!silent) setIsLoading(false);

      if (syncSheet && (navigator.onLine || isSimulationActivelyTicking(examId))) {
        if (!silent) setIsSyncingSheet(true);
        try {
          // 1. Run Logbook lookup, Drive Config fetch (if IDs are already known), and Sheet rows fetch concurrently for ~3x faster load
          const hasKnownConfigTarget = Boolean(
            activeExam.configFileId || activeExam.googleDocId || activeExam.testCode
          );
          const hasKnownSheetTarget = Boolean(
            activeExam.subSheetName || activeExam.spreadsheetId || activeExam.testCode
          );

          const [lbSettled, preCfgSettled, preSheetSettled] = await Promise.allSettled([
            fetchExamLogbookState(activeExam.scriptUrl),
            hasKnownConfigTarget
              ? fetchExamConfigFromDrive({
                  scriptUrl: activeExam.scriptUrl,
                  spreadsheetId: activeExam.spreadsheetId,
                  configFileId: activeExam.configFileId,
                  googleDocId: activeExam.googleDocId,
                  testCode: activeExam.testCode,
                })
              : Promise.resolve(null),
            hasKnownSheetTarget
              ? fetchSheetSubmissionsForExam(activeExam)
              : Promise.resolve(null),
          ]);

          let matchedLog: LogbookEntry | null = null;
          if (lbSettled.status === 'fulfilled' && lbSettled.value.ok && lbSettled.value.entries.length > 0) {
            const lbEntries = lbSettled.value.entries;
            const targetCode = (activeExam.testCode || '').trim().toLowerCase();
            const targetTab = (activeExam.subSheetName || '').trim().toLowerCase();
            const prevTab = (activeExam.previousSubSheetName || '').trim().toLowerCase();
            const targetTitle = (activeExam.title || '').trim().toLowerCase();
            matchedLog =
              lbEntries.find(
                (e) => targetCode && e.testCode.trim().toLowerCase() === targetCode
              ) ||
              lbEntries.find(
                (e) =>
                  (targetTab && e.resultTabName.trim().toLowerCase() === targetTab) ||
                  (prevTab && e.resultTabName.trim().toLowerCase() === prevTab)
              ) ||
              lbEntries.find(
                (e) =>
                  targetTitle &&
                  e.examName.trim().toLowerCase() === targetTitle &&
                  (!activeExam.examDate || e.examDate === activeExam.examDate)
              ) ||
              null;
            if (matchedLog) {
              setLogbookMeta(matchedLog);
            }
          }

          const logEntry: LogbookEntry = {
            testCode: matchedLog?.testCode || activeExam.testCode || '',
            examName: matchedLog?.examName || activeExam.title,
            facultyId: matchedLog?.facultyId || activeExam.facultyId || 'FAC01',
            facultyName: matchedLog?.facultyName || activeExam.createdByName || 'Faculty',
            createdDate: matchedLog?.createdDate || (activeExam.createdAt || '').slice(0, 10),
            examDate: matchedLog?.examDate || activeExam.examDate || '',
            scheduleWindow:
              matchedLog?.scheduleWindow ||
              `${activeExam.windowStart || '09:00'} - ${activeExam.windowEnd || '11:00'}`,
            totalMarks: matchedLog?.totalMarks || getEffectiveExamTotalMarks(activeExam),
            eligibleStudents:
              matchedLog?.eligibleStudents || activeExam.allowedStudents?.length || 0,
            attended: matchedLog?.attended ?? activeExam.logbookAttended ?? 0,
            notAppeared: matchedLog?.notAppeared || 0,
            averageMark: matchedLog?.averageMark ?? activeExam.logbookAverageMark ?? 0,
            highestMark: matchedLog?.highestMark ?? activeExam.logbookHighestMark ?? 0,
            googleDocName: matchedLog?.googleDocName || activeExam.googleDocName || '',
            googleDocId: matchedLog?.googleDocId || activeExam.googleDocId || '',
            configFileId: matchedLog?.configFileId || activeExam.configFileId || '',
            resultTabName: matchedLog?.resultTabName || activeExam.subSheetName || activeExam.title,
            distributionType: matchedLog?.distributionType || 'HTML',
            driveFolderId: matchedLog?.driveFolderId || activeExam.driveFolderId,
          };

          // 2. Refresh questions, marks, answer keys & roster from Drive Config JSON + Google Doc
          if (logEntry.configFileId || logEntry.googleDocId || logEntry.testCode) {
            try {
              let cfgRes =
                preCfgSettled.status === 'fulfilled' && preCfgSettled.value
                  ? preCfgSettled.value
                  : null;
              if (
                !cfgRes ||
                (!cfgRes.ok &&
                  ((logEntry.configFileId && logEntry.configFileId !== activeExam.configFileId) ||
                    (logEntry.googleDocId && logEntry.googleDocId !== activeExam.googleDocId)))
              ) {
                cfgRes = await fetchExamConfigFromDrive({
                  scriptUrl: activeExam.scriptUrl,
                  spreadsheetId: activeExam.spreadsheetId,
                  configFileId: logEntry.configFileId,
                  googleDocId: logEntry.googleDocId,
                  testCode: logEntry.testCode,
                });
              }
              const resolvedEntry: LogbookEntry = {
                ...logEntry,
                googleDocName: cfgRes?.googleDocName || logEntry.googleDocName,
                googleDocId: cfgRes?.googleDocId || logEntry.googleDocId,
                configFileId: cfgRes?.configFileId || logEntry.configFileId,
              };
              const hasRemoteQuestionsPayload = Boolean(
                cfgRes?.ok && (cfgRes.config || cfgRes.googleDocText)
              );
              if (hasRemoteQuestionsPayload || matchedLog) {
                const hasUnsyncedLocalEdits =
                  activeExam.subSheetSyncStatus === 'pending' ||
                  (!activeExam.logbookSyncedAt && activeExam.questions.length > 0) ||
                  (Boolean(activeExam.logbookSyncedAt && activeExam.updatedAt) &&
                    new Date(activeExam.updatedAt).getTime() -
                      new Date(activeExam.logbookSyncedAt as string).getTime() >
                      5000);
                const hydrated = await adminApi.hydrateExamFromDriveConfig(
                  resolvedEntry,
                  cfgRes?.ok ? cfgRes.config : null,
                  {
                    googleDocText: cfgRes?.ok ? cfgRes.googleDocText : undefined,
                    forceRefreshQuestions: hasRemoteQuestionsPayload && !hasUnsyncedLocalEdits,
                  }
                );
                activeExam = hydrated.exam;
                setExam(activeExam);
              }
            } catch {
              if (matchedLog) {
                const hydrated = await adminApi.hydrateExamFromDriveConfig(logEntry, null, {
                  forceRefreshQuestions: false,
                });
                activeExam = hydrated.exam;
                setExam(activeExam);
              }
            }
          }

          // 3. Process student result rows from Google Sheets & recalculate live statistics against hydrated exam
          if (activeExam.subSheetName || activeExam.spreadsheetId || activeExam.testCode) {
            let sheetRes =
              preSheetSettled.status === 'fulfilled' && preSheetSettled.value
                ? preSheetSettled.value
                : await fetchSheetSubmissionsForExam(activeExam);
            if (
              sheetRes.ok &&
              !sheetRes.found &&
              activeExam.subSheetDatabaseMode !== 'create_new_sheet' &&
              logEntry.resultTabName &&
              logEntry.resultTabName !== activeExam.subSheetName
            ) {
              sheetRes = await fetchSheetSubmissionsForExam({
                ...activeExam,
                subSheetName: logEntry.resultTabName,
              });
            }

            if (sheetRes.ok) {
              const returnedIsOldPreRenameTab =
                Boolean(activeExam.previousSubSheetName) &&
                Boolean(sheetRes.tabName) &&
                sheetRes.tabName!.trim().toLowerCase() ===
                  activeExam.previousSubSheetName!.trim().toLowerCase() &&
                (activeExam.subSheetName || '').trim().toLowerCase() !==
                  activeExam.previousSubSheetName!.trim().toLowerCase();

              if (
                sheetRes.found &&
                !returnedIsOldPreRenameTab &&
                ((sheetRes.tabName && sheetRes.tabName !== activeExam.subSheetName) ||
                  (sheetRes.spreadsheetId &&
                    sheetRes.spreadsheetId !== activeExam.spreadsheetId))
              ) {
                const updated = await adminApi.updateExam(activeExam.id, {
                  subSheetName: sheetRes.tabName || activeExam.subSheetName,
                  spreadsheetId: sheetRes.spreadsheetId || activeExam.spreadsheetId,
                });
                activeExam = updated.exam;
              }

              setSheetRosterCount(
                Array.isArray(sheetRes.rosterRows) && sheetRes.rosterRows.length > 0
                  ? sheetRes.rosterRows.length
                  : sheetRes.rows.length
              );
              const merged = await adminApi.mergeSheetSubmissions(
                activeExam.id,
                sheetRes.rows,
                sheetRes.found
              );
              const refreshed = await adminApi.getResults(activeExam.id);
              setExam(refreshed.exam);
              setSubmissions(refreshed.submissions);
              setStatistics(refreshed.statistics);

              const displayTab =
                sheetRes.tabName || activeExam.subSheetName || activeExam.title;
              const logbookRecordedAttended =
                matchedLog?.attended ?? activeExam.logbookAttended ?? 0;
              const prePopulatedTotal = sheetRes.rosterRows?.length || 0;
              if (!sheetRes.found) {
                if (logbookRecordedAttended > 0) {
                  setSheetSyncNote(
                    `Exam_Logbook records ${logbookRecordedAttended} attended candidate(s) (Avg ${matchedLog?.averageMark ?? activeExam.logbookAverageMark ?? 0}, High ${matchedLog?.highestMark ?? activeExam.logbookHighestMark ?? 0}). Sub-DataBase tab "${displayTab}" is archived or no longer present in the Department spreadsheet.`
                  );
                } else {
                  setSheetSyncNote(
                    `Sub-DataBase "${displayTab}" was not found or has no recorded rows yet in the Department DataBase.`
                  );
                }
              } else if (sheetRes.rows.length > 0) {
                const removedNote =
                  merged.removedCount > 0 ? `, ${merged.removedCount} removed` : '';
                const waitingCount = Math.max(0, prePopulatedTotal - sheetRes.rows.length);
                const waitingNote =
                  waitingCount > 0 ? ` (${waitingCount} not appeared yet)` : '';
                setSheetSyncNote(
                  `Synced ${sheetRes.rows.length} candidate row(s) from Google DataBase "${displayTab}"${waitingNote} (${merged.importedCount} new, ${merged.updatedCount} updated${removedNote}).`
                );
              } else if (prePopulatedTotal > 0) {
                setSheetSyncNote(
                  `Connected to Google DataBase "${displayTab}" — ${prePopulatedTotal} eligible student row(s) pre-populated ('Not Appeared'), 0 submissions yet.`
                );
              } else {
                setSheetSyncNote(
                  `Connected to Google DataBase "${displayTab}" — 0 student rows recorded.`
                );
              }
            } else if (sheetRes.message) {
              setSheetSyncNote(sheetRes.message);
            }
          }
        } catch {
          // Non-fatal; local results remain displayed
        } finally {
          if (!silent) setIsSyncingSheet(false);
        }
      }
    } catch (err) {
      if (!silent) {
        setError(err instanceof Error ? err.message : 'Failed to load examination results.');
        setIsLoading(false);
      }
    }
  }, [examId]);

  useEffect(() => {
    loadResults(true, false);
  }, [loadResults]);

  const [simRunning, setSimRunning] = useState(() => isSimulationActivelyTicking(examId));

  useEffect(() => {
    setSimRunning(isSimulationActivelyTicking(examId));
  }, [examId, submissions.length]);

  useEffect(() => {
    if (!simRunning) return;
    const timer = window.setInterval(() => {
      void loadResults(true, true);
      if (!isSimulationActivelyTicking(examId)) {
        setSimRunning(false);
      }
    }, 1500);
    return () => window.clearInterval(timer);
  }, [simRunning, examId, loadResults]);

  const handleTriggerLiveSimulation = () => {
    if (!exam) return;
    if (exam.questions.length === 0) {
      setFeedback({
        type: 'error',
        message: 'Add at least one question to this paper before simulating live students & marks.',
      });
      return;
    }
    startOrEnsureLiveSimulation(exam, true);
    setSimRunning(true);
    void loadResults(true, true);
    setFeedback({
      type: 'success',
      message: 'Playground live simulation started — fake students and marks are updating in real time (Google Sheet untouched).',
    });
  };

  const effectiveTotalMarks = useMemo(() => {
    if (!exam) return 0;
    const maxSubMarks = submissions.reduce(
      (maxVal, s) => Math.max(maxVal, Number(s.maxMarks) || 0),
      0
    );
    const effectiveFromExam = getEffectiveExamTotalMarks(exam);
    if (effectiveFromExam > 0) return effectiveFromExam;
    if (maxSubMarks > 0) return maxSubMarks;
    return logbookMeta?.totalMarks || 0;
  }, [exam, submissions, logbookMeta]);

  const selectedSubmission = useMemo(
    () => submissions.find((s) => s.id === selectedSubmissionId) || null,
    [submissions, selectedSubmissionId]
  );

  const questionBreakdown = useMemo(() => {
    if (!exam) {
      return { items: [], evaluatedSubmissionCount: 0, summaryOnlySubmissionCount: 0 };
    }
    return buildSessionQuestionBreakdown({
      examSubject: exam.subject,
      totalMarks: effectiveTotalMarks,
      questions: exam.questions,
      submissions,
      randomQuestionLimit: exam.randomQuestionLimit,
    });
  }, [exam, effectiveTotalMarks, submissions]);

  // Supports full Review & Grade even when Drive questions aren't hydrated (Q01..Qnn from sheet)
  const drawerQuestions = useMemo<Question[]>(() => {
    if (!exam) return [];
    if (exam.questions.length > 0) {
      const hasRandomLimit =
        typeof exam.randomQuestionLimit === 'number' &&
        exam.randomQuestionLimit >= 1 &&
        exam.randomQuestionLimit < exam.questions.length;
      const subAnswerKeys = selectedSubmission
        ? Object.keys(selectedSubmission.answers || {})
        : [];
      if (
        selectedSubmission &&
        (hasRandomLimit || selectedSubmission.source === 'sheet_sync') &&
        subAnswerKeys.length > 0 &&
        subAnswerKeys.length < exam.questions.length
      ) {
        return exam.questions
          .map((q, i) => ({ ...q, order: q.order || i + 1 }))
          .filter((q, idx) =>
            Boolean(getSubmissionAnswerForQuestion(selectedSubmission, q, idx))
          );
      }
      return exam.questions;
    }
    if (!selectedSubmission) return [];

    const keys = Object.keys(selectedSubmission.answers || {}).sort((a, b) => {
      const na = Number(a.replace(/\D+/g, '')) || 0;
      const nb = Number(b.replace(/\D+/g, '')) || 0;
      return na - nb || a.localeCompare(b);
    });
    const maxForSub = selectedSubmission.maxMarks || effectiveTotalMarks;
    const perQMax =
      keys.length > 0 && maxForSub > 0 ? Number((maxForSub / keys.length).toFixed(2)) : 1;

    return keys.map((qKey, idx) => ({
      id: qKey,
      type: 'single_choice',
      topic: selectedSubmission.answers[qKey]?.topic || exam.subject || 'General',
      prompt: `${qKey} · Recorded in Google DataBase`,
      options: [],
      correctOptionIds: [],
      marks: perQMax,
      negativeMarks: 0,
      order: idx + 1,
    }));
  }, [exam, selectedSubmission, effectiveTotalMarks]);

  useEffect(() => {
    if (!selectedSubmission) return;
    const init: Record<string, { marksAwarded: string; evaluatorNote: string }> = {};
    drawerQuestions.forEach((q, idx) => {
      const rec = getSubmissionAnswerForQuestion(selectedSubmission, q, (q.order || idx + 1) - 1);
      init[q.id] = {
        marksAwarded:
          rec?.marksAwarded !== null && rec?.marksAwarded !== undefined
            ? String(rec.marksAwarded)
            : '',
        evaluatorNote: rec?.evaluatorNote || '',
      };
    });
    setManualGrades(init);
  }, [selectedSubmission, drawerQuestions]);

  const rankBySubmissionId = useMemo(() => {
    const sorted = [...submissions].sort(
      (a, b) =>
        b.totalMarksObtained - a.totalMarksObtained ||
        a.totalTimeSpentSeconds - b.totalTimeSpentSeconds ||
        a.studentName.localeCompare(b.studentName)
    );
    const map = new Map<string, number>();
    let currentRank = 0;
    let prevScore: number | null = null;
    sorted.forEach((sub, idx) => {
      const numericSheetRank = sub.sheetRank ? Number(sub.sheetRank) : NaN;
      if (Number.isFinite(numericSheetRank) && numericSheetRank > 0) {
        map.set(sub.id, numericSheetRank);
        return;
      }
      if (prevScore === null || sub.totalMarksObtained < prevScore) {
        currentRank = idx + 1;
        prevScore = sub.totalMarksObtained;
      }
      map.set(sub.id, currentRank);
    });
    return map;
  }, [submissions]);

  const filteredSubmissions = useMemo(() => {
    const filtered = submissions.filter((sub) => {
      if (statusFilter === 'pending_manual' && sub.evaluationStatus !== 'pending_manual') {
        return false;
      }
      if (statusFilter === 'evaluated' && sub.evaluationStatus === 'pending_manual') {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return (
          sub.studentName.toLowerCase().includes(q) ||
          sub.registerNumber.toLowerCase().includes(q) ||
          (sub.studentEmail || '').toLowerCase().includes(q)
        );
      }
      return true;
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === 'rank') {
        return (
          (rankBySubmissionId.get(a.id) ?? 9999) - (rankBySubmissionId.get(b.id) ?? 9999) ||
          a.studentName.localeCompare(b.studentName)
        );
      }
      if (sortBy === 'score_desc') {
        return (
          b.totalMarksObtained - a.totalMarksObtained ||
          a.totalTimeSpentSeconds - b.totalTimeSpentSeconds
        );
      }
      if (sortBy === 'name') {
        return a.studentName.localeCompare(b.studentName);
      }
      return (
        new Date(b.submittedAt || b.lastSyncedAt || b.startedAt).getTime() -
        new Date(a.submittedAt || a.lastSyncedAt || a.startedAt).getTime()
      );
    });
  }, [submissions, statusFilter, searchQuery, sortBy, rankBySubmissionId]);

  const handleImportReceipts = async (files: FileList) => {
    if (!exam) return;
    setFeedback(null);
    let importedCount = 0;
    let lastError: string | null = null;

    for (const file of Array.from(files)) {
      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as unknown;
        await adminApi.importRemoteSubmission(exam.id, parsed);
        importedCount += 1;
      } catch (err) {
        lastError = err instanceof Error ? err.message : `Failed to import ${file.name}.`;
      }
    }

    await loadResults(false);

    if (importedCount > 0 && !lastError) {
      setFeedback({
        type: 'success',
        message: `Imported and evaluated ${importedCount} student submission receipt(s).`,
      });
    } else if (importedCount > 0 && lastError) {
      setFeedback({
        type: 'success',
        message: `Imported ${importedCount} submission(s). One file failed: ${lastError}`,
      });
    } else if (lastError) {
      setFeedback({ type: 'error', message: lastError });
    }
  };

  const handleSaveManualGrades = async () => {
    if (!selectedSubmission || !exam) return;
    setIsSavingEvaluation(true);
    setFeedback(null);
    try {
      const payload: Record<string, { marksAwarded: number; evaluatorNote?: string }> = {};
      for (const q of drawerQuestions) {
        const entry = manualGrades[q.id];
        if (!entry) continue;
        const existing = selectedSubmission.answers[q.id];
        const parsed = entry.marksAwarded === '' ? null : Number(entry.marksAwarded);
        const isManualType = q.type === 'short_answer' || q.type === 'descriptive';
        const changed =
          parsed !== null &&
          (parsed !== existing?.marksAwarded ||
            entry.evaluatorNote !== (existing?.evaluatorNote || ''));

        if ((isManualType && parsed !== null) || changed) {
          payload[q.id] = {
            marksAwarded: Number.isFinite(parsed) ? (parsed as number) : 0,
            evaluatorNote: entry.evaluatorNote,
          };
        }
      }

      if (Object.keys(payload).length === 0) {
        setFeedback({ type: 'error', message: 'Enter marks for at least one response to save evaluation.' });
        setIsSavingEvaluation(false);
        return;
      }

      const res = await adminApi.evaluateSubmission(selectedSubmission.id, payload);
      setSubmissions((prev) =>
        prev.map((s) => (s.id === res.submission.id ? res.submission : s))
      );
      setStatistics(res.statistics);
      setFeedback({
        type: 'success',
        message: `Updated evaluation for ${res.submission.studentName} (${res.submission.registerNumber}).`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to save manual evaluation.',
      });
    } finally {
      setIsSavingEvaluation(false);
    }
  };

  if (isLoading) {
    return (
      <div className="mx-auto max-w-7xl px-6 py-16 flex items-center justify-center gap-3 text-sm text-[#6E6E73]">
        <Loader2 className="h-5 w-5 animate-spin text-[#0071E3]" />
        Loading examination results &amp; statistics...
      </div>
    );
  }

  if (error || !exam || !statistics) {
    return (
      <div className="mx-auto max-w-7xl px-6 py-12 space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6E6E73] hover:text-[#1D1D1F]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Examinations
        </button>
        <div className="rounded-2xl border border-[#D70015]/20 bg-[#FFECEE] p-6 text-sm text-[#D70015]">
          {error || 'Unable to load results.'}
        </div>
      </div>
    );
  }

  const maxBucketCount = Math.max(1, ...statistics.scoreDistribution.map((b) => b.count));
  const eligibleCount = Math.max(
    exam.allowedStudents?.length || 0,
    sheetRosterCount,
    logbookMeta?.eligibleStudents || exam.logbookEligibleStudents || 0
  );
  const fallbackLogbookAttended = logbookMeta?.attended || exam.logbookAttended || 0;
  const displayTotalSubmissions =
    statistics.totalSubmissions > 0 ? statistics.totalSubmissions : fallbackLogbookAttended;
  const displayAverageMarks =
    statistics.totalSubmissions > 0
      ? statistics.averageMarks
      : logbookMeta?.averageMark || exam.logbookAverageMark || 0;
  const displayAveragePercentage =
    statistics.totalSubmissions > 0
      ? statistics.averagePercentage
      : effectiveTotalMarks > 0 && displayAverageMarks > 0
        ? Number(((displayAverageMarks / effectiveTotalMarks) * 100).toFixed(1))
        : 0;
  const displayHighestMarks =
    statistics.totalSubmissions > 0
      ? statistics.highestMarks
      : logbookMeta?.highestMark || exam.logbookHighestMark || 0;
  const notAppearedCount = Math.max(0, eligibleCount - displayTotalSubmissions);
  const passedCount = submissions.filter((s) => s.passed).length;

  return (
    <div className="mx-auto max-w-7xl px-6 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 border-b border-black/[0.08] pb-6">
        <div className="space-y-1.5">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6E6E73] hover:text-[#1D1D1F] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Examinations
          </button>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#1D1D1F]">
              {exam.title} — Results &amp; Evaluation
            </h1>
            <span className="text-xs text-[#6E6E73]">
              {exam.subject}
              {exam.testCode ? ` · ${exam.testCode}` : ''} · Pass threshold{' '}
              <span className="tabular-nums">{exam.passingPercentage}%</span>
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={importReceiptRef}
            type="file"
            multiple
            accept="application/json,.json"
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                handleImportReceipts(e.target.files);
              }
              e.target.value = '';
            }}
          />

          <button
            type="button"
            onClick={() => importReceiptRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.12] bg-white px-3.5 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors whitespace-nowrap shrink-0"
          >
            <FileUp className="h-3.5 w-3.5 text-[#0071E3]" />
            Import Submission (.json)
          </button>

          <button
            type="button"
            onClick={handleTriggerLiveSimulation}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#0071E3]/30 bg-[#E8F0FE] px-3.5 py-2 text-xs font-semibold text-[#0071E3] hover:bg-[#D7E6FD] transition-colors whitespace-nowrap shrink-0"
          >
            <Play className="h-3.5 w-3.5" />
            {simRunning ? 'Live Sim Active (Restart)' : 'Simulate Live Marks'}
          </button>

          <button
            type="button"
            onClick={() => loadResults(true, false)}
            disabled={isSyncingSheet}
            className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.12] bg-white px-3.5 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-[#0071E3] ${isSyncingSheet ? 'animate-spin' : ''}`} />
            {isSyncingSheet ? 'Syncing DataBase...' : 'Sync Google DataBase'}
          </button>

          {exam.googleDocId && (
            <a
              href={exam.googleDocUrl || `https://docs.google.com/document/d/${encodeURIComponent(exam.googleDocId)}/edit`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.12] bg-white px-3.5 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors whitespace-nowrap shrink-0"
            >
              <FileText className="h-3.5 w-3.5 text-[#0071E3]" />
              Drive Doc
              <ExternalLink className="h-3 w-3 text-[#86868B]" />
            </a>
          )}

          <button
            type="button"
            onClick={() => adminApi.downloadCsv(exam.id, exam.slug)}
            disabled={submissions.length === 0}
            className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.12] bg-white px-3.5 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5 text-[#6E6E73]" />
            Download CSV
          </button>

          <button
            type="button"
            onClick={() => downloadResultsWorkbook(exam, submissions, statistics)}
            disabled={submissions.length === 0}
            className="apple-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            Download Excel (.xlsx)
          </button>

          <button
            type="button"
            onClick={() => onEditExam(exam)}
            className="rounded-full border border-black/[0.12] bg-white px-3.5 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors whitespace-nowrap shrink-0"
          >
            Edit Paper
          </button>

          {onOpenDashboard && (
            <button
              type="button"
              onClick={() => onOpenDashboard(exam.id)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#4285F4]/30 bg-[#E8F0FE] px-4 py-2 text-xs font-semibold text-[#1967D2] hover:bg-[#D2E3FC] transition-colors whitespace-nowrap shrink-0"
            >
              <LayoutDashboard className="h-3.5 w-3.5 text-[#4285F4]" />
              Session Dashboard
            </button>
          )}
        </div>
      </div>

      {sheetSyncNote && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-black/[0.08] bg-white px-4 py-2.5 text-xs text-[#6E6E73]">
          <span className="inline-flex items-center gap-2">
            <FileSpreadsheet className="h-3.5 w-3.5 text-[#248A3D] shrink-0" />
            {sheetSyncNote}
          </span>
          {exam.spreadsheetId && (
            <a
              href={`https://docs.google.com/spreadsheets/d/${encodeURIComponent(exam.spreadsheetId)}/edit`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-[#0071E3] hover:underline shrink-0"
            >
              Open Dept DataBase
              <ExternalLink className="h-3 w-3" />
            </a>
          )}
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className={`rounded-2xl border px-4 py-3 text-sm ${
            feedback.type === 'success'
              ? 'border-[#248A3D]/20 bg-[#EBF9EE] text-[#1E6F31]'
              : 'border-[#D70015]/20 bg-[#FFECEE] text-[#D70015]'
          }`}
        >
          {feedback.message}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="apple-card-static p-5">
          <p className="text-xs font-medium text-[#86868B]">Total Submissions</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-[#1D1D1F] tabular-nums">
            {displayTotalSubmissions}
          </p>
          <p className="text-xs text-[#86868B] mt-0.5 tabular-nums">
            {eligibleCount > 0
              ? `${eligibleCount} eligible · ${notAppearedCount} absent`
              : `${statistics.questionStats.length || exam.questions.length} question(s)`}
          </p>
        </div>
        <div className="apple-card-static p-5">
          <p className="text-xs font-medium text-[#86868B]">Average Score</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-[#1D1D1F] tabular-nums">
            {displayAverageMarks}{' '}
            <span className="text-sm font-normal text-[#86868B]">/ {effectiveTotalMarks}</span>
          </p>
          <p className="text-xs text-[#86868B] mt-0.5 tabular-nums">
            {displayAveragePercentage}% mean
          </p>
        </div>
        <div className="apple-card-static p-5">
          <p className="text-xs font-medium text-[#86868B]">Pass Rate</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-[#1D1D1F] tabular-nums">
            {statistics.passRate}%
          </p>
          <p className="text-xs text-[#86868B] mt-0.5 tabular-nums">
            {passedCount}/{displayTotalSubmissions} passed · High {displayHighestMarks} · Low{' '}
            {statistics.lowestMarks}
          </p>
        </div>
        <div className="apple-card-static p-5">
          <p className="text-xs font-medium text-[#86868B]">Pending Manual Review</p>
          <p
            className={`mt-1.5 font-display text-2xl font-bold tabular-nums ${
              statistics.pendingManualCount > 0 ? 'text-[#B25000]' : 'text-[#248A3D]'
            }`}
          >
            {statistics.pendingManualCount}
          </p>
          <p className="text-xs text-[#86868B] mt-0.5">
            {statistics.pendingManualCount > 0 ? 'Descriptive items awaiting marks' : 'All graded'}
          </p>
        </div>
        <div className="apple-card-static p-5">
          <p className="text-xs font-medium text-[#86868B]">Avg Completion Time</p>
          <p className="mt-1.5 font-display text-2xl font-bold text-[#1D1D1F] tabular-nums">
            {formatDuration(statistics.averageDurationSeconds)}
          </p>
          <p className="text-xs text-[#86868B] mt-0.5 tabular-nums">
            {submissions.length - statistics.pendingManualCount} / {submissions.length} evaluated
          </p>
        </div>
      </div>

      {/* Empty State or Analytics + Submissions */}
      {submissions.length === 0 ? (
        <div className="rounded-2xl border border-black/[0.06] bg-white px-6 py-16 text-center shadow-[0_1px_2px_rgba(0,0,0,0.04)] space-y-3">
          <p className="font-display text-base font-semibold text-[#1D1D1F]">
            No student submissions recorded yet
          </p>
          <p className="text-sm text-[#6E6E73] max-w-md mx-auto">
            Distribute the Encrypted Offline Exam (index.html) file to candidates. Synced results
            appear automatically via your Google DataBase, or import downloaded student submission
            receipts (.json) manually.
          </p>
        </div>
      ) : (
        <>
          {/* Score Distribution */}
          <div className="apple-card-static p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold text-[#1D1D1F]">
                  Score Distribution
                </h2>
                <p className="text-xs text-[#86868B] mt-0.5">
                  Candidate percentage brackets across {statistics.totalSubmissions} submission(s)
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 pt-1">
              {statistics.scoreDistribution.map((bucket) => {
                const pctWidth = Math.round((bucket.count / maxBucketCount) * 100);
                const cohortPct =
                  statistics.totalSubmissions > 0
                    ? Math.round((bucket.count / statistics.totalSubmissions) * 100)
                    : 0;
                return (
                  <div
                    key={bucket.label}
                    className="rounded-xl border border-black/[0.06] bg-[#F8FAFC] p-3 space-y-1.5"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-semibold text-[#1D1D1F]">{bucket.label}</span>
                      <span className="tabular-nums text-[#6E6E73]">
                        {bucket.count} ({cohortPct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-black/[0.06]">
                      <div
                        className="h-full rounded-full bg-[#0071E3] transition-all duration-300"
                        style={{ width: `${pctWidth}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Question-Wise Performance, Avg Time, Skipped / Wrong / Correct & Student Lists */}
          <SessionQuestionBreakdownPanel
            items={questionBreakdown.items}
            evaluatedSubmissionCount={questionBreakdown.evaluatedSubmissionCount}
            summaryOnlySubmissionCount={questionBreakdown.summaryOnlySubmissionCount}
            title="Question-Wise Performance & Timing"
            actionLabel="Review Script"
            onInspectStudent={(stu) => setSelectedSubmissionId(stu.submissionId)}
          />

          {/* Student Submissions Table */}
          <div className="apple-card-static overflow-hidden">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-black/[0.06] px-6 py-4">
              <h2 className="font-display text-base font-semibold text-[#1D1D1F]">
                Student Submissions ({filteredSubmissions.length})
              </h2>

              <div className="flex flex-wrap items-center gap-3">
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#86868B]" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search name, reg no., or email"
                    className="w-60 rounded-full border border-black/[0.1] bg-[#F5F5F7] pl-9 pr-3.5 py-1.5 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:bg-white focus:outline-none"
                  />
                </div>

                <select
                  aria-label="Sort submissions"
                  value={sortBy}
                  onChange={(e) =>
                    setSortBy(e.target.value as 'rank' | 'score_desc' | 'recent' | 'name')
                  }
                  className="rounded-full border border-black/[0.1] bg-[#F5F5F7] px-3 py-1.5 text-xs font-medium text-[#1D1D1F] focus:border-[#0071E3] focus:bg-white focus:outline-none"
                >
                  <option value="rank">Sort: Rank</option>
                  <option value="score_desc">Sort: Highest Score</option>
                  <option value="recent">Sort: Most Recent</option>
                  <option value="name">Sort: Name A–Z</option>
                </select>

                <div className="apple-segmented-container flex items-center gap-1">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'pending_manual', label: 'Pending Review' },
                      { id: 'evaluated', label: 'Evaluated' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setStatusFilter(tab.id)}
                      className={`rounded-full px-3 py-1 text-xs transition-all whitespace-nowrap shrink-0 ${
                        statusFilter === tab.id
                          ? 'apple-segmented-item-active'
                          : 'text-[#6E6E73] hover:text-[#1D1D1F] font-medium'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-black/[0.06] bg-[#F5F5F7]/70 text-xs font-semibold text-[#6E6E73]">
                  <tr>
                    <th className="px-4 py-3">Rank</th>
                    <th className="px-5 py-3">Student</th>
                    <th className="px-5 py-3">Register No.</th>
                    <th className="px-5 py-3">Submitted</th>
                    <th className="px-5 py-3 text-right">Time Spent</th>
                    <th className="px-5 py-3 text-right">Marks</th>
                    <th className="px-5 py-3 text-right">Percentage</th>
                    <th className="px-5 py-3">Evaluation</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.05]">
                  {filteredSubmissions.map((sub) => {
                    const subRank = rankBySubmissionId.get(sub.id);
                    const subMax = sub.maxMarks > 0 ? sub.maxMarks : effectiveTotalMarks;
                    return (
                      <tr key={sub.id} className="hover:bg-[#F5F5F7]/60 transition-colors">
                        <td className="px-4 py-3.5 font-mono text-xs font-semibold tabular-nums text-[#6E6E73]">
                          #{subRank ?? '—'}
                        </td>
                        <td className="px-5 py-3.5 font-medium text-[#1D1D1F]">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span>{sub.studentName}</span>
                            {sub.source === 'sheet_sync' && (
                              <span className="inline-block rounded-full bg-[#EBF9EE] px-2 py-0.5 text-[10px] font-semibold text-[#1E6F31]">
                                DataBase
                              </span>
                            )}
                            {sub.status === 'in_progress' && (
                              <span
                                title="Quiz not finished — attempted options & marks saved as official score"
                                className="inline-block rounded-full bg-[#FFF7ED] px-2 py-0.5 text-[10px] font-semibold text-[#C2410C]"
                              >
                                Partial Score
                              </span>
                            )}
                            {sub.proctoringStatus && /^malpractice/i.test(sub.proctoringStatus) && (
                              <span
                                title={sub.proctoringStatus}
                                className="inline-block rounded-full bg-[#FFECEE] px-2 py-0.5 text-[10px] font-semibold text-[#D70015]"
                              >
                                Malpractice
                              </span>
                            )}
                          </div>
                          {sub.studentEmail && (
                            <p className="text-[11px] font-normal text-[#86868B] mt-0.5">
                              {sub.studentEmail}
                            </p>
                          )}
                        </td>
                        <td className="px-5 py-3.5 font-mono text-xs text-[#6E6E73]">
                          {sub.registerNumber}
                        </td>
                        <td className="px-5 py-3.5 text-xs text-[#86868B] tabular-nums">
                          {sub.submittedAt
                            ? new Date(sub.submittedAt).toLocaleString()
                            : sub.lastSyncedAt
                              ? `Partial · ${new Date(sub.lastSyncedAt).toLocaleTimeString()}`
                              : 'Live / Partial'}
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono text-xs tabular-nums text-[#6E6E73]">
                          {formatDuration(sub.totalTimeSpentSeconds)}
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono text-xs font-semibold tabular-nums text-[#1D1D1F]">
                          {sub.totalMarksObtained} / {subMax}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <span className="font-mono text-xs font-semibold tabular-nums text-[#1D1D1F]">
                            {sub.percentage}%
                          </span>
                          <span
                            className={`ml-1.5 text-[10px] font-semibold ${
                              sub.passed ? 'text-[#248A3D]' : 'text-[#D70015]'
                            }`}
                          >
                            {sub.passed ? 'Pass' : 'Low'}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-xs">
                          {sub.evaluationStatus === 'pending_manual' ? (
                            <span className="inline-flex items-center gap-1.5 font-medium text-[#B25000]">
                              <Clock className="h-3.5 w-3.5" />
                              Pending Review
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 font-medium text-[#248A3D]">
                              <CheckCircle2 className="h-3.5 w-3.5" />
                              Evaluated
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedSubmissionId(sub.id)}
                            className="rounded-full border border-black/[0.1] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0071E3] hover:bg-[#0071E3]/[0.06] transition-colors whitespace-nowrap"
                          >
                            Review &amp; Grade
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Individual Submission Review & Manual Grading Drawer */}
      {selectedSubmission && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/30 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="review-drawer-title"
        >
          <div className="flex h-full w-full max-w-3xl flex-col bg-white/95 backdrop-blur-2xl shadow-2xl border-l border-black/[0.08]">
            <div className="flex items-start justify-between gap-4 border-b border-black/[0.06] px-6 py-5">
              <div>
                <h2 id="review-drawer-title" className="font-display text-lg font-bold text-[#1D1D1F]">
                  {selectedSubmission.studentName} ·{' '}
                  <span className="font-mono text-base font-medium text-[#6E6E73]">
                    {selectedSubmission.registerNumber}
                  </span>
                </h2>
                {(selectedSubmission.studentEmail ||
                  selectedSubmission.studentPhone ||
                  selectedSubmission.sheetRank ||
                  selectedSubmission.proctoringStatus ||
                  selectedSubmission.deviceName) && (
                  <p className="text-xs text-[#6E6E73] mt-0.5">
                    {[
                      selectedSubmission.studentEmail,
                      selectedSubmission.studentPhone,
                      selectedSubmission.sheetRank ? `DataBase Rank #${selectedSubmission.sheetRank}` : '',
                      selectedSubmission.proctoringStatus && /^malpractice/i.test(selectedSubmission.proctoringStatus)
                        ? selectedSubmission.proctoringStatus
                        : '',
                      selectedSubmission.deviceName,
                      selectedSubmission.browserName,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
                <p className="text-xs text-[#86868B] mt-1 tabular-nums">
                  Started {new Date(selectedSubmission.startedAt).toLocaleString()} · Submitted{' '}
                  {selectedSubmission.submittedAt
                    ? new Date(selectedSubmission.submittedAt).toLocaleString()
                    : '—'}{' '}
                  · Total Time {formatDuration(selectedSubmission.totalTimeSpentSeconds)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSubmissionId(null)}
                className="rounded-full p-1.5 text-[#86868B] hover:bg-black/[0.05] hover:text-[#1D1D1F]"
                aria-label="Close submission review"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex items-center justify-between border-b border-black/[0.06] bg-[#F5F5F7] px-6 py-3 text-xs">
              <div className="flex items-center gap-4">
                <span>
                  Score:{' '}
                  <strong className="font-mono text-[#1D1D1F] tabular-nums">
                    {selectedSubmission.totalMarksObtained} /{' '}
                    {selectedSubmission.maxMarks > 0
                      ? selectedSubmission.maxMarks
                      : effectiveTotalMarks}
                  </strong>
                </span>
                <span>
                  Percentage:{' '}
                  <strong className="font-mono text-[#1D1D1F] tabular-nums">
                    {selectedSubmission.percentage}%
                  </strong>
                </span>
                <span>
                  Outcome:{' '}
                  <strong
                    className={
                      selectedSubmission.passed ? 'text-[#248A3D]' : 'text-[#D70015]'
                    }
                  >
                    {selectedSubmission.passed ? 'Pass' : 'Below Pass Threshold'}
                  </strong>
                </span>
              </div>
              <span className="text-[#86868B]">
                {selectedSubmission.evaluationStatus === 'pending_manual'
                  ? 'Pending Manual Review'
                  : 'Evaluated'}
              </span>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
              {drawerQuestions.length === 0 ? (
                <div className="rounded-2xl border border-black/[0.08] bg-[#F5F5F7] p-6 text-center text-xs text-[#6E6E73]">
                  No per-question breakdown was recorded for this submission.
                </div>
              ) : (
                drawerQuestions.map((q, idx) => {
                  const qIndexZeroBased = (q.order || idx + 1) - 1;
                  const rec = getSubmissionAnswerForQuestion(
                    selectedSubmission,
                    q,
                    qIndexZeroBased
                  );
                  const gradeEntry = manualGrades[q.id] || { marksAwarded: '', evaluatorNote: '' };
                  const isManual = q.type === 'short_answer' || q.type === 'descriptive';

                  return (
                    <div key={q.id} className="rounded-2xl border border-black/[0.08] bg-white p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6E6E73]">
                        <span className="font-semibold text-[#1D1D1F]">
                          Q{q.order || idx + 1} · {q.type.replace('_', ' ')} · Max {q.marks} marks
                        </span>
                        <span className="font-mono tabular-nums">
                          Time spent: {formatDuration(rec?.timeSpentSeconds || 0)}
                        </span>
                      </div>

                      <p className="text-sm font-medium text-[#1D1D1F]">{q.prompt}</p>

                      {q.imageUrl && (
                        <img
                          src={q.imageUrl}
                          alt={q.imageName || `Question ${idx + 1}`}
                          className="max-h-40 rounded-xl border border-black/[0.08] object-contain bg-[#F5F5F7]"
                        />
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        <div className="rounded-xl bg-[#F5F5F7] p-3.5">
                          <p className="font-semibold text-[#6E6E73] mb-1">Student Response</p>
                          <p className="text-[#1D1D1F] whitespace-pre-wrap">
                            {formatAnswerDisplay(q, selectedSubmission, qIndexZeroBased)}
                          </p>
                        </div>
                        <div className="rounded-xl bg-[#EBF9EE] p-3.5">
                          <p className="font-semibold text-[#248A3D] mb-1">
                            {isManual ? 'Reference / Rubric' : 'Correct Answer'}
                          </p>
                          <p className="text-[#164E23] whitespace-pre-wrap">
                            {formatCorrectDisplay(q)}
                          </p>
                        </div>
                      </div>

                      {q.explanation && (
                        <p className="text-xs text-[#6E6E73]">
                          <strong className="text-[#1D1D1F]">Explanation:</strong> {q.explanation}
                        </p>
                      )}

                      <div className="flex flex-wrap items-end justify-between gap-4 border-t border-black/[0.06] pt-3">
                        <div className="flex items-center gap-3">
                          <label className="text-xs font-semibold text-[#1D1D1F]">
                            Marks Awarded (Max {q.marks}):
                            <input
                              type="number"
                              min={-Math.abs(q.negativeMarks || 0)}
                              max={q.marks}
                              step={0.5}
                              value={gradeEntry.marksAwarded}
                              onChange={(e) =>
                                setManualGrades((prev) => ({
                                  ...prev,
                                  [q.id]: { ...gradeEntry, marksAwarded: e.target.value },
                                }))
                              }
                              placeholder={rec?.evaluationState === 'pending_manual' ? 'Pending' : '0'}
                              className="ml-2 w-24 rounded-xl border border-black/[0.12] bg-white px-2.5 py-1.5 font-mono text-xs tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                            />
                          </label>
                          <span className="text-xs text-[#86868B]">
                            {rec?.evaluationState === 'auto_correct'
                              ? 'Auto-graded: Correct'
                              : rec?.evaluationState === 'auto_incorrect'
                                ? 'Auto-graded: Incorrect'
                                : rec?.evaluationState === 'manual_graded'
                                  ? 'Manually evaluated'
                                  : rec?.evaluationState === 'pending_manual'
                                    ? 'Needs manual grading'
                                    : 'Unanswered'}
                          </span>
                        </div>

                        <input
                          type="text"
                          value={gradeEntry.evaluatorNote}
                          onChange={(e) =>
                            setManualGrades((prev) => ({
                              ...prev,
                              [q.id]: { ...gradeEntry, evaluatorNote: e.target.value },
                            }))
                          }
                          placeholder="Optional evaluator note..."
                          className="flex-1 min-w-[200px] rounded-xl border border-black/[0.1] bg-white px-3 py-1.5 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                        />
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-black/[0.06] bg-[#FBFBFD] px-6 py-4">
              <button
                type="button"
                onClick={() => setSelectedSubmissionId(null)}
                className="rounded-full border border-black/[0.12] bg-white px-4 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
              >
                Close
              </button>
              <button
                type="button"
                onClick={handleSaveManualGrades}
                disabled={isSavingEvaluation}
                className="inline-flex items-center gap-2 rounded-full bg-[#0071E3] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0077ED] transition-all active:scale-[0.985] disabled:opacity-60"
              >
                {isSavingEvaluation && <Loader2 className="h-4 w-4 animate-spin" />}
                Save Evaluation
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
