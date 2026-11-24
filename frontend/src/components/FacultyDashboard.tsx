import { useCallback, useEffect, useState } from 'react';
import { Loader2, Plus, RefreshCw, LogOut } from 'lucide-react';
import { facultyApi, type AuthenticatedUser } from '../services/api';
import type { User } from 'firebase/auth';
import { ExamEditor } from './ExamEditor';
import { ResultsDashboard } from './ResultsDashboard';
import type { Exam } from '../types';

interface FacultyDashboardProps {
  user: User;
  currentUser: AuthenticatedUser;
  onSignOut: () => void;
  onGoHome: () => void;
}

export function FacultyDashboard({
  user,
  currentUser,
  onSignOut,
  onGoHome,
}: FacultyDashboardProps) {
  const [exams, setExams] = useState<any[]>([]);
  const [selectedExam, setSelectedExam] = useState<Exam | null>(null);
  const [selectedResultsExamId, setSelectedResultsExamId] = useState<string | null>(null);
  const [isLoadingExam, setIsLoadingExam] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

const [showCreateModal, setShowCreateModal] = useState(false);
const [newTitle, setNewTitle] = useState('');
const [newSubject, setNewSubject] = useState('');
const [newDuration, setNewDuration] = useState(30);
const [newPassingPct, setNewPassingPct] = useState(40);
const [isCreating, setIsCreating] = useState(false);
const [createError, setCreateError] = useState<string | null>(null);


  const loadExams = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const result = await facultyApi.listExams();
      setExams(result.exams);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load your exams.'
      );
    } finally {
      setIsLoading(false);
    }
  }, []);
    const handleOpenExam = async (examId: string) => {
    setIsLoadingExam(true);
    setError(null);

    try {
      const result = await facultyApi.getExam(examId);
      setSelectedExam(result.exam);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to open this examination.'
      );
    } finally {
      setIsLoadingExam(false);
    }
  };

  useEffect(() => {
    void loadExams();
  }, [loadExams]);

const handleCreateExam = async (e: React.FormEvent) => {
  e.preventDefault();
  if (!newTitle.trim()) return;

  setIsCreating(true);
  setCreateError(null);

  try {
    const result = await facultyApi.createExam({
      title: newTitle.trim(),
      subject: newSubject.trim() || 'General Assessment',
      durationMinutes: newDuration,
      passingPercentage: newPassingPct,
    });

    setSelectedExam(result.exam);

    setShowCreateModal(false);
    setNewTitle('');
    setNewSubject('');
    setNewDuration(30);
    setNewPassingPct(40);

    await loadExams();
  } catch (err) {
    setCreateError(
      err instanceof Error ? err.message : 'Failed to create examination.'
    );
  } finally {
    setIsCreating(false);
  }
};


  return (
    <div className="min-h-screen px-4 py-8 sm:px-8">
      <div className="mx-auto max-w-7xl">
        <header className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <button
              onClick={onGoHome}
              className="mb-3 text-sm text-[#0071E3] hover:underline"
            >
              ← Back to Home
            </button>

            <h1 className="text-3xl font-semibold tracking-tight text-[#1D1D1F]">
              Faculty Dashboard
            </h1>

            <p className="mt-2 text-sm text-[#6E6E73]">
              Welcome, {currentUser.name}
            </p>

            <p className="text-sm text-[#6E6E73]">
              {currentUser.collegeName || 'Faculty'}
            </p>
          </div>

          <button
            onClick={onSignOut}
            className="flex items-center gap-2 rounded-xl border border-[#D2D2D7] bg-white px-4 py-2 text-sm text-[#1D1D1F] hover:bg-[#F5F5F7]"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </header>
        {selectedResultsExamId ? (
          <ResultsDashboard
  examId={selectedResultsExamId}
  role="faculty"
  hasDriveToken={false}
  onReconnectDrive={async () => null}
  onEditExam={(exam) => {
    setSelectedResultsExamId(null);
    setSelectedExam(exam);
  }}
  onBack={() => setSelectedResultsExamId(null)}
/>
  
) : selectedExam ? (
  <ExamEditor
    exam={selectedExam}
    role="faculty"
    hasDriveToken={false}
    onReconnectDrive={async () => null}
    onExamUpdated={(updated) => {
      setSelectedExam(updated);
      void loadExams();
    }}
    onBack={() => {
      setSelectedExam(null);
      void loadExams();
    }}
    onOpenResults={(examId) => {
      setSelectedResultsExamId(examId);
    }}
  />
) : null}

        {!selectedExam && (

            <section className="rounded-2xl border border-[#E5E5EA] bg-white/90 p-6 shadow-sm">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-xl font-semibold text-[#1D1D1F]">
                My Exams
              </h2>
              
<div className="mt-1 flex flex-wrap items-center gap-3">
  <p className="text-sm text-[#6E6E73]">
    Create and manage your examinations.
  </p>

  <button
    onClick={() => {
      setCreateError(null);
      setShowCreateModal(true);
    }}
    className="inline-flex items-center gap-2 rounded-full bg-[#0071E3] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0077ED]"
  >
    <Plus className="h-4 w-4" />
    Create Exam
  </button>
</div>

            </div>

            <button
              onClick={() => void loadExams()}
              disabled={isLoading}
              className="flex items-center gap-2 rounded-xl border border-[#D2D2D7] px-4 py-2 text-sm hover:bg-[#F5F5F7] disabled:opacity-50"
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </button>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center gap-3 py-16 text-sm text-[#6E6E73]">
              <Loader2 className="h-5 w-5 animate-spin" />
              Loading your exams...
            </div>
          ) : error ? (
            <div className="py-10 text-center">
              <p className="text-sm text-red-600">{error}</p>
              <button
                onClick={() => void loadExams()}
                className="mt-4 text-sm text-[#0071E3] hover:underline"
              >
                Try again
              </button>
            </div>
          ) : exams.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[#D2D2D7] py-16 text-center">
              <h3 className="text-lg font-medium text-[#1D1D1F]">
                No exams created yet
              </h3>
              <p className="mt-2 text-sm text-[#6E6E73]">
                Your exams will appear here once you create one.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {exams.map((exam) => (
                <div
                  key={exam.id}
                  className="rounded-xl border border-[#E5E5EA] p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-medium text-[#1D1D1F]">
                        {exam.title}
                      </h3>
                      <p className="mt-1 text-sm text-[#6E6E73]">
                        {exam.subject} · {exam.status}
                      </p>
                    </div>

                    <div className="flex items-center gap-3">


                        <span className="text-sm text-[#6E6E73]">
                            {exam.submissionCount || 0} submissions
                        </span>

                        <button
                            type="button"
                            onClick={() => void handleOpenExam(exam.id)}
                            disabled={isLoadingExam}
                            className="rounded-full bg-[#0071E3] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0077ED] disabled:opacity-50"
  >
                            {isLoadingExam ? 'Loading...' : 'Edit Exam'}
                        </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
        )}
      </div>

      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="border-b border-black/[0.08] px-6 py-5">
              <h2 className="text-lg font-semibold text-[#1D1D1F]">
                Create Examination
              </h2>
              <p className="mt-1 text-xs text-[#6E6E73]">
                Enter the basic details to create your exam.
              </p>
            </div>

            <form onSubmit={handleCreateExam} className="space-y-4 p-6">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#1D1D1F]">
                  Examination Title
                </label>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="e.g., Computer Science Mid-Term Assessment"
                  className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2.5 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[#1D1D1F]">
                  Subject / Course
                </label>
                <input
                  type="text"
                  value={newSubject}
                  onChange={(e) => setNewSubject(e.target.value)}
                  placeholder="e.g., CS-301 Algorithms"
                  className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2.5 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#1D1D1F]">
                    Duration (minutes)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={newDuration}
                    onChange={(e) =>
                      setNewDuration(Math.max(1, Number(e.target.value) || 30))
                    }
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2.5 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-[#1D1D1F]">
                    Passing Percentage (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={newPassingPct}
                    onChange={(e) =>
                      setNewPassingPct(
                        Math.min(100, Math.max(0, Number(e.target.value) || 0))
                      )
                    }
                    className="w-full rounded-xl border border-black/[0.12] bg-white px-3.5 py-2.5 text-sm text-[#1D1D1F] focus:border-[#0071E3] focus:outline-none"
                  />
                </div>
              </div>

              {createError && (
                <p className="text-sm text-red-600">{createError}</p>
              )}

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
                  className="inline-flex items-center gap-2 rounded-full bg-[#0071E3] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0077ED] disabled:opacity-60"
                >
                  {isCreating && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  Create Exam
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}
