import { getFirebaseIdToken } from './firebaseAuth';
import type {
  Exam,
  ExamStatistics,
  ExamStatus,
  PublicExam,
  Question,
  QuestionType,
  Submission,
} from '../types';

export interface AdminExamSummary extends Exam {
  submissionCount: number;
  pendingManualCount: number;
  unsyncedCount: number;
}
export interface Faculty {
  id: string;
  collegeName: string;
  facultyName: string;
  email: string;
  createdAt: string;
}

async function adminFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const idToken = await getFirebaseIdToken();
  if (!idToken) {
    throw new Error('Super Admin session expired. Please sign in again.');
  }

  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'X-Admin-Id-Token': idToken,
      ...(init?.headers || {}),
    },
  });

  if (!res.ok) {
    const payload = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(payload.error || `Request failed (${res.status})`);
  }

  return (await res.json()) as T;
}

async function publicFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers || {}),
    },
  });

  if (!res.ok) {
    const payload = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(payload.error || `Request failed (${res.status})`);
  }

  return (await res.json()) as T;
}

export const adminApi = {
    listFaculty: () =>
    adminFetch<{ faculty: Faculty[] }>('/api/admin/faculty'),

  createFaculty: (data: {
    collegeName: string;
    facultyName: string;
    email: string;
  }) =>
    adminFetch<{ faculty: Faculty }>('/api/admin/faculty', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  listExams: () => adminFetch<{ exams: AdminExamSummary[] }>('/api/admin/exams'),
  createExam: (data: Partial<Exam>) =>
    adminFetch<{ exam: Exam }>('/api/admin/exams', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  getExam: (id: string) => adminFetch<{ exam: Exam }>(`/api/admin/exams/${id}`),
  updateExam: (id: string, data: Partial<Exam>) =>
    adminFetch<{ exam: Exam }>(`/api/admin/exams/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  updateExamStatus: (id: string, status: ExamStatus) =>
    adminFetch<{ exam: Exam }>(`/api/admin/exams/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  updateWorkspaceMetadata: (id: string, data: Partial<Exam>) =>
    adminFetch<{ exam: Exam }>(`/api/admin/exams/${id}/workspace`, {
      method: 'PATCH',
      body: JSON.stringify(data),
    }),
  deleteExam: (id: string) =>
    adminFetch<{ ok: boolean }>(`/api/admin/exams/${id}`, {
      method: 'DELETE',
    }),
  uploadImage: (filename: string, mimeType: string, base64Data: string) =>
    adminFetch<{ imageUrl: string; imageName: string }>('/api/admin/uploads', {
      method: 'POST',
      body: JSON.stringify({ filename, mimeType, base64Data }),
    }),
  generateQuestions: (params: {
    topic: string;
    difficulty: string;
    count: number;
    questionTypes: QuestionType[];
    marksPerQuestion: number;
    negativeMarks: number;
    contextMaterial?: string;
  }) =>
    adminFetch<{ questions: Question[] }>('/api/ai/generate-questions', {
      method: 'POST',
      body: JSON.stringify(params),
    }),
  getResults: (examId: string) =>
    adminFetch<{ exam: Exam; submissions: Submission[]; statistics: ExamStatistics }>(
      `/api/admin/exams/${examId}/results`
    ),
  evaluateSubmission: (
    submissionId: string,
    grades: Record<string, { marksAwarded: number; evaluatorNote?: string }>
  ) =>
    adminFetch<{ submission: Submission; statistics: ExamStatistics }>(
      `/api/admin/submissions/${submissionId}/evaluate`,
      {
        method: 'PATCH',
        body: JSON.stringify({ grades }),
      }
    ),
  markSynced: (
    examId: string,
    submissionIds: string[],
    spreadsheetId?: string,
    spreadsheetUrl?: string
  ) =>
    adminFetch<{ ok: boolean; syncedAt: string }>(`/api/admin/exams/${examId}/mark-synced`, {
      method: 'POST',
      body: JSON.stringify({ submissionIds, spreadsheetId, spreadsheetUrl }),
    }),
  downloadCsv: async (examId: string, slug: string) => {
    const idToken = await getFirebaseIdToken();
    if (!idToken) throw new Error('Super Admin session expired.');
    const res = await fetch(`/api/admin/exams/${examId}/export-csv`, {
      headers: { 'X-Admin-Id-Token': idToken },
    });
    if (!res.ok) throw new Error('Failed to export CSV results.');
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}-results.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
  
};

export const facultyApi = {
  
  listExams: () =>
    facultyFetch<{ exams: AdminExamSummary[] }>('/api/faculty/exams'),

  createExam: (data: Partial<Exam>) =>
    facultyFetch<{ exam: Exam }>('/api/faculty/exams', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getExam: (id: string) =>
    facultyFetch<{ exam: Exam }>(`/api/faculty/exams/${id}`),

  updateExam: (id: string, data: Partial<Exam>) =>
    facultyFetch<{ exam: Exam }>(`/api/faculty/exams/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  updateExamStatus: (id: string, status: ExamStatus) =>
    facultyFetch<{ exam: Exam }>(`/api/faculty/exams/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  uploadImage: (filename: string, mimeType: string, base64Data: string) =>
    facultyFetch<{ imageUrl: string; imageName: string }>('/api/faculty/uploads', {
      method: 'POST',
      body: JSON.stringify({ filename, mimeType, base64Data }),
  }),

  getResults: (examId: string) =>
    facultyFetch<{
      exam: Exam;
      submissions: Submission[];
      statistics: ExamStatistics;
    }>(`/api/faculty/exams/${examId}/results`),

  downloadCsv: async (examId: string, slug: string) => {
    const idToken = await getFirebaseIdToken();
    if (!idToken) throw new Error('Faculty session expired.');

    const res = await fetch(`/api/faculty/exams/${examId}/export-csv`, {
      headers: { 'X-Admin-Id-Token': idToken },
    });
    

    if (!res.ok) throw new Error('Failed to export CSV results.');

    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug}-results.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },
};

async function facultyFetch<T>(url: string, init?: RequestInit): Promise<T> {
  const idToken = await getFirebaseIdToken();
  if (!idToken) {
    throw new Error('Faculty session expired. Please sign in again.');
  }

  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'X-Admin-Id-Token': idToken,
      ...(init?.headers || {}),
    },
  });

  if (!res.ok) {
    const payload = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(payload.error || `Request failed (${res.status})`);
  }

  return (await res.json()) as T;
}


export interface AuthenticatedUser {
  role: 'super_admin' | 'faculty';
  email: string;
  name: string;
  collegeName?: string;
}


export const authApi = {
  getCurrentUser: async (): Promise<AuthenticatedUser> => {
    const idToken = await getFirebaseIdToken();

    if (!idToken) {
      throw new Error('Please sign in again.');
    }

    const res = await fetch('/api/auth/me', {
      headers: {
        'X-Admin-Id-Token': idToken,
      },
    });

    if (!res.ok) {
      const payload = (await res.json().catch(() => ({}))) as {
        error?: string;
      };
      throw new Error(payload.error || 'Authentication failed.');
    }

    return (await res.json()) as AuthenticatedUser;
  },

  checkFacultyRegistration: async (email: string): Promise<void> => {
    const res = await fetch('/api/auth/faculty-registration-check', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email }),
    });

    if (!res.ok) {
      const payload = (await res.json().catch(() => ({}))) as {
        error?: string;
      };
      throw new Error(payload.error || 'Faculty registration check failed.');
    }
  },
};



export interface PublicOverviewExam {
  id: string;
  slug: string;
  title: string;
  subject: string;
  description: string;
  durationMinutes: number;
  totalMarks: number;
  questionCount: number;
}

export interface PublicOverview {
  openExams: PublicOverviewExam[];
  stats: {
    totalExams: number;
    openExamCount: number;
    totalSubmissions: number;
  };
}

export const publicApi = {
  getOverview: () => publicFetch<PublicOverview>('/api/public/overview'),
  getExamBySlug: (slug: string) => publicFetch<{ exam: PublicExam }>(`/api/public/exams/${slug}`),
  startExam: (slug: string, studentName: string, registerNumber: string) =>
    publicFetch<{ submission: Submission; resumed: boolean }>(`/api/public/exams/${slug}/start`, {
      method: 'POST',
      body: JSON.stringify({ studentName, registerNumber }),
    }),
  getSubmission: (submissionId: string) =>
    publicFetch<{ submission: Record<string, unknown> }>(`/api/public/submissions/${submissionId}`),
  autosave: (
    submissionId: string,
    answers: Record<
      string,
      {
        selectedOptionIds?: string[];
        textAnswer?: string;
        timeSpentSeconds?: number;
        flagged?: boolean;
      }
    >
  ) =>
    publicFetch<{ ok: boolean; savedAt: string }>(
      `/api/public/submissions/${submissionId}/autosave`,
      {
        method: 'PATCH',
        body: JSON.stringify({ answers }),
      }
    ),
  submitExam: (
    submissionId: string,
    answers: Record<
      string,
      {
        selectedOptionIds?: string[];
        textAnswer?: string;
        timeSpentSeconds?: number;
        flagged?: boolean;
      }
    >
  ) =>
    publicFetch<{
      submission: {
        id: string;
        examId: string;
        studentName: string;
        registerNumber: string;
        status: string;
        evaluationStatus: string;
        startedAt: string;
        submittedAt: string;
        totalTimeSpentSeconds: number;
        totalMarksObtained: number | null;
        maxMarks: number;
        percentage: number | null;
        passed: boolean | null;
        answeredCount: number;
      };
      showResultToStudent: boolean;
    }>(`/api/public/submissions/${submissionId}/submit`, {
      method: 'POST',
      body: JSON.stringify({ answers }),
    }),
};
