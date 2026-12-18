import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  FileText,
  GitBranch,
  Layers,
  Loader2,
  Plus,
  Radio,
  Search,
  Settings2,
  ShieldCheck,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { adminApi, type AdminExamSummary } from '../../../services/api';
import {
  buildSubSheetName,
  ensureDepartmentSubSheet,
  generateTestCode,
  saveDepartmentSheetConfig,
  syncExamToDriveAndLogbook,
  syncRosterToGoogleSheet,
} from '../../../services/integrations/googleSheetsService';
import type {
  AllowedStudent,
  Exam,
  Question,
  SessionMode,
} from '../../../types';
import { GeoSecurityCard } from './GeoSecurityCard';
import { PaperQuestionComposer } from './PaperQuestionComposer';
import { PasscodeSecurityCard } from './PasscodeSecurityCard';
import { StudentRosterManager } from '../../students/components/StudentRosterManager';

export type CreateWorkflowKind = 'paper' | 'exam';
export type ExamPaperSourceKind = 'existing' | 'new';

interface SlotDraft {
  id: string;
  slotName: string;
  testCode: string;
  examDate: string;
  windowStart: string;
  windowEnd: string;
  timeLockEnabled: boolean;
  customSubSheetName: string;
}

export interface CreateAssessmentResult {
  primaryExam: Exam;
  createdPaper?: Exam;
  createdSessions: Exam[];
  statusMessage?: string;
  errorMessage?: string;
  openLiveQuizId?: string;
}

export interface CreateAssessmentModalProps {
  isOpen: boolean;
  initialFlow: CreateWorkflowKind;
  initialExamMode?: SessionMode;
  initialSelectedPaperId?: string;
  existingPapers: AdminExamSummary[];
  existingExamsCount: number;
  departmentName: string;
  facultyIdValue: string;
  facultyName: string;
  deptSpreadsheetId: string;
  deptScriptUrl: string;
  deptDeploymentId: string;
  onChangeDeptConfig: (cfg: {
    spreadsheetId: string;
    scriptUrl: string;
    deploymentId: string;
  }) => void;
  onSaveDepartmentConfig: () => void;
  onClose: () => void;
  onCreated: (result: CreateAssessmentResult) => Promise<void> | void;
}

function makeDefaultSlot(index: number, mode: SessionMode, baseCode: string): SlotDraft {
  const today = new Date().toISOString().slice(0, 10);
  const cleanBase = baseCode.trim() || 'TIQ';
  const suffix = mode === 'live_quiz' ? `LQ${index}` : `S${index}`;
  const slotName =
    mode === 'live_quiz'
      ? index === 1
        ? 'Live Quiz'
        : `Live Quiz ${index}`
      : `Slot ${index}`;
  const startHours = 9 + ((index - 1) * 3) % 10;
  const endHours = Math.min(23, startHours + 2);
  return {
    id: crypto.randomUUID(),
    slotName,
    testCode: `${cleanBase}-${suffix}`,
    examDate: today,
    windowStart: `${String(startHours).padStart(2, '0')}:00`,
    windowEnd: `${String(endHours).padStart(2, '0')}:00`,
    timeLockEnabled: true,
    customSubSheetName: '',
  };
}

export const CreateAssessmentModal: React.FC<CreateAssessmentModalProps> = ({
  isOpen,
  initialFlow,
  initialExamMode = 'exam',
  initialSelectedPaperId,
  existingPapers,
  existingExamsCount,
  departmentName,
  facultyIdValue,
  facultyName,
  deptSpreadsheetId,
  deptScriptUrl,
  deptDeploymentId,
  onChangeDeptConfig,
  onSaveDepartmentConfig,
  onClose,
  onCreated,
}) => {
  const [flow, setFlow] = useState<CreateWorkflowKind>(initialFlow);
  const [examMode, setExamMode] = useState<SessionMode>(initialExamMode);
  const [paperSource, setPaperSource] = useState<ExamPaperSourceKind>(() =>
    initialSelectedPaperId || existingPapers.length > 0 ? 'existing' : 'new'
  );

  // Local list of papers so "Save Paper & Schedule Exam" immediately makes the new paper selectable
  const [sessionCreatedPapers, setSessionCreatedPapers] = useState<Exam[]>([]);

  // Existing Paper selection state
  const [selectedPaperId, setSelectedPaperId] = useState<string>(initialSelectedPaperId || '');
  const [paperSearchQuery, setPaperSearchQuery] = useState('');

  // Paper authoring fields (used in Create Paper OR Create New Paper Together)
  const [paperTitle, setPaperTitle] = useState('');
  const [paperTestCode, setPaperTestCode] = useState(() => generateTestCode(existingExamsCount));
  const [paperSubject, setPaperSubject] = useState('');
  const [paperDescription, setPaperDescription] = useState('');
  const [paperInstructions, setPaperInstructions] = useState(
    'Read each question carefully. Your answers auto-save periodically. Click Submit when finished.'
  );
  const [durationMinutes, setDurationMinutes] = useState(30);
  const [passingPercentage, setPassingPercentage] = useState(40);
  const [shuffleQuestions, setShuffleQuestions] = useState(true);
  const [randomizeOptions, setRandomizeOptions] = useState(true);
  const [randomLimitEnabled, setRandomLimitEnabled] = useState(false);
  const [randomQuestionLimit, setRandomQuestionLimit] = useState(25);
  const [showTopicToStudent, setShowTopicToStudent] = useState(true);
  const [showResultToStudent, setShowResultToStudent] = useState(true);
  const [paperQuestions, setPaperQuestions] = useState<Question[]>([]);

  // Examination-specific fields
  const [customExamTitle, setCustomExamTitle] = useState('');
  const [slots, setSlots] = useState<SlotDraft[]>(() => [
    makeDefaultSlot(1, initialExamMode, generateTestCode(existingExamsCount)),
  ]);
  const [geoLockEnabled, setGeoLockEnabled] = useState(false);
  const [geoLatitude, setGeoLatitude] = useState<number | undefined>(undefined);
  const [geoLongitude, setGeoLongitude] = useState<number | undefined>(undefined);
  const [geoRadiusMeters, setGeoRadiusMeters] = useState(200);
  const [passcodeLockEnabled, setPasscodeLockEnabled] = useState(false);
  const [examPasscode, setExamPasscode] = useState('');
  const [allowedStudents, setAllowedStudents] = useState<AllowedStudent[]>([]);

  const [showSheetSettings, setShowSheetSettings] = useState(false);
  const [showPaperInstructions, setShowPaperInstructions] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitStepNote, setSubmitStepNote] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const availablePapers = useMemo(() => {
    const merged = new Map<string, Exam>();
    for (const p of sessionCreatedPapers) merged.set(p.id, p);
    for (const p of existingPapers) {
      if (!merged.has(p.id)) merged.set(p.id, p);
    }
    return Array.from(merged.values());
  }, [existingPapers, sessionCreatedPapers]);

  // Reset modal state whenever opened
  useEffect(() => {
    if (!isOpen) return;
    const baseCode = generateTestCode(existingExamsCount);
    setFlow(initialFlow);
    setExamMode(initialExamMode);
    setSessionCreatedPapers([]);
    const hasPapers = existingPapers.length > 0;
    const preferredPaperId =
      initialSelectedPaperId && existingPapers.some((p) => p.id === initialSelectedPaperId)
        ? initialSelectedPaperId
        : existingPapers[0]?.id || '';
    setPaperSource(initialSelectedPaperId || hasPapers ? 'existing' : 'new');
    setSelectedPaperId(preferredPaperId);
    setPaperSearchQuery('');

    setPaperTitle('');
    setPaperTestCode(baseCode);
    setPaperSubject('');
    setPaperDescription('');
    setPaperInstructions(
      'Read each question carefully. Your answers auto-save periodically. Click Submit when finished.'
    );
    setDurationMinutes(30);
    setPassingPercentage(40);
    setShuffleQuestions(true);
    setRandomizeOptions(true);
    setRandomLimitEnabled(false);
    setRandomQuestionLimit(25);
    setShowTopicToStudent(true);
    setShowResultToStudent(true);
    setPaperQuestions([]);

    setCustomExamTitle('');
    const slotBaseCode =
      (initialSelectedPaperId || hasPapers) && preferredPaperId
        ? existingPapers.find((p) => p.id === preferredPaperId)?.testCode || baseCode
        : baseCode;
    setSlots([makeDefaultSlot(1, initialExamMode, slotBaseCode)]);
    setGeoLockEnabled(false);
    setGeoLatitude(undefined);
    setGeoLongitude(undefined);
    setGeoRadiusMeters(200);
    setPasscodeLockEnabled(false);
    setExamPasscode('');
    setAllowedStudents([]);
    setShowSheetSettings(false);
    setShowPaperInstructions(false);
    setFormError(null);
    setSubmitStepNote(null);
  }, [isOpen, initialFlow, initialExamMode, initialSelectedPaperId, existingExamsCount, existingPapers]);

  const selectedPaper = useMemo(
    () => availablePapers.find((p) => p.id === selectedPaperId) || null,
    [availablePapers, selectedPaperId]
  );

  // When selecting an existing Master Paper in Exam flow, sync suggested duration/pass/randomLimit & slot codes
  useEffect(() => {
    if (!isOpen || flow !== 'exam' || paperSource !== 'existing' || !selectedPaper) return;
    setDurationMinutes(selectedPaper.durationMinutes || 30);
    setPassingPercentage(selectedPaper.passingPercentage ?? 40);
    const hasLimit = Boolean(
      selectedPaper.randomQuestionLimit && selectedPaper.randomQuestionLimit >= 1
    );
    setRandomLimitEnabled(hasLimit);
    setRandomQuestionLimit(
      hasLimit
        ? Math.floor(selectedPaper.randomQuestionLimit!)
        : selectedPaper.questions.length > 0
          ? Math.min(25, selectedPaper.questions.length)
          : 25
    );
    const baseCode = (selectedPaper.testCode || 'TIQ').trim();
    const suffix = examMode === 'live_quiz' ? 'LQ' : 'S';
    setSlots((prev) =>
      prev.map((sl, idx) => ({
        ...sl,
        testCode: `${baseCode}-${suffix}${idx + 1}`,
      }))
    );
  }, [isOpen, flow, paperSource, selectedPaperId, selectedPaper, examMode]);

  // Update slot test codes & names when switching between Standard Exam and Live Quiz
  const handleSwitchExamMode = (nextMode: SessionMode) => {
    setExamMode(nextMode);
    const baseCode =
      paperSource === 'existing' && selectedPaper
        ? (selectedPaper.testCode || 'TIQ').trim()
        : (paperTestCode || 'TIQ').trim();
    const suffix = nextMode === 'live_quiz' ? 'LQ' : 'S';
    setSlots((prev) =>
      prev.map((sl, idx) => {
        const defaultName =
          nextMode === 'live_quiz'
            ? idx === 0
              ? 'Live Quiz'
              : `Live Quiz ${idx + 1}`
            : `Slot ${idx + 1}`;
        const looksDefaultName =
          /^Slot \d+$/i.test(sl.slotName.trim()) || /^Live Quiz( \d+)?$/i.test(sl.slotName.trim());
        return {
          ...sl,
          slotName: looksDefaultName ? defaultName : sl.slotName,
          testCode: `${baseCode}-${suffix}${idx + 1}`,
        };
      })
    );
  };

  const filteredPapers = useMemo(() => {
    const q = paperSearchQuery.trim().toLowerCase();
    if (!q) return availablePapers;
    return availablePapers.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        (p.testCode || '').toLowerCase().includes(q) ||
        (p.subject || '').toLowerCase().includes(q)
    );
  }, [availablePapers, paperSearchQuery]);

  if (!isOpen) return null;

  const totalPaperMarks = Number(
    paperQuestions
      .reduce((sum, q) => sum + (Number.isFinite(q.marks) ? Math.max(0, q.marks) : 0), 0)
      .toFixed(2)
  );

  const handleAddSlot = () => {
    const baseCode =
      paperSource === 'existing' && selectedPaper
        ? (selectedPaper.testCode || 'TIQ').trim()
        : (paperTestCode || 'TIQ').trim();
    setSlots((prev) => [...prev, makeDefaultSlot(prev.length + 1, examMode, baseCode)]);
  };

  const handleRemoveSlot = (id: string) => {
    setSlots((prev) => (prev.length > 1 ? prev.filter((s) => s.id !== id) : prev));
  };

  const updateSlot = (id: string, patch: Partial<SlotDraft>) => {
    setSlots((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const getSlotPreviewSubSheet = (slot: SlotDraft): string => {
    if (slot.customSubSheetName.trim()) return slot.customSubSheetName.trim();
    const effectiveTitle =
      customExamTitle.trim() ||
      (paperSource === 'existing' ? selectedPaper?.title : paperTitle.trim()) ||
      'Examination';
    return buildSubSheetName({
      examTitle: effectiveTitle,
      slotName: slot.slotName.trim() || 'Slot 1',
      examDate: slot.examDate,
      windowStart: slot.windowStart,
      windowEnd: slot.windowEnd,
      facultyId: facultyIdValue,
    });
  };

  const createCleanMasterPaper = async (): Promise<{
    paper: Exam;
    syncOk: boolean;
    syncMsg: string;
  }> => {
    const resolvedTestCode = paperTestCode.trim() || generateTestCode(existingExamsCount);
    const resolvedRandomLimit = randomLimitEnabled
      ? Math.max(1, Math.floor(Number(randomQuestionLimit) || 1))
      : undefined;

    const { exam: createdPaper } = await adminApi.createExam({
      testCode: resolvedTestCode,
      title: paperTitle.trim(),
      subject: paperSubject.trim() || 'General Assessment',
      description: paperDescription.trim(),
      instructions: paperInstructions.trim(),
      durationMinutes: Math.max(1, Number(durationMinutes) || 30),
      passingPercentage: Math.min(100, Math.max(0, Number(passingPercentage) ?? 40)),
      distributionType: 'html',
      sessionMode: 'exam',
      paperRole: 'paper',
      shuffleQuestions: resolvedRandomLimit ? true : shuffleQuestions,
      randomizeOptions,
      randomQuestionLimit: resolvedRandomLimit,
      showTopicToStudent,
      showResultToStudent,
      questions: paperQuestions,
      department: departmentName,
      facultyId: facultyIdValue,
      subSheetName: undefined,
      spreadsheetId: deptSpreadsheetId.trim(),
      scriptUrl: deptScriptUrl.trim(),
      deploymentId: deptDeploymentId.trim(),
      timeLockEnabled: true,
      geoLockEnabled: false,
      passcodeLockEnabled: false,
      allowedStudents: [],
    });

    const logbookSync = await syncExamToDriveAndLogbook(createdPaper);
    const { exam: finalPaper } = await adminApi.updateExam(createdPaper.id, {
      subSheetName: undefined,
      subSheetSyncStatus: logbookSync.ok ? 'created' : 'error',
      subSheetSyncMessage: logbookSync.message,
      ...(logbookSync.ok
        ? {
            driveFolderId: logbookSync.driveFolderId,
            driveFolderUrl: logbookSync.driveFolderUrl,
            googleDocName: logbookSync.googleDocName,
            googleDocId: logbookSync.googleDocId,
            googleDocUrl: logbookSync.googleDocUrl,
            configFileId: logbookSync.configFileId,
            questionsSyncedAt: new Date().toISOString(),
            logbookSyncedAt: logbookSync.logbookSyncedAt,
          }
        : {}),
    });

    return {
      paper: finalPaper,
      syncOk: logbookSync.ok,
      syncMsg: logbookSync.message,
    };
  };

  const syncCreatedSessionSlot = async (
    createdSlot: Exam,
    slotDraft: SlotDraft
  ): Promise<{ finalSlot: Exam; syncOk: boolean; syncMsg: string; rosterNote: string }> => {
    const driveRes = await syncExamToDriveAndLogbook(createdSlot);
    let resolvedTab = driveRes.tabName || createdSlot.subSheetName;
    let syncOk = driveRes.ok;
    let syncMsg = driveRes.message;
    let rosterNote = '';
    let syncStatus: 'created' | 'pending' | 'error' = driveRes.ok ? 'created' : 'error';

    if (driveRes.ok) {
      if (driveRes.subSheetSynced === undefined && allowedStudents.length > 0) {
        const rosterRes = await syncRosterToGoogleSheet({
          ...createdSlot,
          subSheetName: resolvedTab,
        });
        if (rosterRes.ok) {
          rosterNote = ` · Pre-populated ${allowedStudents.length} student(s) in "${resolvedTab}"`;
        } else {
          rosterNote = ` · Roster sync pending (${rosterRes.message})`;
        }
      } else if (allowedStudents.length > 0) {
        rosterNote = ` · Pre-populated ${allowedStudents.length} student(s) in "${resolvedTab}"`;
      }
    } else {
      const fallbackSubSheet = await ensureDepartmentSubSheet({
        department: departmentName,
        spreadsheetId: deptSpreadsheetId.trim(),
        scriptUrl: deptScriptUrl.trim(),
        examTitle: createdSlot.title,
        slotName: createdSlot.slotName,
        examDate: slotDraft.examDate,
        windowStart: slotDraft.windowStart,
        windowEnd: slotDraft.windowEnd,
        facultyId: facultyIdValue,
        subSheetName: createdSlot.subSheetName || '',
        testCode: createdSlot.testCode,
      });
      resolvedTab = fallbackSubSheet.subSheetName;
      if (fallbackSubSheet.status === 'created') {
        syncStatus = 'created';
        syncOk = true;
        if (allowedStudents.length > 0) {
          const rRes = await syncRosterToGoogleSheet({
            ...createdSlot,
            subSheetName: resolvedTab,
          });
          if (rRes.ok) {
            rosterNote = ` · Pre-populated ${allowedStudents.length} student(s)`;
          }
        }
        syncMsg = `${fallbackSubSheet.message}${rosterNote}`;
      } else {
        syncStatus = 'error';
        syncOk = false;
        syncMsg = `${fallbackSubSheet.message} (${driveRes.message})`;
      }
    }

    const { exam: finalSlot } = await adminApi.updateExam(createdSlot.id, {
      subSheetName: resolvedTab,
      subSheetSyncStatus: syncStatus,
      subSheetSyncMessage: syncMsg,
      ...(driveRes.ok
        ? {
            driveFolderId: driveRes.driveFolderId || createdSlot.driveFolderId,
            driveFolderUrl: driveRes.driveFolderUrl || createdSlot.driveFolderUrl,
            googleDocName: driveRes.googleDocName || createdSlot.googleDocName,
            googleDocId: driveRes.googleDocId || createdSlot.googleDocId,
            googleDocUrl: driveRes.googleDocUrl || createdSlot.googleDocUrl,
            configFileId: driveRes.configFileId || createdSlot.configFileId,
            logbookSyncedAt: driveRes.logbookSyncedAt || new Date().toISOString(),
            questionsSyncedAt: new Date().toISOString(),
          }
        : {}),
    });

    return { finalSlot, syncOk, syncMsg, rosterNote };
  };

  const validateBeforeSubmit = (targetFlow: CreateWorkflowKind): boolean => {
    setFormError(null);
    if (targetFlow === 'paper' || paperSource === 'new') {
      if (!paperTitle.trim()) {
        setFormError('Please enter a Question Paper Title.');
        return false;
      }
      if (!paperTestCode.trim()) {
        setFormError('Please enter a Paper Test Code.');
        return false;
      }
    }
    if (targetFlow === 'exam') {
      if (paperSource === 'existing' && !selectedPaper) {
        setFormError('Please choose an existing Master Paper or switch to "Create New Paper Together".');
        return false;
      }
      for (let i = 0; i < slots.length; i += 1) {
        const sl = slots[i];
        if (!sl.slotName.trim()) {
          setFormError(`Please enter a Slot / Session Name for Slot ${i + 1}.`);
          return false;
        }
        if (sl.timeLockEnabled && (!sl.examDate || !sl.windowStart || !sl.windowEnd)) {
          setFormError(`Please enter Date, Start Time, and End Time for "${sl.slotName}".`);
          return false;
        }
      }
      if (geoLockEnabled) {
        const validLat =
          typeof geoLatitude === 'number' &&
          Number.isFinite(geoLatitude) &&
          geoLatitude >= -90 &&
          geoLatitude <= 90;
        const validLon =
          typeof geoLongitude === 'number' &&
          Number.isFinite(geoLongitude) &&
          geoLongitude >= -180 &&
          geoLongitude <= 180;
        if (!validLat || !validLon) {
          setFormError(
            'Location Lock is enabled. Please click "Detect Current Location" or enter valid Latitude and Longitude.'
          );
          return false;
        }
      }
      if (passcodeLockEnabled && examPasscode.trim().length < 4) {
        setFormError(
          'Passcode Lock is enabled. Please enter or generate a faculty passcode of at least 4 characters.'
        );
        return false;
      }
    }
    return true;
  };

  const persistDepartmentConfigIfNeeded = () => {
    saveDepartmentSheetConfig({
      department: departmentName,
      spreadsheetId: deptSpreadsheetId,
      deploymentId: deptDeploymentId,
      scriptUrl: deptScriptUrl,
    });
  };

  const handleSavePaperAndScheduleExam = async () => {
    if (!validateBeforeSubmit('paper')) return;
    setIsSubmitting(true);
    setSubmitStepNote('Saving Master Question Paper...');
    try {
      persistDepartmentConfigIfNeeded();
      const { paper } = await createCleanMasterPaper();
      setSessionCreatedPapers((prev) => [paper, ...prev]);
      setSelectedPaperId(paper.id);
      setPaperSource('existing');
      setFlow('exam');
      setSubmitStepNote(null);
      setFormError(null);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save Question Paper.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateBeforeSubmit(flow)) return;

    setIsSubmitting(true);
    setFormError(null);
    try {
      persistDepartmentConfigIfNeeded();

      if (flow === 'paper') {
        setSubmitStepNote('Creating Master Question Paper & syncing Drive Doc...');
        const { paper, syncOk, syncMsg } = await createCleanMasterPaper();
        await onCreated({
          primaryExam: paper,
          createdPaper: paper,
          createdSessions: [],
          statusMessage: syncOk
            ? `Question Paper "${paper.title}" (${paper.testCode}) saved cleanly (${paper.questions.length} Qs) & synced to MCQstore Drive Doc.`
            : undefined,
          errorMessage: !syncOk
            ? `Saved Paper "${paper.title}" locally, but Google DataBase sync failed: ${syncMsg}`
            : undefined,
        });
        return;
      }

      // flow === 'exam'
      let targetPaper: Exam;
      let newlyCreatedPaper: Exam | undefined;

      if (paperSource === 'new') {
        setSubmitStepNote('Step 1/2: Creating Master Question Paper...');
        const created = await createCleanMasterPaper();
        targetPaper = created.paper;
        newlyCreatedPaper = created.paper;
      } else {
        targetPaper = selectedPaper!;
      }

      const resolvedRandomLimit = randomLimitEnabled
        ? Math.max(1, Math.floor(Number(randomQuestionLimit) || 1))
        : undefined;

      const createdSessions: Exam[] = [];
      const warnings: string[] = [];
      let totalRosterNote = '';

      for (let i = 0; i < slots.length; i += 1) {
        const sl = slots[i];
        setSubmitStepNote(
          paperSource === 'new'
            ? `Step 2/2: Creating ${examMode === 'live_quiz' ? 'Live Quiz' : 'Exam'} Slot ${i + 1} of ${slots.length}...`
            : `Creating ${examMode === 'live_quiz' ? 'Live Quiz' : 'Exam'} Slot ${i + 1} of ${slots.length}...`
        );

        const resolvedSessionTitle = customExamTitle.trim()
          ? slots.length > 1
            ? `${customExamTitle.trim()} · ${sl.slotName.trim()}`
            : customExamTitle.trim()
          : undefined;

        const { exam: createdSlot } = await adminApi.createSlotFromPaper(targetPaper.id, {
          slotName: sl.slotName.trim(),
          sessionName: resolvedSessionTitle,
          sessionMode: examMode,
          testCode: sl.testCode.trim() || `${targetPaper.testCode || 'TIQ'}-S${i + 1}`,
          examDate: sl.examDate,
          windowStart: sl.windowStart,
          windowEnd: sl.windowEnd,
          durationMinutes: Math.max(1, Number(durationMinutes) || targetPaper.durationMinutes || 30),
          passingPercentage: Math.min(100, Math.max(0, Number(passingPercentage) ?? 40)),
          randomQuestionLimit: resolvedRandomLimit,
          timeLockEnabled: sl.timeLockEnabled,
          geoLockEnabled,
          geoLatitude: geoLockEnabled ? geoLatitude : undefined,
          geoLongitude: geoLockEnabled ? geoLongitude : undefined,
          geoRadiusMeters: geoLockEnabled ? geoRadiusMeters : 200,
          passcodeLockEnabled,
          examPasscode: passcodeLockEnabled ? examPasscode.trim() : undefined,
          allowedStudents,
          department: departmentName,
          facultyId: facultyIdValue,
          facultyName,
          customSubSheetName: sl.customSubSheetName.trim() || undefined,
        });

        const synced = await syncCreatedSessionSlot(createdSlot, sl);
        createdSessions.push(synced.finalSlot);
        if (!synced.syncOk) {
          warnings.push(`${sl.slotName}: ${synced.syncMsg}`);
        }
        if (synced.rosterNote) {
          totalRosterNote = synced.rosterNote;
        }
      }

      const primary = createdSessions[0] || targetPaper;
      const modeLabel = examMode === 'live_quiz' ? 'Live Quiz' : 'Examination';
      const summaryParts: string[] = [];
      if (newlyCreatedPaper) {
        summaryParts.push(
          `Created Master Paper "${newlyCreatedPaper.title}" (${newlyCreatedPaper.testCode})`
        );
      }
      summaryParts.push(
        `${createdSessions.length} ${modeLabel} slot${createdSessions.length === 1 ? '' : 's'} ready${
          primary.subSheetName ? ` (Tab: "${primary.subSheetName}")` : ''
        }${totalRosterNote}`
      );

      await onCreated({
        primaryExam: primary,
        createdPaper: newlyCreatedPaper,
        createdSessions,
        statusMessage: warnings.length === 0 ? summaryParts.join(' + ') : undefined,
        errorMessage:
          warnings.length > 0
            ? `Created ${createdSessions.length} ${modeLabel} session(s) locally, but Google DataBase sync reported: ${warnings.join('; ')}`
            : undefined,
      });
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to complete creation. Please review your fields.'
      );
    } finally {
      setIsSubmitting(false);
      setSubmitStepNote(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-assessment-modal-title"
    >
      <div className="flex max-h-[93vh] w-full max-w-5xl flex-col rounded-2xl border border-black/[0.08] bg-white/95 backdrop-blur-2xl shadow-[0_24px_64px_rgba(0,0,0,0.2)] overflow-hidden">
        {/* Top Modal Header with Clear Paper vs Examination Mode Switch */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-black/[0.08] bg-white px-6 py-4 shrink-0">
          <div className="min-w-0">
            <h2
              id="create-assessment-modal-title"
              className="font-display text-base font-bold text-[#1D1D1F]"
            >
              {flow === 'paper'
                ? 'Create Question Paper'
                : examMode === 'live_quiz'
                  ? 'Create Live Quiz Examination'
                  : 'Create Examination'}
            </h2>
            <p className="text-xs text-[#6E6E73] mt-0.5">
              {flow === 'paper'
                ? 'Questions, options, question type, marks & paper rules only — reusable across any exam or quiz.'
                : 'Schedule slots, mode (Exam or Live Quiz), location & passcode locks, student roster, and linked paper.'}
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div className="inline-flex rounded-xl border border-black/[0.08] bg-[#F5F5F7] p-1 text-xs">
              <button
                type="button"
                onClick={() => {
                  setFlow('paper');
                  setFormError(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  flow === 'paper'
                    ? 'bg-[#1D1D1F] text-white shadow-sm'
                    : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                }`}
              >
                <FileText className="h-3.5 w-3.5" />
                Create Paper
              </button>
              <button
                type="button"
                onClick={() => {
                  setFlow('exam');
                  setFormError(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 font-semibold transition-all whitespace-nowrap cursor-pointer ${
                  flow === 'exam'
                    ? 'bg-[#0071E3] text-white shadow-sm'
                    : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                }`}
              >
                <Layers className="h-3.5 w-3.5" />
                Create Exam
              </button>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-full p-1.5 text-[#86868B] hover:bg-black/[0.06] hover:text-[#1D1D1F] cursor-pointer"
              aria-label="Close creation modal"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {formError && (
            <div
              role="alert"
              className="rounded-xl border border-[#D70015]/25 bg-[#FFECEE] px-4 py-3 text-xs font-medium text-[#D70015]"
            >
              {formError}
            </div>
          )}

          {/* =============================================================== */}
          {/* FLOW A: CREATE QUESTION PAPER ONLY                              */}
          {/* =============================================================== */}
          {flow === 'paper' && (
            <div className="space-y-6">
              {/* Paper Identity & Basic Rules */}
              <div className="rounded-2xl border border-black/[0.08] bg-[#FBFBFD] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-[#0071E3]" />
                    <h3 className="font-display text-sm font-semibold text-[#1D1D1F]">
                      Paper Settings &amp; Question Rules
                    </h3>
                  </div>
                  <div className="flex items-center gap-3 text-xs">
                    <button
                      type="button"
                      onClick={() => setShowPaperInstructions((v) => !v)}
                      className="font-semibold text-[#0071E3] hover:underline cursor-pointer"
                    >
                      {showPaperInstructions ? 'Hide Instructions' : 'Edit Instructions & Notes'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowSheetSettings((v) => !v)}
                      className="inline-flex items-center gap-1 font-semibold text-[#6E6E73] hover:text-[#1D1D1F] cursor-pointer"
                    >
                      <Settings2 className="h-3.5 w-3.5" />
                      {showSheetSettings ? 'Hide Drive / DataBase' : 'Drive / DataBase'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
                  <div className="md:col-span-5">
                    <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                      Paper Title *
                    </label>
                    <input
                      type="text"
                      required
                      value={paperTitle}
                      onChange={(e) => setPaperTitle(e.target.value)}
                      placeholder="e.g., Operating Systems Mid-Term Question Bank"
                      className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                      Paper Code *
                    </label>
                    <input
                      type="text"
                      required
                      value={paperTestCode}
                      onChange={(e) => setPaperTestCode(e.target.value)}
                      placeholder="TIQ-2026-001"
                      className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 font-mono text-xs font-semibold text-[#0071E3] focus:border-[#0071E3] focus:outline-none"
                    />
                  </div>
                  <div className="md:col-span-3">
                    <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                      Subject / Course
                    </label>
                    <input
                      type="text"
                      value={paperSubject}
                      onChange={(e) => setPaperSubject(e.target.value)}
                      placeholder="e.g., CS-301"
                      className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                    />
                  </div>
                  <div className="md:col-span-1">
                    <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                      Min
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={durationMinutes}
                      onChange={(e) =>
                        setDurationMinutes(Math.max(1, Number(e.target.value) || 30))
                      }
                      className="w-full rounded-xl border border-black/[0.12] bg-white px-2.5 py-2 text-sm tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                    />
                  </div>
                  <div className="md:col-span-1">
                    <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                      Pass %
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={passingPercentage}
                      onChange={(e) =>
                        setPassingPercentage(
                          Math.min(100, Math.max(0, Number(e.target.value) || 0))
                        )
                      }
                      className="w-full rounded-xl border border-black/[0.12] bg-white px-2.5 py-2 text-sm tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                    />
                  </div>
                </div>

                {showPaperInstructions && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-1">
                    <div>
                      <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                        Paper Description
                      </label>
                      <textarea
                        rows={2}
                        value={paperDescription}
                        onChange={(e) => setPaperDescription(e.target.value)}
                        placeholder="Syllabus scope or internal paper notes..."
                        className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                        Candidate Instructions
                      </label>
                      <textarea
                        rows={2}
                        value={paperInstructions}
                        onChange={(e) => setPaperInstructions(e.target.value)}
                        className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                      />
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5 pt-1 text-xs">
                  <label className="inline-flex items-center gap-2 font-medium text-[#1D1D1F] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={randomLimitEnabled ? true : shuffleQuestions}
                      disabled={randomLimitEnabled}
                      onChange={(e) => setShuffleQuestions(e.target.checked)}
                      className="h-4 w-4 rounded border-black/20 text-[#0071E3] disabled:opacity-60"
                    />
                    Randomize Question Order
                  </label>
                  <label className="inline-flex items-center gap-2 font-medium text-[#1D1D1F] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={randomizeOptions}
                      onChange={(e) => setRandomizeOptions(e.target.checked)}
                      className="h-4 w-4 rounded border-black/20 text-[#0071E3]"
                    />
                    Randomize Option Order
                  </label>
                  <label className="inline-flex items-center gap-2 font-medium text-[#1D1D1F] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={randomLimitEnabled}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setRandomLimitEnabled(checked);
                        if (checked) setShuffleQuestions(true);
                      }}
                      className="h-4 w-4 rounded border-black/20 text-[#0071E3]"
                    />
                    Random Question Limit
                  </label>
                  {randomLimitEnabled && (
                    <div className="inline-flex items-center gap-1.5">
                      <input
                        type="number"
                        min={1}
                        value={randomQuestionLimit}
                        onChange={(e) =>
                          setRandomQuestionLimit(
                            Math.max(1, Math.floor(Number(e.target.value) || 1))
                          )
                        }
                        className="w-20 rounded-lg border border-black/[0.15] bg-white px-2 py-1 text-xs font-semibold tabular-nums text-[#0071E3]"
                      />
                      <span className="text-[11px] text-[#6E6E73]">Qs/student</span>
                    </div>
                  )}
                  <label className="inline-flex items-center gap-2 font-medium text-[#1D1D1F] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showTopicToStudent}
                      onChange={(e) => setShowTopicToStudent(e.target.checked)}
                      className="h-4 w-4 rounded border-black/20 text-[#0071E3]"
                    />
                    Show Question Type
                  </label>
                  <label className="inline-flex items-center gap-2 font-medium text-[#1D1D1F] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showResultToStudent}
                      onChange={(e) => setShowResultToStudent(e.target.checked)}
                      className="h-4 w-4 rounded border-black/20 text-[#0071E3]"
                    />
                    Show Score After Submit
                  </label>
                </div>

                {showSheetSettings && (
                  <div className="border-t border-black/[0.08] pt-3 space-y-3">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                          Department DataBase ID ({departmentName})
                        </label>
                        <input
                          type="text"
                          value={deptSpreadsheetId}
                          onChange={(e) =>
                            onChangeDeptConfig({
                              spreadsheetId: e.target.value,
                              scriptUrl: deptScriptUrl,
                              deploymentId: deptDeploymentId,
                            })
                          }
                          className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 font-mono text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                          Deployment ID
                        </label>
                        <input
                          type="text"
                          value={deptDeploymentId}
                          onChange={(e) =>
                            onChangeDeptConfig({
                              spreadsheetId: deptSpreadsheetId,
                              scriptUrl: deptScriptUrl,
                              deploymentId: e.target.value,
                            })
                          }
                          className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 font-mono text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                        />
                      </div>
                    </div>
                    <div className="flex flex-col sm:flex-row sm:items-end gap-2">
                      <div className="flex-1">
                        <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                          DataBase Script URL
                        </label>
                        <input
                          type="url"
                          value={deptScriptUrl}
                          onChange={(e) =>
                            onChangeDeptConfig({
                              spreadsheetId: deptSpreadsheetId,
                              scriptUrl: e.target.value,
                              deploymentId: deptDeploymentId,
                            })
                          }
                          className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 font-mono text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={onSaveDepartmentConfig}
                        className="rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] shrink-0"
                      >
                        Save Dept DataBase
                      </button>
                    </div>
                  </div>
                )}

                <p className="text-[11px] text-[#6E6E73] border-t border-black/[0.06] pt-2.5">
                  Clean Master Paper Policy: saves only questions, options, answer keys &amp; paper settings to{' '}
                  <strong className="text-[#1D1D1F]">MCQstore Drive Doc</strong> — no schedule locks, student rosters, or empty result sub-sheets are created until you schedule an Examination.
                </p>
              </div>

              {/* Paper Questions & Document Import */}
              <div className="rounded-2xl border border-black/[0.08] bg-white p-5">
                <PaperQuestionComposer
                  questions={paperQuestions}
                  defaultTopic={paperSubject}
                  onChange={setPaperQuestions}
                />
              </div>
            </div>
          )}

          {/* =============================================================== */}
          {/* FLOW B: CREATE EXAMINATION (CHOOSE PAPER OR CREATE PAPER TOO)   */}
          {/* =============================================================== */}
          {flow === 'exam' && (
            <div className="space-y-6">
              {/* 1. Assessment Mode (Standard Exam vs Live Quiz) & Title */}
              <div className="rounded-2xl border border-black/[0.08] bg-[#FBFBFD] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-[#1D1D1F]">
                      1. Examination Type &amp; Identity
                    </h3>
                    <p className="text-xs text-[#6E6E73]">
                      Choose Standard Exam or Live Quiz (with 1-second exact-cell sync &amp; Clan leaderboard).
                    </p>
                  </div>

                  <div className="inline-flex rounded-xl border border-black/[0.08] bg-white p-1 text-xs shrink-0">
                    <button
                      type="button"
                      onClick={() => handleSwitchExamMode('exam')}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        examMode === 'exam'
                          ? 'bg-[#0071E3] text-white'
                          : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                      }`}
                    >
                      <Layers className="h-3.5 w-3.5" />
                      Standard Exam
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSwitchExamMode('live_quiz')}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        examMode === 'live_quiz'
                          ? 'bg-[#D70015] text-white'
                          : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                      }`}
                    >
                      <Radio className="h-3.5 w-3.5" />
                      Live Quiz
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
                  <div className="md:col-span-6">
                    <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                      Examination / Session Name (optional)
                    </label>
                    <input
                      type="text"
                      value={customExamTitle}
                      onChange={(e) => setCustomExamTitle(e.target.value)}
                      placeholder="Leave blank to auto-name from Faculty, Paper & Slot"
                      className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                      Duration (min)
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={durationMinutes}
                      onChange={(e) =>
                        setDurationMinutes(Math.max(1, Number(e.target.value) || 30))
                      }
                      className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-sm tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                      Pass (%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={passingPercentage}
                      onChange={(e) =>
                        setPassingPercentage(
                          Math.min(100, Math.max(0, Number(e.target.value) || 0))
                        )
                      }
                      className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-sm tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <button
                      type="button"
                      onClick={() => setShowSheetSettings((v) => !v)}
                      className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-xs font-semibold text-[#0071E3] hover:bg-[#F5F5F7] whitespace-nowrap cursor-pointer"
                    >
                      {showSheetSettings ? 'Hide DataBase' : 'DataBase Settings'}
                    </button>
                  </div>
                </div>

                {showSheetSettings && (
                  <div className="border-t border-black/[0.08] pt-3 grid grid-cols-1 md:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                        DataBase ID ({departmentName})
                      </label>
                      <input
                        type="text"
                        value={deptSpreadsheetId}
                        onChange={(e) =>
                          onChangeDeptConfig({
                            spreadsheetId: e.target.value,
                            scriptUrl: deptScriptUrl,
                            deploymentId: deptDeploymentId,
                          })
                        }
                        className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 font-mono text-xs text-[#1D1D1F]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                        Deployment ID
                      </label>
                      <input
                        type="text"
                        value={deptDeploymentId}
                        onChange={(e) =>
                          onChangeDeptConfig({
                            spreadsheetId: deptSpreadsheetId,
                            scriptUrl: deptScriptUrl,
                            deploymentId: e.target.value,
                          })
                        }
                        className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 font-mono text-xs text-[#1D1D1F]"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                        Script URL
                      </label>
                      <input
                        type="url"
                        value={deptScriptUrl}
                        onChange={(e) =>
                          onChangeDeptConfig({
                            spreadsheetId: deptSpreadsheetId,
                            scriptUrl: e.target.value,
                            deploymentId: deptDeploymentId,
                          })
                        }
                        className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 font-mono text-xs text-[#1D1D1F]"
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* 2. Question Paper Source: Choose Existing Paper OR Create New Paper Together */}
              <div className="rounded-2xl border border-black/[0.08] bg-white p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-sm font-semibold text-[#1D1D1F]">
                      2. Question Paper Source
                    </h3>
                    <p className="text-xs text-[#6E6E73]">
                      Pick an existing Master Paper or author a new Question Paper simultaneously right here.
                    </p>
                  </div>

                  <div className="inline-flex rounded-xl border border-black/[0.08] bg-[#F5F5F7] p-1 text-xs shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setPaperSource('existing');
                        if (!selectedPaperId && availablePapers.length > 0) {
                          setSelectedPaperId(availablePapers[0].id);
                        }
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        paperSource === 'existing'
                          ? 'bg-white text-[#1D1D1F] shadow-sm'
                          : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                      }`}
                    >
                      <GitBranch className="h-3.5 w-3.5 text-[#0071E3]" />
                      Choose Existing Paper ({availablePapers.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPaperSource('new');
                        const nextCode = paperTestCode.trim() || generateTestCode(existingExamsCount);
                        setSlots((prev) =>
                          prev.map((sl, idx) => ({
                            ...sl,
                            testCode: `${nextCode}-${examMode === 'live_quiz' ? 'LQ' : 'S'}${idx + 1}`,
                          }))
                        );
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        paperSource === 'new'
                          ? 'bg-white text-[#1D1D1F] shadow-sm'
                          : 'text-[#6E6E73] hover:text-[#1D1D1F]'
                      }`}
                    >
                      <Plus className="h-3.5 w-3.5 text-[#248A3D]" />
                      Create New Paper Together
                    </button>
                  </div>
                </div>

                {paperSource === 'existing' ? (
                  availablePapers.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-black/[0.15] bg-[#FBFBFD] px-5 py-8 text-center space-y-3">
                      <p className="text-sm font-semibold text-[#1D1D1F]">
                        No Master Question Papers saved yet
                      </p>
                      <p className="text-xs text-[#6E6E73] max-w-md mx-auto">
                        Switch to &ldquo;Create New Paper Together&rdquo; to author your Question Paper and schedule this Examination at the same time.
                      </p>
                      <button
                        type="button"
                        onClick={() => setPaperSource('new')}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#0071E3] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0077ED] cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        Create New Paper Together
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {availablePapers.length > 3 && (
                        <div className="relative">
                          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#86868B]" />
                          <input
                            type="text"
                            value={paperSearchQuery}
                            onChange={(e) => setPaperSearchQuery(e.target.value)}
                            placeholder="Filter papers by title, test code, or subject..."
                            className="w-full rounded-xl border border-black/[0.1] bg-[#FBFBFD] pl-9 pr-3 py-2 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:bg-white focus:outline-none"
                          />
                        </div>
                      )}

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 max-h-56 overflow-y-auto pr-1">
                        {filteredPapers.map((p) => {
                          const isSelected = p.id === selectedPaperId;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => setSelectedPaperId(p.id)}
                              className={`text-left rounded-xl border p-3.5 transition-all cursor-pointer ${
                                isSelected
                                  ? 'border-[#0071E3] bg-[#E8F0FE]/45 ring-2 ring-[#0071E3]/15'
                                  : 'border-black/[0.08] bg-[#FBFBFD] hover:border-black/[0.2] hover:bg-white'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-mono text-[11px] font-semibold text-[#0071E3]">
                                  {p.testCode || 'NO-CODE'}
                                </span>
                                {isSelected && (
                                  <CheckCircle2 className="h-4 w-4 text-[#0071E3] shrink-0" />
                                )}
                              </div>
                              <p className="mt-1 font-display text-xs font-bold text-[#1D1D1F] truncate">
                                {p.title}
                              </p>
                              <p className="mt-0.5 text-[11px] text-[#6E6E73] tabular-nums">
                                {p.subject} · {p.questions.length} Qs · {p.totalMarks} marks ·{' '}
                                {p.durationMinutes} min
                              </p>
                            </button>
                          );
                        })}
                      </div>

                      {selectedPaper && (
                        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-black/[0.08] bg-[#F5F5F7]/75 px-4 py-2.5 text-xs">
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="inline-flex items-center gap-2 font-medium text-[#1D1D1F] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={randomLimitEnabled}
                                onChange={(e) => setRandomLimitEnabled(e.target.checked)}
                                className="h-3.5 w-3.5 rounded border-black/20 text-[#0071E3]"
                              />
                              Random Question Limit per Student
                            </label>
                            {randomLimitEnabled && (
                              <div className="inline-flex items-center gap-1.5">
                                <input
                                  type="number"
                                  min={1}
                                  value={randomQuestionLimit}
                                  onChange={(e) =>
                                    setRandomQuestionLimit(
                                      Math.max(1, Math.floor(Number(e.target.value) || 1))
                                    )
                                  }
                                  className="w-20 rounded-lg border border-black/[0.15] bg-white px-2 py-1 text-xs font-semibold tabular-nums text-[#0071E3]"
                                />
                                <span className="text-[11px] text-[#6E6E73] tabular-nums">
                                  / {selectedPaper.questions.length} Qs
                                </span>
                              </div>
                            )}
                          </div>
                          <span className="text-[11px] text-[#6E6E73] tabular-nums">
                            Selected: <strong className="text-[#1D1D1F]">{selectedPaper.title}</strong> ({selectedPaper.questions.length} Qs · {selectedPaper.totalMarks} marks)
                          </span>
                        </div>
                      )}
                    </div>
                  )
                ) : (
                  <div className="space-y-4 border-t border-black/[0.06] pt-4">
                    <p className="rounded-xl border border-[#248A3D]/25 bg-[#EBF9EE]/80 px-3.5 py-2 text-[11px] text-[#1E6F31]">
                      Creates a clean <strong>Master Question Paper</strong> (Questions, Options &amp; Paper Rules) in MCQstore Drive Doc <strong>AND</strong> launches the scheduled {examMode === 'live_quiz' ? 'Live Quiz' : 'Exam'} Slot(s) below at the same time.
                    </p>

                    <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                      <div className="md:col-span-6">
                        <label className="block text-xs font-semibold text-[#1D1D1F] mb-1">
                          New Paper Title *
                        </label>
                        <input
                          type="text"
                          required
                          value={paperTitle}
                          onChange={(e) => setPaperTitle(e.target.value)}
                          placeholder="e.g., Data Structures Mid-Term Paper"
                          className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                        />
                      </div>
                      <div className="md:col-span-3">
                        <label className="block text-xs font-semibold text-[#1D1D1F] mb-1">
                          Paper Code *
                        </label>
                        <input
                          type="text"
                          required
                          value={paperTestCode}
                          onChange={(e) => {
                            const val = e.target.value;
                            setPaperTestCode(val);
                            const base = val.trim() || 'TIQ';
                            const suffix = examMode === 'live_quiz' ? 'LQ' : 'S';
                            setSlots((prev) =>
                              prev.map((sl, idx) => ({
                                ...sl,
                                testCode: `${base}-${suffix}${idx + 1}`,
                              }))
                            );
                          }}
                          className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 font-mono text-xs font-semibold text-[#0071E3] focus:border-[#0071E3] focus:outline-none"
                        />
                      </div>
                      <div className="md:col-span-3">
                        <label className="block text-xs font-semibold text-[#1D1D1F] mb-1">
                          Subject / Course
                        </label>
                        <input
                          type="text"
                          value={paperSubject}
                          onChange={(e) => setPaperSubject(e.target.value)}
                          placeholder="e.g., CS-204"
                          className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
                      <label className="inline-flex items-center gap-2 font-medium text-[#1D1D1F] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={randomLimitEnabled ? true : shuffleQuestions}
                          disabled={randomLimitEnabled}
                          onChange={(e) => setShuffleQuestions(e.target.checked)}
                          className="h-3.5 w-3.5 rounded border-black/20 text-[#0071E3]"
                        />
                        Randomize Questions
                      </label>
                      <label className="inline-flex items-center gap-2 font-medium text-[#1D1D1F] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={randomizeOptions}
                          onChange={(e) => setRandomizeOptions(e.target.checked)}
                          className="h-3.5 w-3.5 rounded border-black/20 text-[#0071E3]"
                        />
                        Randomize Options
                      </label>
                      <label className="inline-flex items-center gap-2 font-medium text-[#1D1D1F] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={randomLimitEnabled}
                          onChange={(e) => {
                            setRandomLimitEnabled(e.target.checked);
                            if (e.target.checked) setShuffleQuestions(true);
                          }}
                          className="h-3.5 w-3.5 rounded border-black/20 text-[#0071E3]"
                        />
                        Random Question Limit
                      </label>
                      {randomLimitEnabled && (
                        <input
                          type="number"
                          min={1}
                          value={randomQuestionLimit}
                          onChange={(e) =>
                            setRandomQuestionLimit(
                              Math.max(1, Math.floor(Number(e.target.value) || 1))
                            )
                          }
                          className="w-20 rounded-lg border border-black/[0.15] bg-white px-2 py-1 text-xs font-semibold tabular-nums text-[#0071E3]"
                        />
                      )}
                      <label className="inline-flex items-center gap-2 font-medium text-[#1D1D1F] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={showTopicToStudent}
                          onChange={(e) => setShowTopicToStudent(e.target.checked)}
                          className="h-3.5 w-3.5 rounded border-black/20 text-[#0071E3]"
                        />
                        Show Question Type
                      </label>
                    </div>

                    <PaperQuestionComposer
                      questions={paperQuestions}
                      defaultTopic={paperSubject}
                      onChange={setPaperQuestions}
                    />
                  </div>
                )}
              </div>

              {/* 3. Schedule & Slots (1 or Multiple Slots) */}
              <div className="rounded-2xl border border-black/[0.08] bg-[#FBFBFD] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <CalendarClock className="h-4 w-4 text-[#0071E3]" />
                    <div>
                      <h3 className="font-display text-sm font-semibold text-[#1D1D1F]">
                        3. Slots &amp; Date / Time Schedule ({slots.length})
                      </h3>
                      <p className="text-xs text-[#6E6E73]">
                        Each slot creates an isolated test session with its own Test Code and Google Sheet Sub-Sheet tab.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={handleAddSlot}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#0071E3]/30 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0071E3] hover:bg-[#0071E3]/[0.07] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add Another Slot
                  </button>
                </div>

                <div className="space-y-3">
                  {slots.map((sl, idx) => {
                    const previewTab = getSlotPreviewSubSheet(sl);
                    return (
                      <div
                        key={sl.id}
                        className="rounded-xl border border-black/[0.08] bg-white p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs font-semibold text-[#1D1D1F]">
                            <span className="font-mono text-[#0071E3]">#{idx + 1}</span>
                            <span>{sl.slotName || `Slot ${idx + 1}`}</span>
                          </div>
                          <div className="flex items-center gap-3">
                            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1D1D1F] cursor-pointer">
                              <input
                                type="checkbox"
                                checked={sl.timeLockEnabled}
                                onChange={(e) =>
                                  updateSlot(sl.id, { timeLockEnabled: e.target.checked })
                                }
                                className="h-3.5 w-3.5 rounded border-black/20 text-[#0071E3]"
                              />
                              Stage 1 Time Lock
                            </label>
                            {slots.length > 1 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveSlot(sl.id)}
                                className="inline-flex items-center gap-1 text-xs font-medium text-[#D70015] hover:underline cursor-pointer"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Remove
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                          <div className="sm:col-span-3">
                            <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                              Slot Name *
                            </label>
                            <input
                              type="text"
                              required
                              value={sl.slotName}
                              onChange={(e) => updateSlot(sl.id, { slotName: e.target.value })}
                              placeholder="e.g., Batch A Morning"
                              className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 text-xs font-semibold text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                              Slot Test Code
                            </label>
                            <input
                              type="text"
                              value={sl.testCode}
                              onChange={(e) => updateSlot(sl.id, { testCode: e.target.value })}
                              className="w-full rounded-xl border border-black/[0.12] bg-white px-3 py-2 font-mono text-xs font-semibold text-[#0071E3] focus:border-[#0071E3] focus:outline-none"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                              Date
                            </label>
                            <input
                              type="date"
                              required={sl.timeLockEnabled}
                              value={sl.examDate}
                              onChange={(e) => updateSlot(sl.id, { examDate: e.target.value })}
                              className="w-full rounded-xl border border-black/[0.12] bg-white px-2.5 py-2 text-xs tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                              Start
                            </label>
                            <input
                              type="time"
                              required={sl.timeLockEnabled}
                              value={sl.windowStart}
                              onChange={(e) => updateSlot(sl.id, { windowStart: e.target.value })}
                              className="w-full rounded-xl border border-black/[0.12] bg-white px-2.5 py-2 text-xs tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-semibold text-[#1D1D1F] mb-1">
                              End
                            </label>
                            <input
                              type="time"
                              required={sl.timeLockEnabled}
                              value={sl.windowEnd}
                              onChange={(e) => updateSlot(sl.id, { windowEnd: e.target.value })}
                              className="w-full rounded-xl border border-black/[0.12] bg-white px-2.5 py-2 text-xs tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                            />
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-t border-black/[0.06] pt-2.5 text-[11px]">
                          <span className="font-mono text-[#1E6F31] truncate">
                            Data Base Tab: <strong>{previewTab}</strong>
                          </span>
                          <input
                            type="text"
                            value={sl.customSubSheetName}
                            onChange={(e) =>
                              updateSlot(sl.id, { customSubSheetName: e.target.value })
                            }
                            placeholder="Optional custom tab override..."
                            className="sm:w-64 rounded-lg border border-black/[0.1] bg-[#FBFBFD] px-2.5 py-1 font-mono text-[11px] text-[#1D1D1F] focus:border-[#0071E3] focus:bg-white focus:outline-none"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 4. Location Lock & Passcode Lock */}
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-[#0071E3]" />
                  <h3 className="font-display text-sm font-semibold text-[#1D1D1F]">
                    4. Location &amp; Passcode Security Locks (Optional)
                  </h3>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                  <GeoSecurityCard
                    enabled={geoLockEnabled}
                    latitude={geoLatitude}
                    longitude={geoLongitude}
                    radiusMeters={geoRadiusMeters}
                    onChange={(geo) => {
                      setGeoLockEnabled(geo.geoLockEnabled);
                      setGeoLatitude(geo.geoLatitude);
                      setGeoLongitude(geo.geoLongitude);
                      setGeoRadiusMeters(geo.geoRadiusMeters);
                    }}
                  />
                  <PasscodeSecurityCard
                    enabled={passcodeLockEnabled}
                    passcode={examPasscode}
                    onChange={(nextPass) => {
                      setPasscodeLockEnabled(nextPass.passcodeLockEnabled);
                      setExamPasscode(nextPass.examPasscode ?? '');
                    }}
                  />
                </div>
              </div>

              {/* 5. Authorized Student List */}
              <div className="rounded-2xl border border-black/[0.08] bg-white p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#0071E3]" />
                  <div>
                    <h3 className="font-display text-sm font-semibold text-[#1D1D1F]">
                      5. Student List ({allowedStudents.length})
                    </h3>
                    <p className="text-xs text-[#6E6E73]">
                      {slots.length > 1
                        ? `Eligible students added here will be pre-populated into all ${slots.length} slot Google Sheet tabs (customize per slot anytime).`
                        : 'Pre-populates eligible students in the Google Sheet tab and restricts runner access.'}
                    </p>
                  </div>
                </div>
                <StudentRosterManager
                  students={allowedStudents}
                  onChange={setAllowedStudents}
                  compact
                  isLiveQuiz={examMode === 'live_quiz'}
                />
              </div>
            </div>
          )}

          {/* Modal Sticky/Bottom Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-black/[0.08] pt-4">
            <div className="text-xs text-[#6E6E73] min-w-0">
              {submitStepNote ? (
                <span className="font-semibold text-[#0071E3]">{submitStepNote}</span>
              ) : flow === 'paper' ? (
                <span>
                  <strong className="text-[#1D1D1F] tabular-nums">
                    {paperQuestions.length} question(s) · {totalPaperMarks} marks
                  </strong>{' '}
                  · Saved as reusable Master Question Paper
                </span>
              ) : (
                <span>
                  {paperSource === 'new' ? (
                    <>
                      Creates <strong className="text-[#1D1D1F]">1 Master Paper</strong> (
                      {paperQuestions.length} Qs) +{' '}
                    </>
                  ) : selectedPaper ? (
                    <>
                      Paper: <strong className="text-[#1D1D1F]">{selectedPaper.title}</strong> ·{' '}
                    </>
                  ) : null}
                  <strong className="text-[#1D1D1F] tabular-nums">
                    {slots.length} {examMode === 'live_quiz' ? 'Live Quiz' : 'Exam'} slot
                    {slots.length === 1 ? '' : 's'}
                  </strong>
                  {allowedStudents.length > 0 && ` · ${allowedStudents.length} student(s)`}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="rounded-xl border border-black/[0.12] bg-white px-4 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] cursor-pointer disabled:opacity-60 whitespace-nowrap"
              >
                Cancel
              </button>

              {flow === 'paper' && (
                <button
                  type="button"
                  onClick={handleSavePaperAndScheduleExam}
                  disabled={isSubmitting}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#0071E3]/30 bg-[#0071E3]/[0.08] px-4 py-2 text-xs font-semibold text-[#0071E3] hover:bg-[#0071E3]/15 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  Save Paper &amp; Schedule Exam
                </button>
              )}

              <button
                type="submit"
                disabled={isSubmitting}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0071E3] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0077ED] transition-all active:scale-[0.985] disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {flow === 'paper'
                  ? 'Save Question Paper'
                  : paperSource === 'new'
                    ? slots.length > 1
                      ? `Create Paper & ${slots.length} Slots`
                      : examMode === 'live_quiz'
                        ? 'Create Paper & Live Quiz'
                        : 'Create Paper & Exam'
                    : slots.length > 1
                      ? `Create ${slots.length} Exam Slots`
                      : examMode === 'live_quiz'
                        ? 'Create Live Quiz'
                        : 'Create Examination'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
