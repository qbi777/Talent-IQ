import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  BarChart3,
  Check,
  Copy,
  Edit3,
  ExternalLink,
  FolderCheck,
  FolderUp,
  Globe,
  Loader2,
  Lock,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { adminApi, type AdminExamSummary, type Faculty } from '../services/api';
import { getAccessToken } from '../services/firebaseAuth';
import {
  saveExamBundleToDriveAndSheets,
  syncResultsToGoogleSheets,
  trashDriveExamFolder,
} from '../services/googleWorkspace';
import type { Exam } from '../types';
import { ConfirmModal } from './ConfirmModal';
import { ExamEditor } from './ExamEditor';
import { ResultsDashboard } from './ResultsDashboard';

interface AdminDashboardProps {
  user: User;
  hasDriveToken: boolean;
  onReconnectDrive: () => Promise<string | null>;
  onSignOut: () => Promise<void>;
  onGoHome?: () => void;
}

type AdminView =
  | { type: 'list' }
  | { type: 'editor'; exam: Exam }
  | { type: 'results'; examId: string }
  | { type: 'faculty' };

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  user,
  hasDriveToken,
  onReconnectDrive,
  onSignOut,
  onGoHome,
}) => {
  const [view, setView] = useState<AdminView>({ type: 'list' });
  const [exams, setExams] = useState<AdminExamSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'open' | 'draft' | 'closed'>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newSubject, setNewSubject] = useState('');
  const [newDuration, setNewDuration] = useState(30);
  const [newPassingPct, setNewPassingPct] = useState(40);
  const [isCreating, setIsCreating] = useState(false);

  const [examPendingDelete, setExamPendingDelete] = useState<AdminExamSummary | null>(null);
  const [alsoTrashDrive, setAlsoTrashDrive] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [syncingExamId, setSyncingExamId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
    // Faculty Management
  const [faculty, setFaculty] = useState<Faculty[]>([]);
  const [isFacultyLoading, setIsFacultyLoading] = useState(false);
  const [facultyError, setFacultyError] = useState<string | null>(null);

  const [collegeName, setCollegeName] = useState('');
  const [facultyName, setFacultyName] = useState('');
  const [facultyEmail, setFacultyEmail] = useState('');
  const [isCreatingFaculty, setIsCreatingFaculty] = useState(false);
  const [facultyMessage, setFacultyMessage] = useState<string | null>(null);

  const loadExams = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await adminApi.listExams();
      setExams(res.exams);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load examinations.');
    } finally {
      setIsLoading(false);
    }
  }, []);
    const loadFaculty = useCallback(async () => {
    setIsFacultyLoading(true);
    setFacultyError(null);

    try {
      const res = await adminApi.listFaculty();
      setFaculty(res.faculty);
    } catch (err) {
      setFacultyError(
        err instanceof Error ? err.message : 'Failed to load faculty.'
      );
    } finally {
      setIsFacultyLoading(false);
    }
  }, []);

  useEffect(() => {
    loadExams();
  }, [loadExams]);

  const filteredExams = useMemo(() => {
    return exams.filter((ex) => {
      if (statusFilter !== 'all' && ex.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          ex.title.toLowerCase().includes(q) ||
          ex.subject.toLowerCase().includes(q) ||
          ex.slug.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [exams, statusFilter, searchQuery]);

  const handleCreateExam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    setIsCreating(true);
    setError(null);
    try {
      const { exam } = await adminApi.createExam({
        title: newTitle.trim(),
        subject: newSubject.trim() || 'General Assessment',
        durationMinutes: newDuration,
        passingPercentage: newPassingPct,
      });
      setShowCreateModal(false);
      setNewTitle('');
      setNewSubject('');
      setNewDuration(30);
      setNewPassingPct(40);
      await loadExams();
      setView({ type: 'editor', exam });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create examination.');
    } finally {
      setIsCreating(false);
    }
  };
    const handleCreateFaculty = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!collegeName.trim() || !facultyName.trim() || !facultyEmail.trim()) {
      setFacultyError('Please fill in all fields.');
      return;
    }

    setIsCreatingFaculty(true);
    setFacultyError(null);
    setFacultyMessage(null);

    try {
      await adminApi.createFaculty({
        collegeName: collegeName.trim(),
        facultyName: facultyName.trim(),
        email: facultyEmail.trim().toLowerCase(),
      });

      setCollegeName('');
      setFacultyName('');
      setFacultyEmail('');
      setFacultyMessage('Faculty member added successfully.');

      await loadFaculty();
    } catch (err) {
      setFacultyError(
        err instanceof Error ? err.message : 'Failed to create faculty member.'
      );
    } finally {
      setIsCreatingFaculty(false);
    }
  };

  const handleOpenEditor = async (examId: string) => {
    try {
      const { exam } = await adminApi.getExam(examId);
      setView({ type: 'editor', exam });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to open examination.');
    }
  };

  const handleToggleStatus = async (exam: AdminExamSummary) => {
    const nextStatus = exam.status === 'open' ? 'closed' : 'open';
    setError(null);
    try {
      const { exam: updated } = await adminApi.updateExamStatus(exam.id, nextStatus);
      setExams((prev) =>
        prev.map((item) => (item.id === exam.id ? { ...item, ...updated } : item))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  const handleCopyShareLink = async (exam: AdminExamSummary) => {
    const url = `${window.location.origin}/exam/${exam.slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(exam.id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      setError(`Unable to copy automatically. Share link: ${url}`);
    }
  };

  const handleConfirmDelete = async () => {
    if (!examPendingDelete) return;
    setIsDeleting(true);
    setError(null);
    try {
      if (alsoTrashDrive && examPendingDelete.driveExamFolderId) {
        let token = getAccessToken();
        if (!token) token = await onReconnectDrive();
        if (token) {
          await trashDriveExamFolder(token, examPendingDelete.driveExamFolderId);
        }
      }
      await adminApi.deleteExam(examPendingDelete.id);
      setExamPendingDelete(null);
      setAlsoTrashDrive(false);
      await loadExams();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete examination.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleQuickSaveToDriveAndSync = async (exam: AdminExamSummary) => {
    setSyncingExamId(exam.id);
    setError(null);
    setStatusMessage(null);
    try {
      // Acquire Drive token synchronously first so popup is never blocked
      let token = getAccessToken();
      if (!token) {
        token = await onReconnectDrive();
      }
      if (!token) {
        throw new Error('Google Drive permission is required to save question papers and sheets.');
      }

      const workspaceMeta = await saveExamBundleToDriveAndSheets(token, exam);
      const { exam: updatedExam } = await adminApi.updateWorkspaceMetadata(exam.id, {
        driveRootFolderId: workspaceMeta.driveRootFolderId,
        driveExamFolderId: workspaceMeta.driveExamFolderId,
        driveExamFolderUrl: workspaceMeta.driveExamFolderUrl,
        driveImagesFolderId: workspaceMeta.driveImagesFolderId,
        drivePaperJsonFileId: workspaceMeta.drivePaperJsonFileId,
        drivePaperDocFileId: workspaceMeta.drivePaperDocFileId,
        drivePaperDocUrl: workspaceMeta.drivePaperDocUrl,
        driveLastSavedAt: workspaceMeta.driveLastSavedAt,
        spreadsheetId: workspaceMeta.spreadsheetId,
        spreadsheetUrl: workspaceMeta.spreadsheetUrl,
        questions: workspaceMeta.updatedQuestions,
      });

      if (exam.submissionCount > 0) {
        const res = await adminApi.getResults(exam.id);
        await syncResultsToGoogleSheets(token, updatedExam, res.submissions, res.statistics);
        await adminApi.markSynced(
          exam.id,
          res.submissions.map((s) => s.id),
          workspaceMeta.spreadsheetId,
          workspaceMeta.spreadsheetUrl
        );
      }

      setStatusMessage(
        `Saved "${exam.title}" question paper${exam.submissionCount > 0 ? ' and student results' : ''} to Google Drive (${user.email}).`
      );
      await loadExams();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save to Google Drive.');
    } finally {
      setSyncingExamId(null);
    }
  };

  const totalSubmissions = exams.reduce((sum, e) => sum + e.submissionCount, 0);
  const openExamCount = exams.filter((e) => e.status === 'open').length;
  const pendingReviews = exams.reduce((sum, e) => sum + e.pendingManualCount, 0);

  return (
    <div className="min-h-screen text-[#1D1D1F] flex flex-col">
      {/* Translucent Frosted Top Bar: 3 clean zones */}
      <header className="apple-glass sticky top-0 z-30 border-x-0 border-t-0">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-3.5">
          <button
            type="button"
            onClick={() => {
              setView({ type: 'list' });
              loadExams();
            }}
            className="font-display text-lg font-bold tracking-tight text-[#1D1D1F] whitespace-nowrap shrink-0"
          >
            Talent-IQ
          </button>
          <button
  type="button"
  onClick={() => {
    setView({ type: 'faculty' });
    loadFaculty();
  }}
  className={`hover:text-[#1D1D1F] transition-colors whitespace-nowrap shrink-0 ${
    view.type === 'faculty' ? 'text-[#1D1D1F] font-semibold' : ''
  }`}
>
  Faculty
</button>

          <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-[#6E6E73]">
            {onGoHome && (
              <button
                type="button"
                onClick={onGoHome}
                className="hover:text-[#1D1D1F] transition-colors whitespace-nowrap shrink-0"
              >
                Home
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setView({ type: 'list' });
                loadExams();
              }}
              className={`hover:text-[#1D1D1F] transition-colors whitespace-nowrap shrink-0 ${
                view.type === 'list' ? 'text-[#1D1D1F] font-semibold' : ''
              }`}
            >
              Examinations
            </button>
            <button
              type="button"
              onClick={onReconnectDrive}
              className="hover:text-[#1D1D1F] transition-colors whitespace-nowrap shrink-0"
            >
              {hasDriveToken ? 'Drive Connected' : 'Reconnect Drive'}
            </button>
            <span className="text-[#86868B] truncate max-w-[200px]">{user.email}</span>
            <button
              type="button"
              onClick={onSignOut}
              className="hover:text-[#1D1D1F] transition-colors whitespace-nowrap shrink-0"
            >
              Sign Out
            </button>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="apple-btn-primary inline-flex items-center gap-1.5 px-4 py-1.5 text-xs whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              New Exam
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {view.type === 'editor' ? (
          <ExamEditor
            exam={view.exam}
            hasDriveToken={hasDriveToken}
            onReconnectDrive={onReconnectDrive}
            onExamUpdated={(updated) => {
              setView({ type: 'editor', exam: updated });
              loadExams();
            }}
            onBack={() => {
              setView({ type: 'list' });
              loadExams();
            }}
            onOpenResults={(examId) => setView({ type: 'results', examId })}
          />
        ) : view.type === 'results' ? (
          <ResultsDashboard
            examId={view.examId}
            hasDriveToken={hasDriveToken}
            onReconnectDrive={onReconnectDrive}
            onBack={() => {
              setView({ type: 'list' });
              loadExams();
            }}
                        onEditExam={(exam) => setView({ type: 'editor', exam })}
          />
        ) : view.type === 'faculty' ? (
          <div className="mx-auto max-w-7xl px-6 py-9 space-y-6">
            <div>
              <h1 className="font-display text-3xl font-bold tracking-tight text-[#1D1D1F]">
                Faculty Management
              </h1>
              <p className="text-sm text-[#6E6E73] mt-1">
                Add faculty members and manage their records.
              </p>
            </div>

            <div className="apple-card-static p-6 space-y-5">
              <h2 className="text-lg font-semibold text-[#1D1D1F]">
                Add New Faculty
              </h2>

              <form onSubmit={handleCreateFaculty} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-1">
                    College Name
                  </label>
                  <input
                    type="text"
                    value={collegeName}
                    onChange={(e) => setCollegeName(e.target.value)}
                    placeholder="Enter college name"
                    className="w-full rounded-xl border border-black/10 bg-white px-4 py-3 text-sm"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">
                    Faculty Name
                  </label>
                  <input
                    type="text"
                    value={facultyName}
                    onChange={(e) => setFacultyName(e.target.value)}
                    placeholder="Enter faculty name"
                    className="w-full rounded-xl border border-black/10 bg-white px-4 py-3 text-sm"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium mb-1">
                    Faculty Gmail
                  </label>
                  <input
                    type="email"
                    value={facultyEmail}
                    onChange={(e) => setFacultyEmail(e.target.value)}
                    placeholder="example@gmail.com"
                    className="w-full rounded-xl border border-black/10 bg-white px-4 py-3 text-sm"
                    required
                  />
                </div>

                {facultyError && (
                  <p className="text-sm text-red-600">{facultyError}</p>
                )}

                {facultyMessage && (
                  <p className="text-sm text-green-700">{facultyMessage}</p>
                )}

                <button
                  type="submit"
                  disabled={isCreatingFaculty}
                  className="apple-btn-primary inline-flex items-center gap-2 px-5 py-2.5 text-sm disabled:opacity-50"
                >
                  {isCreatingFaculty ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Plus className="h-4 w-4" />
                  )}
                  {isCreatingFaculty ? 'Adding Faculty...' : 'Add Faculty'}
                </button>
              </form>
            </div>

            <div className="apple-card-static p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-[#1D1D1F]">
                  Created Faculty
                </h2>
                <span className="text-sm text-[#6E6E73]">
                  {faculty.length} members
                </span>
              </div>

              {isFacultyLoading ? (
                <p className="text-sm text-[#6E6E73]">Loading faculty...</p>
              ) : faculty.length === 0 ? (
                <p className="text-sm text-[#6E6E73]">
                  No faculty members added yet.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-black/10 text-[#6E6E73]">
                        <th className="py-3 pr-4">College</th>
                        <th className="py-3 pr-4">Faculty Name</th>
                        <th className="py-3 pr-4">Gmail</th>
                      </tr>
                    </thead>
                    <tbody>
                      {faculty.map((member) => (
                        <tr key={member.id} className="border-b border-black/5">
                          <td className="py-3 pr-4">{member.collegeName}</td>
                          <td className="py-3 pr-4">{member.facultyName}</td>
                          <td className="py-3 pr-4">{member.email}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        ) : (

          <div className="mx-auto max-w-7xl px-6 py-9 space-y-6">
            {/* Page Header & Workspace Connection */}
            <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
              <div>
                <h1 className="font-display text-3xl font-bold tracking-[-0.025em] text-[#1D1D1F]">
                  Super Admin Examinations
                </h1>
                <p className="text-sm text-[#6E6E73] mt-1">
                  Create assessments, store question papers in Google Drive, publish student links,
                  and evaluate submissions.
                </p>
              </div>

              <div className="apple-card-static flex flex-wrap items-center gap-3 px-4 py-3">
                <FolderCheck
                  className={`h-5 w-5 shrink-0 ${
                    hasDriveToken ? 'text-[#248A3D]' : 'text-[#B25000]'
                  }`}
                />
                <div className="text-xs">
                  <p className="font-semibold text-[#1D1D1F]">
                    {hasDriveToken
                      ? 'Google Drive & Sheets Active'
                      : 'Google Drive Reconnection Needed'}
                  </p>
                  <p className="text-[#86868B]">{user.email}</p>
                </div>
                {!hasDriveToken && (
                  <button
                    type="button"
                    onClick={onReconnectDrive}
                    className="ml-2 rounded-full bg-[#1D1D1F] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#3A3A3C] transition-colors whitespace-nowrap"
                  >
                    Connect Drive
                  </button>
                )}
              </div>
            </div>

            {/* KPI Summary Row */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="apple-card-static p-5">
                <p className="text-xs font-medium text-[#86868B]">Total Examinations</p>
                <p className="mt-1.5 font-display text-3xl font-bold text-[#1D1D1F] tabular-nums">
                  {exams.length}
                </p>
              </div>
              <div className="apple-card-static p-5">
                <p className="text-xs font-medium text-[#86868B]">Open for Students</p>
                <p className="mt-1.5 font-display text-3xl font-bold text-[#1D1D1F] tabular-nums">
                  {openExamCount}
                </p>
              </div>
              <div className="apple-card-static p-5">
                <p className="text-xs font-medium text-[#86868B]">Student Submissions</p>
                <p className="mt-1.5 font-display text-3xl font-bold text-[#1D1D1F] tabular-nums">
                  {totalSubmissions}
                </p>
              </div>
              <div className="apple-card-static p-5">
                <p className="text-xs font-medium text-[#86868B]">Pending Manual Reviews</p>
                <p
                  className={`mt-1.5 font-display text-3xl font-bold tabular-nums ${
                    pendingReviews > 0 ? 'text-[#B25000]' : 'text-[#1D1D1F]'
                  }`}
                >
                  {pendingReviews}
                </p>
              </div>
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-2xl border border-[#D70015]/20 bg-[#FFECEE]/90 backdrop-blur-md px-4 py-3 text-sm text-[#D70015]"
              >
                {error}
              </div>
            )}

            {statusMessage && (
              <div
                role="status"
                className="rounded-2xl border border-[#248A3D]/20 bg-[#EBF9EE]/90 backdrop-blur-md px-4 py-3 text-sm text-[#1E6F31]"
              >
                {statusMessage}
              </div>
            )}

            {/* Filter & Search Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div className="apple-segmented-container flex items-center gap-1 w-fit">
                {(['all', 'open', 'draft', 'closed'] as const).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setStatusFilter(tab)}
                    className={`rounded-full px-4 py-1.5 text-xs capitalize transition-all whitespace-nowrap shrink-0 ${
                      statusFilter === tab
                        ? 'apple-segmented-item-active'
                        : 'text-[#6E6E73] hover:text-[#1D1D1F] font-medium'
                    }`}
                  >
                    {tab === 'all' ? 'All Exams' : tab}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#86868B]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter by title or subject..."
                  className="w-full sm:w-72 rounded-full border border-black/[0.1] bg-white pl-10 pr-4 py-2 text-xs text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                />
              </div>
            </div>

            {/* Exams List */}
            {isLoading ? (
              <div className="rounded-2xl border border-black/[0.06] bg-white py-16 flex items-center justify-center gap-3 text-sm text-[#6E6E73]">
                <Loader2 className="h-5 w-5 animate-spin text-[#0071E3]" />
                Loading examinations...
              </div>
            ) : filteredExams.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-black/[0.15] bg-white px-6 py-16 text-center space-y-4">
                <p className="font-display text-lg font-semibold text-[#1D1D1F]">
                  {exams.length === 0
                    ? 'Create your first examination'
                    : 'No examinations match your filter'}
                </p>
                <p className="text-sm text-[#6E6E73] max-w-md mx-auto">
                  {exams.length === 0
                    ? 'Build objective, image-based, or descriptive assessments, archive question papers to Google Drive, and share a link for zero-login student attendance.'
                    : 'Try adjusting your search term or switching the status filter.'}
                </p>
                {exams.length === 0 && (
                  <button
                    type="button"
                    onClick={() => setShowCreateModal(true)}
                    className="inline-flex items-center gap-2 rounded-full bg-[#0071E3] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#0077ED] transition-all active:scale-[0.985]"
                  >
                    <Plus className="h-4 w-4" />
                    Create Examination
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-3">
                {filteredExams.map((exam) => {
                  const shareUrl = `${window.location.origin}/exam/${exam.slug}`;
                  return (
                    <div
                      key={exam.id}
                      className="apple-card p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5"
                    >
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <h2 className="font-display text-base font-bold text-[#1D1D1F] truncate">
                            {exam.title}
                          </h2>
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-semibold ${
                              exam.status === 'open'
                                ? 'text-[#248A3D]'
                                : exam.status === 'closed'
                                  ? 'text-[#6E6E73]'
                                  : 'text-[#B25000]'
                            }`}
                          >
                            {exam.status === 'open' ? (
                              <>
                                <Globe className="h-3.5 w-3.5" />
                                Open
                              </>
                            ) : exam.status === 'closed' ? (
                              <>
                                <Lock className="h-3.5 w-3.5" />
                                Closed
                              </>
                            ) : (
                              'Draft'
                            )}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs text-[#6E6E73]">
                          <span>{exam.subject}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{exam.questions.length} questions</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{exam.totalMarks} marks</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{exam.durationMinutes} min</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums font-medium text-[#1D1D1F]">
                            {exam.submissionCount} submission(s)
                          </span>
                          {exam.pendingManualCount > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-[#B25000] tabular-nums">
                                {exam.pendingManualCount} pending review
                              </span>
                            </>
                          )}
                        </div>

                        {exam.driveExamFolderUrl || exam.spreadsheetUrl ? (
                          <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
                            {exam.driveExamFolderUrl && (
                              <a
                                href={exam.driveExamFolderUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-medium text-[#0071E3] hover:underline"
                              >
                                <ExternalLink className="h-3 w-3" />
                                Drive Folder
                              </a>
                            )}
                            {exam.drivePaperDocUrl && (
                              <a
                                href={exam.drivePaperDocUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-medium text-[#0071E3] hover:underline"
                              >
                                <ExternalLink className="h-3 w-3" />
                                Question Paper Doc
                              </a>
                            )}
                            {exam.spreadsheetUrl && (
                              <a
                                href={exam.spreadsheetUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 font-medium text-[#248A3D] hover:underline"
                              >
                                <ExternalLink className="h-3 w-3" />
                                Results Sheet
                              </a>
                            )}
                            {exam.unsyncedCount > 0 && (
                              <span className="text-[#B25000] font-medium tabular-nums">
                                · {exam.unsyncedCount} submission(s) pending Sheet sync
                              </span>
                            )}
                          </div>
                        ) : (
                          <p className="text-xs text-[#B25000] pt-1">
                            Not yet saved to Google Drive ({user.email})
                          </p>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {(!exam.driveExamFolderId || !exam.spreadsheetId || exam.unsyncedCount > 0) && (
                          <button
                            type="button"
                            onClick={() => handleQuickSaveToDriveAndSync(exam)}
                            disabled={syncingExamId === exam.id}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[#0071E3]/25 bg-[#0071E3]/[0.06] px-3.5 py-1.5 text-xs font-semibold text-[#0071E3] hover:bg-[#0071E3]/10 transition-colors whitespace-nowrap disabled:opacity-60"
                          >
                            {syncingExamId === exam.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <FolderUp className="h-3.5 w-3.5" />
                            )}
                            {!exam.driveExamFolderId || !exam.spreadsheetId
                              ? 'Save to Drive & Sheets'
                              : `Sync Sheet (${exam.unsyncedCount})`}
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleCopyShareLink(exam)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.1] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors whitespace-nowrap"
                          title={shareUrl}
                        >
                          {copiedId === exam.id ? (
                            <Check className="h-3.5 w-3.5 text-[#248A3D]" />
                          ) : (
                            <Copy className="h-3.5 w-3.5 text-[#6E6E73]" />
                          )}
                          {copiedId === exam.id ? 'Link Copied' : 'Copy Link'}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleToggleStatus(exam)}
                          className="rounded-full border border-black/[0.1] bg-white px-3.5 py-1.5 text-xs font-medium text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors whitespace-nowrap"
                        >
                          {exam.status === 'open' ? 'Close Exam' : 'Open Exam'}
                        </button>

                        <button
                          type="button"
                          onClick={() => handleOpenEditor(exam.id)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.1] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7] transition-colors whitespace-nowrap"
                        >
                          <Edit3 className="h-3.5 w-3.5 text-[#6E6E73]" />
                          Edit Paper
                        </button>

                        <button
                          type="button"
                          onClick={() => setView({ type: 'results', examId: exam.id })}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#1D1D1F] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#3A3A3C] transition-colors whitespace-nowrap"
                        >
                          <BarChart3 className="h-3.5 w-3.5" />
                          Results
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setAlsoTrashDrive(Boolean(exam.driveExamFolderId && hasDriveToken));
                            setExamPendingDelete(exam);
                          }}
                          className="rounded-full p-2 text-[#86868B] hover:bg-[#FFECEE] hover:text-[#D70015] transition-colors"
                          aria-label={`Delete ${exam.title}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Create Examination Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-md p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-exam-title"
        >
          <div className="w-full max-w-lg rounded-2xl border border-black/[0.08] bg-white/95 backdrop-blur-2xl shadow-[0_24px_64px_rgba(0,0,0,0.18)] overflow-hidden">
            <div className="flex items-center justify-between border-b border-black/[0.06] px-6 py-4">
              <h2 id="create-exam-title" className="font-display text-base font-semibold text-[#1D1D1F]">
                Create New Examination
              </h2>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                className="rounded-full p-1.5 text-[#86868B] hover:bg-black/[0.05] hover:text-[#1D1D1F]"
                aria-label="Close modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateExam} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                  Examination Title
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g., Computer Science Mid-Term Assessment"
                  className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2.5 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                  Subject / Course
                </label>
                <input
                  type="text"
                  value={newSubject}
                  onChange={(e) => setNewSubject(e.target.value)}
                  placeholder="e.g., CS-301 Algorithms"
                  className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2.5 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                    Duration (minutes)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={newDuration}
                    onChange={(e) => setNewDuration(Math.max(1, Number(e.target.value) || 30))}
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2.5 text-sm tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#1D1D1F] mb-1.5">
                    Passing Percentage (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={newPassingPct}
                    onChange={(e) =>
                      setNewPassingPct(Math.min(100, Math.max(0, Number(e.target.value) || 0)))
                    }
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2.5 text-sm tabular-nums text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none focus:ring-4 focus:ring-[#0071E3]/15"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2.5 pt-3">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-full border border-black/[0.12] bg-white px-4 py-2 text-xs font-semibold text-[#1D1D1F] hover:bg-[#F5F5F7]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isCreating}
                  className="inline-flex items-center gap-2 rounded-full bg-[#0071E3] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0077ED] transition-all active:scale-[0.985] disabled:opacity-60"
                >
                  {isCreating && <Loader2 className="h-4 w-4 animate-spin" />}
                  Create &amp; Add Questions
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {examPendingDelete && (
        <ConfirmModal
          isOpen={Boolean(examPendingDelete)}
          title={`Delete "${examPendingDelete.title}"?`}
          description="This permanently deletes the examination, its questions, and all recorded student submissions from Talent-IQ."
          details={
            examPendingDelete.driveExamFolderId
              ? [
                  `${examPendingDelete.submissionCount} student submission(s) will be deleted`,
                  alsoTrashDrive
                    ? 'Connected Google Drive exam folder and spreadsheet will be moved to Trash'
                    : 'Google Drive files will remain untouched unless you reconnect Drive',
                ]
              : [`${examPendingDelete.submissionCount} student submission(s) will be deleted`]
          }
          confirmLabel="Delete Examination"
          variant="danger"
          isLoading={isDeleting}
          onConfirm={handleConfirmDelete}
          onCancel={() => {
            setExamPendingDelete(null);
            setAlsoTrashDrive(false);
          }}
        />
      )}
    </div>
  );
};
