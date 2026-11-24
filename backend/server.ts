import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';
import { db } from './firebaseAdmin.ts';
import type {
  Exam,
  ExamStatistics,
  ExamStatus,
  PublicExam,
  PublicQuestion,
  Question,
  QuestionResponseRecord,
  QuestionType,
  Submission,
} from './types.ts';

const PORT = Number(process.env.PORT) || 3000;

const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const STORE_PATH = path.join(DATA_DIR, 'store.json');
const FIREBASE_CONFIG_PATH = path.resolve(process.cwd(), 'firebase-applet-config.json');

interface Faculty {
  id: string;
  collegeName: string;
  facultyName: string;
  email: string;
  createdAt: string;
}

interface StoreData {
  exams: Exam[];
  submissions: Submission[];
  faculty: Faculty[];
}


function ensureDirectories() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    const initial: StoreData = {

      exams: [],
      submissions: [],
      faculty: [],
   };
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf-8');
  }
}

ensureDirectories();

function readStore(): StoreData {
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as StoreData;
    return {
      exams: Array.isArray(parsed.exams) ? parsed.exams : [],
      submissions: Array.isArray(parsed.submissions) ? parsed.submissions : [],
      faculty: Array.isArray(parsed.faculty) ? parsed.faculty : [],
    };
  } catch {
    return { exams: [], submissions: [], faculty: [] };
  }
}

function writeStore(data: StoreData) {
  const tempPath = `${STORE_PATH}.${crypto.randomUUID()}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tempPath, STORE_PATH);
}

function loadFirebaseApiKey(): string {
  try {
    const raw = fs.readFileSync(FIREBASE_CONFIG_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as { apiKey?: string };
    return parsed.apiKey ?? '';
  } catch {
    return '';
  }
}

const FIREBASE_API_KEY = loadFirebaseApiKey();
const SUPER_ADMIN_EMAIL = (process.env.SUPER_ADMIN_EMAIL || '').trim().toLowerCase();

// Short-lived cache for verified Firebase ID tokens to avoid redundant Identity Toolkit calls
const verifiedTokenCache = new Map<string, { email: string; name: string; uid: string; expiresAt: number }>();

interface AuthenticatedAdminRequest extends Request {
  adminUser?: {
    uid: string;
    email: string;
    name: string;
  };
}
interface AuthenticatedFacultyRequest extends Request {
  facultyUser?: {
    uid: string;
    email: string;
    name: string;
    collegeName: string;
  };
}

async function requireSuperAdmin(req: AuthenticatedAdminRequest, res: Response, next: NextFunction) {
  const idToken = req.header('X-Admin-Id-Token');

  if (!idToken) {
    res.status(401).json({ error: 'Super Admin authentication required.' });
    return;
  }

  if (!SUPER_ADMIN_EMAIL) {
    res.status(500).json({ error: 'SUPER_ADMIN_EMAIL is not configured on the server.' });
    return;
  }

  const cached = verifiedTokenCache.get(idToken);

  if (cached && cached.expiresAt > Date.now()) {
    if (cached.email.toLowerCase() !== SUPER_ADMIN_EMAIL) {
      res.status(403).json({ error: 'Access denied. Super Admin privileges required.' });
      return;
    }

    req.adminUser = { uid: cached.uid, email: cached.email, name: cached.name };
    next();
    return;
  }

  try {
    if (!FIREBASE_API_KEY) {
      res.status(500).json({ error: 'Firebase configuration is missing on the server.' });
      return;
    }

    const verifyRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );

    if (!verifyRes.ok) {
      res.status(401).json({ error: 'Invalid or expired Super Admin session. Please sign in again.' });
      return;
    }

    const payload = (await verifyRes.json()) as {
      users?: Array<{ localId?: string; email?: string; displayName?: string }>;
    };

    const user = payload.users?.[0];

    if (!user?.localId || !user?.email) {
      res.status(401).json({ error: 'Unable to verify Super Admin identity.' });
      return;
    }

    if (user.email.trim().toLowerCase() !== SUPER_ADMIN_EMAIL) {
      res.status(403).json({ error: 'Access denied. Super Admin privileges required.' });
      return;
    }

    const adminInfo = {
      uid: user.localId,
      email: user.email,
      name: user.displayName || user.email,
    };

    verifiedTokenCache.set(idToken, {
      ...adminInfo,
      expiresAt: Date.now() + 5 * 60 * 1000,
    });

    req.adminUser = adminInfo;
    next();
  } catch (err) {
    console.error('Admin verification error:', err);
    res.status(500).json({ error: 'Failed to verify authentication token.' });
  }
}


async function requireFaculty(
  req: AuthenticatedFacultyRequest,
  res: Response,
  next: NextFunction
) {
  const idToken = req.header('X-Admin-Id-Token');

  if (!idToken) {
    res.status(401).json({ error: 'Faculty authentication required.' });
    return;
  }

  try {
    if (!FIREBASE_API_KEY) {
      res.status(500).json({ error: 'Firebase configuration is missing on the server.' });
      return;
    }

    const verifyRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );

    if (!verifyRes.ok) {
      res.status(401).json({ error: 'Invalid or expired login session.' });
      return;
    }

    const payload = (await verifyRes.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        displayName?: string;
        emailVerified?: boolean;
      }>;
    };

    const user = payload.users?.[0];

    if (!user?.localId || !user.email) {
      res.status(401).json({ error: 'Unable to verify faculty identity.' });
      return;
    }

    if (!user.emailVerified) {
      res.status(403).json({ error: 'Please verify your email address first.' });
      return;
    }

    const email = user.email.trim().toLowerCase();

    if (email === SUPER_ADMIN_EMAIL.trim().toLowerCase()) {
      res.status(403).json({ error: 'This route is only for Faculty accounts.' });
      return;
    }

    const store = readStore();
    const faculty = store.faculty.find(
      (f) => f.email.trim().toLowerCase() === email
    );

    if (!faculty) {
      res.status(403).json({ error: 'Faculty account is not registered.' });
      return;
    }

    req.facultyUser = {
      uid: user.localId,
      email,
      name: faculty.facultyName,
      collegeName: faculty.collegeName,
    };

    next();
  } catch (err) {
    console.error('Faculty verification error:', err);
    res.status(500).json({ error: 'Failed to verify faculty authentication.' });
  }
}

function slugify(title: string): string {
  const base = title
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'examination';
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base}-${suffix}`;
}

function calculateExamTotalMarks(questions: Question[]): number {
  return Number(
    questions.reduce((sum, q) => sum + (Number.isFinite(q.marks) ? Math.max(0, q.marks) : 0), 0).toFixed(2)
  );
}

function toPublicExam(exam: Exam): PublicExam {
  const questions: PublicQuestion[] = exam.questions.map((q) => ({
    id: q.id,
    type: q.type,
    prompt: q.prompt,
    imageUrl: q.imageUrl,
    imageName: q.imageName,
    options: q.options,
    marks: q.marks,
    negativeMarks: q.negativeMarks,
    order: q.order,
  }));

  return {
    id: exam.id,
    slug: exam.slug,
    title: exam.title,
    subject: exam.subject,
    description: exam.description,
    instructions: exam.instructions,
    durationMinutes: exam.durationMinutes,
    passingPercentage: exam.passingPercentage,
    status: exam.status,
    showResultToStudent: exam.showResultToStudent,
    questions,
    totalMarks: exam.totalMarks,
  };
}

function evaluateSubmission(exam: Exam, submission: Submission): Submission {
  const updatedAnswers: Record<string, QuestionResponseRecord> = {};
  let totalObtained = 0;
  let hasPendingManual = false;

  for (const question of exam.questions) {
    const existing = submission.answers[question.id] ?? {
      questionId: question.id,
      selectedOptionIds: [],
      textAnswer: '',
      timeSpentSeconds: 0,
      flagged: false,
      marksAwarded: null,
      isCorrect: null,
      evaluationState: 'unanswered' as const,
    };

    if (
      question.type === 'single_choice' ||
      question.type === 'true_false' ||
      question.type === 'multiple_choice'
    ) {
      const selected = [...new Set(existing.selectedOptionIds ?? [])].sort();
      const correct = [...new Set(question.correctOptionIds ?? [])].sort();

      if (selected.length === 0) {
        updatedAnswers[question.id] = {
          ...existing,
          marksAwarded: 0,
          isCorrect: false,
          evaluationState: 'unanswered',
        };
      } else {
        const isExactMatch =
          selected.length === correct.length &&
          selected.every((val, idx) => val === correct[idx]);

        const marks = isExactMatch ? question.marks : -Math.abs(question.negativeMarks || 0);
        totalObtained += marks;

        updatedAnswers[question.id] = {
          ...existing,
          marksAwarded: Number(marks.toFixed(2)),
          isCorrect: isExactMatch,
          evaluationState: isExactMatch ? 'auto_correct' : 'auto_incorrect',
        };
      }
    } else {
      // short_answer or descriptive
      const trimmedText = (existing.textAnswer ?? '').trim();
      if (existing.evaluationState === 'manual_graded' && existing.marksAwarded !== null) {
        totalObtained += existing.marksAwarded;
        updatedAnswers[question.id] = existing;
      } else if (!trimmedText) {
        updatedAnswers[question.id] = {
          ...existing,
          marksAwarded: 0,
          isCorrect: false,
          evaluationState: 'unanswered',
        };
      } else if (
        question.type === 'short_answer' &&
        question.correctTextAnswer &&
        question.correctTextAnswer.trim().toLowerCase() === trimmedText.toLowerCase()
      ) {
        totalObtained += question.marks;
        updatedAnswers[question.id] = {
          ...existing,
          marksAwarded: question.marks,
          isCorrect: true,
          evaluationState: 'auto_correct',
        };
      } else {
        hasPendingManual = true;
        updatedAnswers[question.id] = {
          ...existing,
          marksAwarded: null,
          isCorrect: null,
          evaluationState: 'pending_manual',
        };
      }
    }
  }

  const maxMarks = exam.totalMarks || calculateExamTotalMarks(exam.questions);
  const roundedObtained = Number(totalObtained.toFixed(2));
  const percentage = maxMarks > 0 ? Number(((roundedObtained / maxMarks) * 100).toFixed(2)) : 0;
  const passed = percentage >= exam.passingPercentage;

  return {
    ...submission,
    answers: updatedAnswers,
    totalMarksObtained: roundedObtained,
    maxMarks,
    percentage,
    passed,
    evaluationStatus: hasPendingManual ? 'pending_manual' : 'evaluated',
  };
}

function computeStatistics(exam: Exam, submissions: Submission[]): ExamStatistics {
  const submitted = submissions.filter((s) => s.status === 'submitted');
  if (submitted.length === 0) {
    return {
      totalSubmissions: 0,
      pendingManualCount: 0,
      averageMarks: 0,
      averagePercentage: 0,
      highestMarks: 0,
      lowestMarks: 0,
      passRate: 0,
      averageDurationSeconds: 0,
      scoreDistribution: [
        { label: '0–24%', count: 0 },
        { label: '25–49%', count: 0 },
        { label: '50–74%', count: 0 },
        { label: '75–100%', count: 0 },
      ],
      questionStats: exam.questions.map((q) => ({
        questionId: q.id,
        order: q.order,
        type: q.type,
        prompt: q.prompt,
        maxMarks: q.marks,
        averageMarks: 0,
        accuracyPercent: 0,
        averageTimeSeconds: 0,
        attemptCount: 0,
      })),
    };
  }

  const totalSubmissions = submitted.length;
  const pendingManualCount = submitted.filter((s) => s.evaluationStatus === 'pending_manual').length;
  const marksList = submitted.map((s) => s.totalMarksObtained);
  const pctList = submitted.map((s) => s.percentage);
  const passCount = submitted.filter((s) => s.passed).length;
  const durationSum = submitted.reduce((sum, s) => sum + (s.totalTimeSpentSeconds || 0), 0);

  const buckets = [0, 0, 0, 0];
  for (const pct of pctList) {
    if (pct < 25) buckets[0] += 1;
    else if (pct < 50) buckets[1] += 1;
    else if (pct < 75) buckets[2] += 1;
    else buckets[3] += 1;
  }

  const questionStats = exam.questions.map((q) => {
    let marksSum = 0;
    let gradedCount = 0;
    let fullCorrectCount = 0;
    let timeSum = 0;
    let attemptCount = 0;

    for (const sub of submitted) {
      const ans = sub.answers[q.id];
      if (!ans) continue;
      timeSum += ans.timeSpentSeconds || 0;
      const hasResponse =
        (ans.selectedOptionIds && ans.selectedOptionIds.length > 0) ||
        Boolean(ans.textAnswer && ans.textAnswer.trim());
      if (hasResponse) attemptCount += 1;
      if (ans.marksAwarded !== null && ans.marksAwarded !== undefined) {
        marksSum += ans.marksAwarded;
        gradedCount += 1;
        if (ans.marksAwarded >= q.marks && q.marks > 0) {
          fullCorrectCount += 1;
        }
      }
    }

    return {
      questionId: q.id,
      order: q.order,
      type: q.type,
      prompt: q.prompt,
      maxMarks: q.marks,
      averageMarks: gradedCount > 0 ? Number((marksSum / gradedCount).toFixed(2)) : 0,
      accuracyPercent: gradedCount > 0 ? Number(((fullCorrectCount / gradedCount) * 100).toFixed(1)) : 0,
      averageTimeSeconds: totalSubmissions > 0 ? Math.round(timeSum / totalSubmissions) : 0,
      attemptCount,
    };
  });

  return {
    totalSubmissions,
    pendingManualCount,
    averageMarks: Number((marksList.reduce((a, b) => a + b, 0) / totalSubmissions).toFixed(2)),
    averagePercentage: Number((pctList.reduce((a, b) => a + b, 0) / totalSubmissions).toFixed(1)),
    highestMarks: Math.max(...marksList),
    lowestMarks: Math.min(...marksList),
    passRate: Number(((passCount / totalSubmissions) * 100).toFixed(1)),
    averageDurationSeconds: Math.round(durationSum / totalSubmissions),
    scoreDistribution: [
      { label: '0–24%', count: buckets[0] },
      { label: '25–49%', count: buckets[1] },
      { label: '50–74%', count: buckets[2] },
      { label: '75–100%', count: buckets[3] },
    ],
    questionStats,
  };
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const str = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function formatAnswerText(question: Question, record?: QuestionResponseRecord): string {
  if (!record) return '';
  if (question.type === 'short_answer' || question.type === 'descriptive') {
    return record.textAnswer || '';
  }
  const optMap = new Map(question.options.map((o) => [o.id, o.text]));
  return (record.selectedOptionIds || [])
    .map((id) => optMap.get(id) || id)
    .join('; ');
}

function formatCorrectAnswerText(question: Question): string {
  if (question.type === 'short_answer' || question.type === 'descriptive') {
    return question.correctTextAnswer || question.gradingRubric || 'Manual evaluation';
  }
  const optMap = new Map(question.options.map((o) => [o.id, o.text]));
  return (question.correctOptionIds || [])
    .map((id) => optMap.get(id) || id)
    .join('; ');
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  // Serve uploaded question images
  app.use('/api/uploads', express.static(UPLOADS_DIR));

  // Health endpoint
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Upload question image
  app.post('/api/admin/uploads', requireSuperAdmin, (req, res) => {
    try {
      const { filename, mimeType, base64Data } = req.body as {
        filename?: string;
        mimeType?: string;
        base64Data?: string;
      };
      if (!base64Data || !mimeType) {
        res.status(400).json({ error: 'Image data and MIME type are required.' });
        return;
      }

      const allowedExt: Record<string, string> = {
        'image/png': 'png',
        'image/jpeg': 'jpg',
        'image/jpg': 'jpg',
        'image/webp': 'webp',
        'image/gif': 'gif',
        'image/svg+xml': 'svg',
      };
      const ext = allowedExt[mimeType] || 'png';
      const cleanBase64 = base64Data.replace(/^data:[^;]+;base64,/, '');
      const buffer = Buffer.from(cleanBase64, 'base64');
      if (buffer.length > 10 * 1024 * 1024) {
        res.status(400).json({ error: 'Image must be smaller than 10 MB.' });
        return;
      }

      const id = crypto.randomUUID();
      const storedName = `${id}.${ext}`;
      fs.writeFileSync(path.join(UPLOADS_DIR, storedName), buffer);

      res.json({
        imageUrl: `/api/uploads/${storedName}`,
        imageName: filename || storedName,
      });
    } catch (err) {
      console.error('Image upload error:', err);
      res.status(500).json({ error: 'Failed to store uploaded image.' });
    }
  });
  // Upload question image for Faculty
app.post('/api/faculty/uploads', requireFaculty, (req, res) => {
  try {
    const { filename, mimeType, base64Data } = req.body as {
      filename?: string;
      mimeType?: string;
      base64Data?: string;
    };

    if (!base64Data || !mimeType) {
      res.status(400).json({ error: 'Image data and MIME type are required.' });
      return;
    }

    const allowedExt: Record<string, string> = {
      'image/png': 'png',
      'image/jpeg': 'jpg',
      'image/jpg': 'jpg',
      'image/webp': 'webp',
      'image/gif': 'gif',
      'image/svg+xml': 'svg',
    };

    const ext = allowedExt[mimeType] || 'png';
    const cleanBase64 = base64Data.replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(cleanBase64, 'base64');

    if (buffer.length > 10 * 1024 * 1024) {
      res.status(400).json({ error: 'Image must be smaller than 10 MB.' });
      return;
    }

    const id = crypto.randomUUID();
    const storedName = `${id}.${ext}`;
    fs.writeFileSync(path.join(UPLOADS_DIR, storedName), buffer);

    res.json({
      imageUrl: `/api/uploads/${storedName}`,
      imageName: filename || storedName,
    });
  } catch (err) {
    console.error('Faculty image upload error:', err);
    res.status(500).json({ error: 'Failed to store uploaded image.' });
  }
});

  // AI Question Generation using @google/genai on server side
  app.post('/api/ai/generate-questions', requireSuperAdmin, async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      res.status(500).json({
        error: 'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to use AI question generation.',
      });
      return;
    }

    const {
      topic,
      difficulty = 'Intermediate',
      count = 5,
      questionTypes = ['single_choice'],
      marksPerQuestion = 2,
      negativeMarks = 0,
      contextMaterial = '',
    } = req.body as {
      topic?: string;
      difficulty?: string;
      count?: number;
      questionTypes?: QuestionType[];
      marksPerQuestion?: number;
      negativeMarks?: number;
      contextMaterial?: string;
    };

    if (!topic || !topic.trim()) {
      res.status(400).json({ error: 'Topic or syllabus prompt is required.' });
      return;
    }

    const safeCount = Math.min(Math.max(Number(count) || 3, 1), 15);
    const validTypes = (questionTypes.length > 0 ? questionTypes : ['single_choice']) as QuestionType[];

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const prompt = [
        `Generate exactly ${safeCount} high-quality academic examination questions on the topic: "${topic.trim()}".`,
        `Difficulty level: ${difficulty}.`,
        `Allowed question types: ${validTypes.join(', ')}. Distribute questions cleanly across these allowed types.`,
        contextMaterial.trim()
          ? `Base questions on the following reference material:\n"""\n${contextMaterial.trim().slice(0, 6000)}\n"""`
          : '',
        `Formatting rules for each question type:`,
        `- single_choice: provide exactly 4 distinct options and set correctOptionIndices to an array with 1 index (0-3).`,
        `- multiple_choice: provide 4 to 5 distinct options and set correctOptionIndices to an array with 2 or 3 indices.`,
        `- true_false: provide exactly 2 options ["True", "False"] and set correctOptionIndices to [0] or [1].`,
        `- short_answer: options must be [], provide a concise exact/reference answer in correctTextAnswer, and grading criteria in gradingRubric.`,
        `- descriptive: options must be [], provide an empty string for correctTextAnswer, and detailed marking rubric key points in gradingRubric.`,
        `Always provide a clear, educational explanation for the correct answer.`,
      ]
        .filter(Boolean)
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are an expert university examiner and psychometric assessment designer. Produce clear, unambiguous, rigorous questions free of trick phrasing.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                type: {
                  type: Type.STRING,
                  description:
                    'One of: single_choice, multiple_choice, true_false, short_answer, descriptive',
                },
                prompt: {
                  type: Type.STRING,
                  description: 'The examination question stem.',
                },
                options: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Answer option texts. Empty array for short_answer and descriptive.',
                },
                correctOptionIndices: {
                  type: Type.ARRAY,
                  items: { type: Type.INTEGER },
                  description: '0-based indices of correct options for objective questions.',
                },
                correctTextAnswer: {
                  type: Type.STRING,
                  description: 'Reference concise answer for short_answer questions.',
                },
                gradingRubric: {
                  type: Type.STRING,
                  description: 'Key points / rubric for manual evaluation of short_answer or descriptive questions.',
                },
                explanation: {
                  type: Type.STRING,
                  description: 'Clear explanation of why the answer is correct.',
                },
              },
              required: ['type', 'prompt', 'options', 'correctOptionIndices', 'explanation'],
            },
          },
        },
      });

      const rawText = (response.text ?? '[]').trim();
      const generated = JSON.parse(rawText) as Array<{
        type: string;
        prompt: string;
        options?: string[];
        correctOptionIndices?: number[];
        correctTextAnswer?: string;
        gradingRubric?: string;
        explanation?: string;
      }>;

      const normalized: Question[] = generated.map((item, idx) => {
        const qType: QuestionType = (
          ['single_choice', 'multiple_choice', 'true_false', 'short_answer', 'descriptive'].includes(item.type)
            ? item.type
            : validTypes[0]
        ) as QuestionType;

        let rawOpts = Array.isArray(item.options) ? item.options : [];
        if (qType === 'true_false') {
          rawOpts = ['True', 'False'];
        } else if (qType === 'short_answer' || qType === 'descriptive') {
          rawOpts = [];
        } else if (rawOpts.length < 2) {
          rawOpts = ['Option A', 'Option B', 'Option C', 'Option D'];
        }

        const options = rawOpts.map((text) => ({
          id: crypto.randomUUID(),
          text: String(text),
        }));

        const indices = Array.isArray(item.correctOptionIndices) ? item.correctOptionIndices : [0];
        const correctOptionIds =
          options.length > 0
            ? indices
                .filter((i) => Number.isInteger(i) && i >= 0 && i < options.length)
                .map((i) => options[i].id)
            : [];

        if ((qType === 'single_choice' || qType === 'true_false') && options.length > 0 && correctOptionIds.length === 0) {
          correctOptionIds.push(options[0].id);
        }

        return {
          id: crypto.randomUUID(),
          type: qType,
          prompt: item.prompt || `Generated Question ${idx + 1}`,
          options,
          correctOptionIds,
          correctTextAnswer: item.correctTextAnswer || '',
          gradingRubric: item.gradingRubric || '',
          marks: Number(marksPerQuestion) || 2,
          negativeMarks:
            qType === 'short_answer' || qType === 'descriptive' ? 0 : Math.max(0, Number(negativeMarks) || 0),
          explanation: item.explanation || '',
          order: idx + 1,
        };
      });

      res.json({ questions: normalized });
    } catch (err: unknown) {
      console.error('Gemini question generation failed:', err);
      const message = err instanceof Error ? err.message : 'AI question generation failed.';
      res.status(500).json({ error: message });
    }
  });

  // Admin: List all exams with summary counts
  app.get('/api/admin/exams', requireSuperAdmin, (_req, res) => {
    const store = readStore();
    const list = store.exams
      .map((exam) => {
        const subs = store.submissions.filter((s) => s.examId === exam.id && s.status === 'submitted');
        const pendingManual = subs.filter((s) => s.evaluationStatus === 'pending_manual').length;
        const unsyncedCount = subs.filter((s) => !s.syncedToSheet).length;
        return {
          ...exam,
          submissionCount: subs.length,
          pendingManualCount: pendingManual,
          unsyncedCount,
        };
      })
      .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());

    res.json({ exams: list });
  });

  // Faculty: List only exams created by the signed-in faculty member
  app.get('/api/faculty/exams', requireFaculty, (req: AuthenticatedFacultyRequest, res) => {
    const store = readStore();

    const facultyEmail = req.facultyUser!.email.toLowerCase();

    const list = store.exams
      .filter(
        (exam) => exam.createdByEmail.trim().toLowerCase() === facultyEmail
      )
      .map((exam) => {
        const subs = store.submissions.filter(
          (s) => s.examId === exam.id && s.status === 'submitted'
        );

        const pendingManual = subs.filter(
          (s) => s.evaluationStatus === 'pending_manual'
        ).length;

        const unsyncedCount = subs.filter(
          (s) => !s.syncedToSheet
        ).length;

        return {
          ...exam,
          submissionCount: subs.length,
          pendingManualCount: pendingManual,
          unsyncedCount,
        };
      })
      .sort(
        (a, b) =>
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );

    res.json({ exams: list });
  });

  // Faculty: Get a single exam owned by the signed-in faculty member
  app.get('/api/faculty/exams/:id', requireFaculty, (req: AuthenticatedFacultyRequest, res) => {
    const store = readStore();

    const exam = store.exams.find(
      (e) =>
        e.id === req.params.id &&
        e.createdByEmail.trim().toLowerCase() ===
          req.facultyUser!.email.toLowerCase()
    );

    if (!exam) {
      res.status(404).json({ error: 'Examination not found.' });
      return;
    }

    res.json({ exam });
  });

  // Faculty: Update an exam and its questions
  app.put('/api/faculty/exams/:id', requireFaculty, (req: AuthenticatedFacultyRequest, res) => {
    const store = readStore();

    const idx = store.exams.findIndex(
      (e) =>
        e.id === req.params.id &&
        e.createdByEmail.trim().toLowerCase() ===
          req.facultyUser!.email.toLowerCase()
    );

    if (idx === -1) {
      res.status(404).json({ error: 'Examination not found.' });
      return;
    }

    const existing = store.exams[idx];
    const body = req.body as Partial<Exam>;

    const questions = Array.isArray(body.questions)
      ? body.questions.map((q, i) => ({
          ...q,
          id: q.id || crypto.randomUUID(),
          order: i + 1,
          marks: Math.max(0, Number(q.marks) || 0),
          negativeMarks: Math.max(0, Number(q.negativeMarks) || 0),
        }))
      : existing.questions;

    const updated: Exam = {
      ...existing,
      title: body.title !== undefined ? body.title.trim() || existing.title : existing.title,
      subject: body.subject !== undefined ? body.subject.trim() : existing.subject,
      description: body.description !== undefined ? body.description.trim() : existing.description,
      instructions: body.instructions !== undefined ? body.instructions.trim() : existing.instructions,
      durationMinutes:
        body.durationMinutes !== undefined
          ? Math.max(1, Number(body.durationMinutes) || 30)
          : existing.durationMinutes,
      passingPercentage:
        body.passingPercentage !== undefined
          ? Math.min(100, Math.max(0, Number(body.passingPercentage) || 0))
          : existing.passingPercentage,
      shuffleQuestions:
        body.shuffleQuestions !== undefined ? Boolean(body.shuffleQuestions) : existing.shuffleQuestions,
      showResultToStudent:
        body.showResultToStudent !== undefined ? Boolean(body.showResultToStudent) : existing.showResultToStudent,
      questions,
      totalMarks: calculateExamTotalMarks(questions),
      updatedAt: new Date().toISOString(),
    };

    store.exams[idx] = updated;
    writeStore(store);

    res.json({ exam: updated });
  });

  // Faculty: Open, close, or save an exam as draft
  app.patch('/api/faculty/exams/:id/status', requireFaculty, (req: AuthenticatedFacultyRequest, res) => {
    const { status } = req.body as { status?: ExamStatus };

    if (!status || !['draft', 'open', 'closed'].includes(status)) {
      res.status(400).json({
        error: 'Invalid status. Expected draft, open, or closed.',
      });
      return;
    }

    const store = readStore();

    const idx = store.exams.findIndex(
      (e) =>
        e.id === req.params.id &&
        e.createdByEmail.trim().toLowerCase() ===
          req.facultyUser!.email.toLowerCase()
    );

    if (idx === -1) {
      res.status(404).json({ error: 'Examination not found.' });
      return;
    }

    const exam = store.exams[idx];

    if (status === 'open' && exam.questions.length === 0) {
      res.status(400).json({
        error: 'Add at least one question before opening the examination.',
      });
      return;
    }

    const now = new Date().toISOString();

    store.exams[idx] = {
      ...exam,
      status,
      publishedAt:
        status === 'open' && !exam.publishedAt ? now : exam.publishedAt,
      updatedAt: now,
    };

    writeStore(store);

    res.json({ exam: store.exams[idx] });
  });

  // Faculty: View results for their own exam
  app.get('/api/faculty/exams/:id/results', requireFaculty, (req: AuthenticatedFacultyRequest, res) => {
    const store = readStore();

    const exam = store.exams.find(
      (e) =>
        e.id === req.params.id &&
        e.createdByEmail.trim().toLowerCase() ===
          req.facultyUser!.email.toLowerCase()
    );

    if (!exam) {
      res.status(404).json({ error: 'Examination not found.' });
      return;
    }

    const submissions = store.submissions
      .filter(
        (s) => s.examId === exam.id && s.status === 'submitted'
      )
      .sort(
        (a, b) =>
          new Date(b.submittedAt || b.startedAt).getTime() -
          new Date(a.submittedAt || a.startedAt).getTime()
      );

    const statistics = computeStatistics(exam, submissions);

    res.json({ exam, submissions, statistics });
  });


  // Faculty: Export results for their own exam as CSV
  app.get('/api/faculty/exams/:id/export-csv', requireFaculty, (req: AuthenticatedFacultyRequest, res) => {
    const store = readStore();

    const exam = store.exams.find(
      (e) =>
        e.id === req.params.id &&
        e.createdByEmail.trim().toLowerCase() ===
          req.facultyUser!.email.toLowerCase()
    );

    if (!exam) {
      res.status(404).json({ error: 'Examination not found.' });
      return;
    }

    const submissions = store.submissions.filter(
      (s) => s.examId === exam.id && s.status === 'submitted'
    );

    const headers = [
      'Submission ID',
      'Student Name',
      'Register Number',
      'Start Time',
      'Submission Time',
      'Total Duration (s)',
      'Total Marks Obtained',
      'Max Marks',
      'Percentage (%)',
      'Result',
      'Evaluation Status',
    ];

    exam.questions.forEach((_q, idx) => {
      const qNum = idx + 1;
      headers.push(
        `Q${qNum} Student Answer`,
        `Q${qNum} Correct Answer`,
        `Q${qNum} Marks Obtained`,
        `Q${qNum} Time Spent (s)`
      );
    });

    const rows = [headers.map(escapeCsvCell).join(',')];

    for (const sub of submissions) {
      const row: Array<string | number> = [
        sub.id,
        sub.studentName,
        sub.registerNumber,
        sub.startedAt,
        sub.submittedAt || '',
        sub.totalTimeSpentSeconds,
        sub.totalMarksObtained,
        sub.maxMarks,
        sub.percentage,
        sub.passed ? 'Pass' : 'Needs Review',
        sub.evaluationStatus,
      ];

      for (const q of exam.questions) {
        const ans = sub.answers[q.id];
        row.push(
          formatAnswerText(q, ans),
          formatCorrectAnswerText(q),
          ans?.marksAwarded ?? 'Pending',
          ans?.timeSpentSeconds ?? 0
        );
      }

      rows.push(row.map(escapeCsvCell).join(','));
    }

    const safeFile = exam.slug.replace(/[^a-z0-9-_]/gi, '_');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${safeFile}-results.csv"`
    );
    res.send(rows.join('\n'));
  });






  // Faculty: Create a new exam
  app.post('/api/faculty/exams', requireFaculty, (req: AuthenticatedFacultyRequest, res) => {
    const body = req.body as Partial<Exam>;
    const title = (body.title || '').trim() || 'Untitled Examination';

    const questions = Array.isArray(body.questions)
      ? body.questions.map((q, idx) => ({ ...q, order: idx + 1 }))
      : [];

    const now = new Date().toISOString();

    const exam: Exam = {
      id: crypto.randomUUID(),
      slug: slugify(title),
      title,
      subject: (body.subject || '').trim() || 'General Assessment',
      description: (body.description || '').trim(),
      instructions:
        (body.instructions || '').trim() ||
        'Read each question carefully. Your answers are saved automatically as you navigate. Submit before the timer expires.',
      durationMinutes: Math.max(1, Number(body.durationMinutes) || 30),
      passingPercentage: Math.min(
        100,
        Math.max(0, Number(body.passingPercentage) || 40)
      ),
      status: 'draft',
      shuffleQuestions: Boolean(body.shuffleQuestions),
      showResultToStudent: body.showResultToStudent !== false,
      questions,
      totalMarks: calculateExamTotalMarks(questions),
      createdByEmail: req.facultyUser!.email,
      createdByName: req.facultyUser!.name,
      createdAt: now,
      updatedAt: now,
    };

    const store = readStore();
    store.exams.push(exam);
    writeStore(store);

    res.status(201).json({ exam });
  });



  // Admin: Create new exam
  app.post('/api/admin/exams', requireSuperAdmin, (req: AuthenticatedAdminRequest, res) => {
    const body = req.body as Partial<Exam>;
    const title = (body.title || '').trim() || 'Untitled Examination';
    const questions = Array.isArray(body.questions)
      ? body.questions.map((q, idx) => ({ ...q, order: idx + 1 }))
      : [];

    const now = new Date().toISOString();
    const exam: Exam = {
      id: crypto.randomUUID(),
      slug: slugify(title),
      title,
      subject: (body.subject || '').trim() || 'General Assessment',
      description: (body.description || '').trim(),
      instructions:
        (body.instructions || '').trim() ||
        'Read each question carefully. Your answers are saved automatically as you navigate. Submit before the timer expires.',
      durationMinutes: Math.max(1, Number(body.durationMinutes) || 30),
      passingPercentage: Math.min(100, Math.max(0, Number(body.passingPercentage) || 40)),
      status: 'draft',
      shuffleQuestions: Boolean(body.shuffleQuestions),
      showResultToStudent: body.showResultToStudent !== false,
      questions,
      totalMarks: calculateExamTotalMarks(questions),
      createdByEmail: req.adminUser?.email || '',
      createdByName: req.adminUser?.name || 'Super Admin',
      createdAt: now,
      updatedAt: now,
    };

    const store = readStore();
    store.exams.push(exam);
    writeStore(store);

    res.status(201).json({ exam });
  });

  // Super Admin: Get all Faculty
  // Super Admin: Get all Faculty from Firestore
app.get('/api/admin/faculty', requireSuperAdmin, async (_req, res) => {
  try {
    const snapshot = await db.collection('faculty')
      .orderBy('createdAt', 'desc')
      .get();

    const faculty = snapshot.docs.map((doc) => doc.data());

    res.json({ faculty });
  } catch (error) {
    console.error('Failed to fetch faculty:', error);
    res.status(500).json({ error: 'Failed to fetch faculty.' });
  }
});

// Check whether an email is registered as Faculty in Firestore
app.post('/api/auth/faculty-registration-check', async (req, res) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();

    if (!email || !/^[^\s@]+@gmail\.com$/i.test(email)) {
      res.status(400).json({
        error: 'Please enter a valid Gmail address.',
      });
      return;
    }

    const facultyRef = db.collection('faculty').doc(email);
    const facultySnapshot = await facultyRef.get();

    if (!facultySnapshot.exists) {
      res.status(403).json({
        error: 'This Gmail is not registered by the Super Admin.',
      });
      return;
    }

    res.json({ eligible: true });
  } catch (error) {
    console.error('Faculty registration check failed:', error);
    res.status(500).json({
      error: 'Failed to check faculty registration.',
    });
  }
});

// Authentication: Identify Super Admin or registered Faculty
app.get('/api/auth/me', async (req, res) => {
  const idToken = req.header('X-Admin-Id-Token');

  if (!idToken) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }

  if (!FIREBASE_API_KEY) {
    res.status(500).json({ error: 'Firebase configuration is missing.' });
    return;
  }

  try {
    const verifyRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(FIREBASE_API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );

    if (!verifyRes.ok) {
      res.status(401).json({ error: 'Invalid or expired login session.' });
      return;
    }

    const payload = (await verifyRes.json()) as {
      users?: Array<{
        localId?: string;
        email?: string;
        displayName?: string;
        emailVerified?: boolean;
      }>;
    };

    const user = payload.users?.[0];

    if (!user?.localId || !user.email) {
      res.status(401).json({ error: 'Unable to verify user identity.' });
      return;
    }

    if (!user.emailVerified) {
      res.status(403).json({
        error: 'Please verify your email address first.',
      });
      return;
    }

    const email = user.email.trim().toLowerCase();

    // Check Super Admin first
    if (email === SUPER_ADMIN_EMAIL.trim().toLowerCase()) {
      res.json({
        role: 'super_admin',
        email,
        name: user.displayName || email,
      });
      return;
    }

    // Check whether Faculty exists in Firestore
    const facultySnapshot = await db
      .collection('faculty')
      .doc(email)
      .get();

    if (!facultySnapshot.exists) {
      res.status(403).json({
        error: 'Your Gmail is not registered by the Super Admin.',
      });
      return;
    }

    const faculty = facultySnapshot.data();

    res.json({
      role: 'faculty',
      email,
      name: faculty?.facultyName || user.displayName || email,
      collegeName: faculty?.collegeName || '',
    });
  } catch (err) {
    console.error('User authentication error:', err);
    res.status(500).json({
      error: 'Failed to verify user authentication.',
    });
  }
});


  // Super Admin: Create Faculty
  // Super Admin: Create Faculty in Firestore
app.post('/api/admin/faculty', requireSuperAdmin, async (req, res) => {
  try {
    const body = req.body as {
      collegeName?: string;
      facultyName?: string;
      email?: string;
    };

    const collegeName = (body.collegeName || '').trim();
    const facultyName = (body.facultyName || '').trim();
    const email = (body.email || '').trim().toLowerCase();

    if (!collegeName || !facultyName || !email) {
      res.status(400).json({
        error: 'College name, faculty name, and Gmail are required.',
      });
      return;
    }

    if (!/^[^\s@]+@gmail\.com$/i.test(email)) {
      res.status(400).json({
        error: 'Please enter a valid Gmail address.',
      });
      return;
    }

    const facultyRef = db.collection('faculty').doc(email);
    const existing = await facultyRef.get();

    if (existing.exists) {
      res.status(409).json({
        error: 'A faculty member with this Gmail already exists.',
      });
      return;
    }

    const faculty = {
      id: crypto.randomUUID(),
      collegeName,
      facultyName,
      email,
      createdAt: new Date().toISOString(),
    };

    await facultyRef.set(faculty);

    res.status(201).json({ faculty });
  } catch (error) {
    console.error('Failed to create faculty:', error);
    res.status(500).json({ error: 'Failed to create faculty.' });
  }
});

  // Admin: Update exam & questions
  app.put('/api/admin/exams/:id', requireSuperAdmin, (req, res) => {
    const store = readStore();
    const idx = store.exams.findIndex((e) => e.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Examination not found.' });
      return;
    }

    const existing = store.exams[idx];
    const body = req.body as Partial<Exam>;
    const questions = Array.isArray(body.questions)
      ? body.questions.map((q, i) => ({
          ...q,
          id: q.id || crypto.randomUUID(),
          order: i + 1,
          marks: Math.max(0, Number(q.marks) || 0),
          negativeMarks: Math.max(0, Number(q.negativeMarks) || 0),
        }))
      : existing.questions;

    const updated: Exam = {
      ...existing,
      title: body.title !== undefined ? body.title.trim() || existing.title : existing.title,
      subject: body.subject !== undefined ? body.subject.trim() : existing.subject,
      description: body.description !== undefined ? body.description.trim() : existing.description,
      instructions: body.instructions !== undefined ? body.instructions.trim() : existing.instructions,
      durationMinutes:
        body.durationMinutes !== undefined
          ? Math.max(1, Number(body.durationMinutes) || 30)
          : existing.durationMinutes,
      passingPercentage:
        body.passingPercentage !== undefined
          ? Math.min(100, Math.max(0, Number(body.passingPercentage) || 0))
          : existing.passingPercentage,
      shuffleQuestions:
        body.shuffleQuestions !== undefined ? Boolean(body.shuffleQuestions) : existing.shuffleQuestions,
      showResultToStudent:
        body.showResultToStudent !== undefined ? Boolean(body.showResultToStudent) : existing.showResultToStudent,
      questions,
      totalMarks: calculateExamTotalMarks(questions),
      updatedAt: new Date().toISOString(),
    };

    store.exams[idx] = updated;
    writeStore(store);
    res.json({ exam: updated });
  });

  // Admin: Update exam status (open / closed / draft)
  app.patch('/api/admin/exams/:id/status', requireSuperAdmin, (req, res) => {
    const { status } = req.body as { status?: ExamStatus };
    if (!status || !['draft', 'open', 'closed'].includes(status)) {
      res.status(400).json({ error: 'Invalid status. Expected draft, open, or closed.' });
      return;
    }

    const store = readStore();
    const idx = store.exams.findIndex((e) => e.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Examination not found.' });
      return;
    }

    const exam = store.exams[idx];
    if (status === 'open' && exam.questions.length === 0) {
      res.status(400).json({ error: 'Add at least one question before opening the examination.' });
      return;
    }

    const now = new Date().toISOString();
    store.exams[idx] = {
      ...exam,
      status,
      publishedAt: status === 'open' && !exam.publishedAt ? now : exam.publishedAt,
      updatedAt: now,
    };
    writeStore(store);
    res.json({ exam: store.exams[idx] });
  });

  // Admin: Save Google Drive & Sheets linkage metadata
  app.patch('/api/admin/exams/:id/workspace', requireSuperAdmin, (req, res) => {
    const store = readStore();
    const idx = store.exams.findIndex((e) => e.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Examination not found.' });
      return;
    }

    const patch = req.body as Partial<
      Pick<
        Exam,
        | 'driveRootFolderId'
        | 'driveExamFolderId'
        | 'driveExamFolderUrl'
        | 'driveImagesFolderId'
        | 'drivePaperJsonFileId'
        | 'drivePaperDocFileId'
        | 'drivePaperDocUrl'
        | 'driveLastSavedAt'
        | 'spreadsheetId'
        | 'spreadsheetUrl'
        | 'sheetsLastSyncedAt'
        | 'questions'
      >
    >;

    const existing = store.exams[idx];
    store.exams[idx] = {
      ...existing,
      ...patch,
      questions: Array.isArray(patch.questions) ? patch.questions : existing.questions,
      updatedAt: new Date().toISOString(),
    };
    writeStore(store);
    res.json({ exam: store.exams[idx] });
  });

  // Admin: Delete exam
  app.delete('/api/admin/exams/:id', requireSuperAdmin, (req, res) => {
    const store = readStore();
    const exists = store.exams.some((e) => e.id === req.params.id);
    if (!exists) {
      res.status(404).json({ error: 'Examination not found.' });
      return;
    }

    store.exams = store.exams.filter((e) => e.id !== req.params.id);
    store.submissions = store.submissions.filter((s) => s.examId !== req.params.id);
    writeStore(store);
    res.json({ ok: true });
  });

  // Admin: Get exam results & statistics
  app.get('/api/admin/exams/:id/results', requireSuperAdmin, (req, res) => {
    const store = readStore();
    const exam = store.exams.find((e) => e.id === req.params.id);
    if (!exam) {
      res.status(404).json({ error: 'Examination not found.' });
      return;
    }

    const submissions = store.submissions
      .filter((s) => s.examId === exam.id && s.status === 'submitted')
      .sort((a, b) => new Date(b.submittedAt || b.startedAt).getTime() - new Date(a.submittedAt || a.startedAt).getTime());

    const statistics = computeStatistics(exam, submissions);
    res.json({ exam, submissions, statistics });
  });

  // Admin: Manually evaluate/grade question answers
  app.patch('/api/admin/submissions/:submissionId/evaluate', requireSuperAdmin, (req, res) => {
    const { grades } = req.body as {
      grades?: Record<string, { marksAwarded: number; evaluatorNote?: string }>;
    };
    if (!grades || typeof grades !== 'object') {
      res.status(400).json({ error: 'Grades payload is required.' });
      return;
    }

    const store = readStore();
    const subIdx = store.submissions.findIndex((s) => s.id === req.params.submissionId);
    if (subIdx === -1) {
      res.status(404).json({ error: 'Submission not found.' });
      return;
    }

    const submission = store.submissions[subIdx];
    const exam = store.exams.find((e) => e.id === submission.examId);
    if (!exam) {
      res.status(404).json({ error: 'Associated examination not found.' });
      return;
    }

    const updatedAnswers = { ...submission.answers };
    for (const [questionId, grade] of Object.entries(grades)) {
      const q = exam.questions.find((item) => item.id === questionId);
      if (!q) continue;
      const clampedMarks = Math.max(-Math.abs(q.negativeMarks || 0), Math.min(q.marks, Number(grade.marksAwarded) || 0));
      const prev = updatedAnswers[questionId] ?? {
        questionId,
        selectedOptionIds: [],
        textAnswer: '',
        timeSpentSeconds: 0,
        flagged: false,
        marksAwarded: null,
        isCorrect: null,
        evaluationState: 'manual_graded' as const,
      };
      updatedAnswers[questionId] = {
        ...prev,
        marksAwarded: Number(clampedMarks.toFixed(2)),
        isCorrect: clampedMarks >= q.marks && q.marks > 0,
        evaluationState: 'manual_graded',
        evaluatorNote: grade.evaluatorNote ?? prev.evaluatorNote,
      };
    }

    const reevaluated = evaluateSubmission(exam, {
      ...submission,
      answers: updatedAnswers,
      syncedToSheet: false,
    });

    store.submissions[subIdx] = reevaluated;
    writeStore(store);

    const examSubs = store.submissions.filter((s) => s.examId === exam.id && s.status === 'submitted');
    const statistics = computeStatistics(exam, examSubs);
    res.json({ submission: reevaluated, statistics });
  });

  // Admin: Mark submissions as synced to Google Sheets
  app.post('/api/admin/exams/:id/mark-synced', requireSuperAdmin, (req, res) => {
    const { submissionIds, spreadsheetId, spreadsheetUrl } = req.body as {
      submissionIds?: string[];
      spreadsheetId?: string;
      spreadsheetUrl?: string;
    };
    const store = readStore();
    const now = new Date().toISOString();

    const idSet = new Set(submissionIds || []);
    store.submissions = store.submissions.map((sub) => {
      if (sub.examId === req.params.id && (idSet.size === 0 || idSet.has(sub.id))) {
        return { ...sub, syncedToSheet: true, lastSyncedAt: now };
      }
      return sub;
    });

    const examIdx = store.exams.findIndex((e) => e.id === req.params.id);
    if (examIdx !== -1) {
      store.exams[examIdx] = {
        ...store.exams[examIdx],
        spreadsheetId: spreadsheetId || store.exams[examIdx].spreadsheetId,
        spreadsheetUrl: spreadsheetUrl || store.exams[examIdx].spreadsheetUrl,
        sheetsLastSyncedAt: now,
      };
    }

    writeStore(store);
    res.json({ ok: true, syncedAt: now });
  });

  // Admin: Download CSV results
  app.get('/api/admin/exams/:id/export-csv', requireSuperAdmin, (req, res) => {
    const store = readStore();
    const exam = store.exams.find((e) => e.id === req.params.id);
    if (!exam) {
      res.status(404).json({ error: 'Examination not found.' });
      return;
    }

    const submissions = store.submissions.filter((s) => s.examId === exam.id && s.status === 'submitted');
    const headers = [
      'Submission ID',
      'Student Name',
      'Register Number',
      'Start Time',
      'Submission Time',
      'Total Duration (s)',
      'Total Marks Obtained',
      'Max Marks',
      'Percentage (%)',
      'Result',
      'Evaluation Status',
    ];

    exam.questions.forEach((_q, idx) => {
      const qNum = idx + 1;
      headers.push(
        `Q${qNum} Student Answer`,
        `Q${qNum} Correct Answer`,
        `Q${qNum} Marks Obtained`,
        `Q${qNum} Time Spent (s)`
      );
    });

    const rows = [headers.map(escapeCsvCell).join(',')];

    for (const sub of submissions) {
      const row: Array<string | number> = [
        sub.id,
        sub.studentName,
        sub.registerNumber,
        sub.startedAt,
        sub.submittedAt || '',
        sub.totalTimeSpentSeconds,
        sub.totalMarksObtained,
        sub.maxMarks,
        sub.percentage,
        sub.passed ? 'Pass' : 'Needs Review',
        sub.evaluationStatus,
      ];

      for (const q of exam.questions) {
        const ans = sub.answers[q.id];
        row.push(
          formatAnswerText(q, ans),
          formatCorrectAnswerText(q),
          ans?.marksAwarded ?? 'Pending',
          ans?.timeSpentSeconds ?? 0
        );
      }
      rows.push(row.map(escapeCsvCell).join(','));
    }

    const safeFile = exam.slug.replace(/[^a-z0-9-_]/gi, '_');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${safeFile}-results.csv"`);
    res.send(rows.join('\n'));
  });

  // PUBLIC STUDENT ROUTES (NO LOGIN REQUIRED)

  // Public: Home page overview (open exam directory + live platform totals, no answer keys)
  app.get('/api/public/overview', (_req, res) => {
    const store = readStore();
    const openExams = store.exams
      .filter((e) => e.status === 'open')
      .map((e) => ({
        id: e.id,
        slug: e.slug,
        title: e.title,
        subject: e.subject,
        description: e.description,
        durationMinutes: e.durationMinutes,
        totalMarks: e.totalMarks || calculateExamTotalMarks(e.questions),
        questionCount: e.questions.length,
      }));

    const submittedCount = store.submissions.filter((s) => s.status === 'submitted').length;

    res.json({
      openExams,
      stats: {
        totalExams: store.exams.length,
        openExamCount: openExams.length,
        totalSubmissions: submittedCount,
      },
    });
  });

  // Public: Fetch exam metadata & questions (without answer keys)
  app.get('/api/public/exams/:slug', (req, res) => {
    const store = readStore();
    const exam = store.exams.find((e) => e.slug === req.params.slug || e.id === req.params.slug);
    if (!exam) {
      res.status(404).json({ error: 'Examination link not found or no longer exists.' });
      return;
    }

    res.json({ exam: toPublicExam(exam) });
  });

  // Public: Start or resume student examination session
  app.post('/api/public/exams/:slug/start', (req, res) => {
    const { studentName, registerNumber } = req.body as {
      studentName?: string;
      registerNumber?: string;
    };

    const cleanName = (studentName || '').trim();
    const cleanReg = (registerNumber || '').trim();
    if (!cleanName || !cleanReg) {
      res.status(400).json({ error: 'Full Name and Register Number are required to begin.' });
      return;
    }

    const store = readStore();
    const exam = store.exams.find((e) => e.slug === req.params.slug || e.id === req.params.slug);
    if (!exam) {
      res.status(404).json({ error: 'Examination not found.' });
      return;
    }

    if (exam.status !== 'open') {
      res.status(403).json({ error: 'This examination is currently closed and not accepting new attempts.' });
      return;
    }

    const normalizedReg = cleanReg.toLowerCase();
    const existingSubmitted = store.submissions.find(
      (s) => s.examId === exam.id && s.registerNumber.toLowerCase() === normalizedReg && s.status === 'submitted'
    );
    if (existingSubmitted) {
      res.status(409).json({
        error: `Register number "${cleanReg}" has already completed this examination.`,
        completedSubmission: {
          id: existingSubmitted.id,
          submittedAt: existingSubmitted.submittedAt,
        },
      });
      return;
    }

    const existingInProgress = store.submissions.find(
      (s) => s.examId === exam.id && s.registerNumber.toLowerCase() === normalizedReg && s.status === 'in_progress'
    );
    if (existingInProgress) {
      res.json({ submission: existingInProgress, resumed: true });
      return;
    }

    const initialAnswers: Record<string, QuestionResponseRecord> = {};
    for (const q of exam.questions) {
      initialAnswers[q.id] = {
        questionId: q.id,
        selectedOptionIds: [],
        textAnswer: '',
        timeSpentSeconds: 0,
        flagged: false,
        marksAwarded: null,
        isCorrect: null,
        evaluationState: 'unanswered',
      };
    }

    const submission: Submission = {
      id: crypto.randomUUID(),
      examId: exam.id,
      studentName: cleanName,
      registerNumber: cleanReg,
      status: 'in_progress',
      evaluationStatus: 'auto_graded',
      startedAt: new Date().toISOString(),
      totalTimeSpentSeconds: 0,
      answers: initialAnswers,
      totalMarksObtained: 0,
      maxMarks: exam.totalMarks || calculateExamTotalMarks(exam.questions),
      percentage: 0,
      passed: false,
      syncedToSheet: false,
    };

    store.submissions.push(submission);
    writeStore(store);

    res.status(201).json({ submission, resumed: false });
  });

  // Public: Fetch submission state (for resuming or viewing confirmation receipt)
  app.get('/api/public/submissions/:submissionId', (req, res) => {
    const store = readStore();
    const submission = store.submissions.find((s) => s.id === req.params.submissionId);
    if (!submission) {
      res.status(404).json({ error: 'Examination session not found.' });
      return;
    }

    const exam = store.exams.find((e) => e.id === submission.examId);
    if (!exam) {
      res.status(404).json({ error: 'Examination not found.' });
      return;
    }

    // If still in progress, never return graded answers
    res.json({
      submission:
        submission.status === 'submitted'
          ? {
              id: submission.id,
              examId: submission.examId,
              studentName: submission.studentName,
              registerNumber: submission.registerNumber,
              status: submission.status,
              evaluationStatus: submission.evaluationStatus,
              startedAt: submission.startedAt,
              submittedAt: submission.submittedAt,
              totalTimeSpentSeconds: submission.totalTimeSpentSeconds,
              totalMarksObtained: exam.showResultToStudent ? submission.totalMarksObtained : null,
              maxMarks: submission.maxMarks,
              percentage: exam.showResultToStudent ? submission.percentage : null,
              passed: exam.showResultToStudent ? submission.passed : null,
              answeredCount: Object.values(submission.answers).filter(
                (a) => a.selectedOptionIds.length > 0 || Boolean(a.textAnswer?.trim())
              ).length,
            }
          : submission,
    });
  });

  // Public: Auto-save answers and per-question time spent
  app.patch('/api/public/submissions/:submissionId/autosave', (req, res) => {
    const { answers } = req.body as {
      answers?: Record<
        string,
        {
          selectedOptionIds?: string[];
          textAnswer?: string;
          timeSpentSeconds?: number;
          flagged?: boolean;
        }
      >;
    };

    const store = readStore();
    const idx = store.submissions.findIndex((s) => s.id === req.params.submissionId);
    if (idx === -1) {
      res.status(404).json({ error: 'Submission session not found.' });
      return;
    }

    const existing = store.submissions[idx];
    if (existing.status === 'submitted') {
      res.status(409).json({ error: 'Examination has already been submitted.' });
      return;
    }

    const mergedAnswers = { ...existing.answers };
    if (answers && typeof answers === 'object') {
      for (const [qId, incoming] of Object.entries(answers)) {
        const prev = mergedAnswers[qId] ?? {
          questionId: qId,
          selectedOptionIds: [],
          textAnswer: '',
          timeSpentSeconds: 0,
          flagged: false,
          marksAwarded: null,
          isCorrect: null,
          evaluationState: 'unanswered' as const,
        };
        mergedAnswers[qId] = {
          ...prev,
          selectedOptionIds: Array.isArray(incoming.selectedOptionIds)
            ? incoming.selectedOptionIds
            : prev.selectedOptionIds,
          textAnswer: incoming.textAnswer !== undefined ? incoming.textAnswer : prev.textAnswer,
          timeSpentSeconds:
            incoming.timeSpentSeconds !== undefined
              ? Math.max(prev.timeSpentSeconds, Math.round(incoming.timeSpentSeconds))
              : prev.timeSpentSeconds,
          flagged: incoming.flagged !== undefined ? Boolean(incoming.flagged) : prev.flagged,
        };
      }
    }

    const totalTimeSpentSeconds = Object.values(mergedAnswers).reduce(
      (sum, a) => sum + (a.timeSpentSeconds || 0),
      0
    );

    store.submissions[idx] = {
      ...existing,
      answers: mergedAnswers,
      totalTimeSpentSeconds,
    };
    writeStore(store);

    res.json({ ok: true, savedAt: new Date().toISOString() });
  });

  // Public: Submit examination & auto-evaluate objective questions
  app.post('/api/public/submissions/:submissionId/submit', (req, res) => {
    const { answers } = req.body as {
      answers?: Record<
        string,
        {
          selectedOptionIds?: string[];
          textAnswer?: string;
          timeSpentSeconds?: number;
          flagged?: boolean;
        }
      >;
    };

    const store = readStore();
    const idx = store.submissions.findIndex((s) => s.id === req.params.submissionId);
    if (idx === -1) {
      res.status(404).json({ error: 'Submission session not found.' });
      return;
    }

    const existing = store.submissions[idx];
    const exam = store.exams.find((e) => e.id === existing.examId);
    if (!exam) {
      res.status(404).json({ error: 'Examination not found.' });
      return;
    }

    if (existing.status === 'submitted') {
      res.json({ submission: existing, showResultToStudent: exam.showResultToStudent });
      return;
    }

    const mergedAnswers = { ...existing.answers };
    if (answers && typeof answers === 'object') {
      for (const [qId, incoming] of Object.entries(answers)) {
        const prev = mergedAnswers[qId] ?? {
          questionId: qId,
          selectedOptionIds: [],
          textAnswer: '',
          timeSpentSeconds: 0,
          flagged: false,
          marksAwarded: null,
          isCorrect: null,
          evaluationState: 'unanswered' as const,
        };
        mergedAnswers[qId] = {
          ...prev,
          selectedOptionIds: Array.isArray(incoming.selectedOptionIds)
            ? incoming.selectedOptionIds
            : prev.selectedOptionIds,
          textAnswer: incoming.textAnswer !== undefined ? incoming.textAnswer : prev.textAnswer,
          timeSpentSeconds:
            incoming.timeSpentSeconds !== undefined
              ? Math.max(prev.timeSpentSeconds, Math.round(incoming.timeSpentSeconds))
              : prev.timeSpentSeconds,
          flagged: incoming.flagged !== undefined ? Boolean(incoming.flagged) : prev.flagged,
        };
      }
    }

    const now = new Date().toISOString();
    const elapsedByClock = Math.max(
      1,
      Math.round((new Date(now).getTime() - new Date(existing.startedAt).getTime()) / 1000)
    );
    const sumQuestionSeconds = Object.values(mergedAnswers).reduce(
      (sum, a) => sum + (a.timeSpentSeconds || 0),
      0
    );

    const evaluated = evaluateSubmission(exam, {
      ...existing,
      status: 'submitted',
      submittedAt: now,
      totalTimeSpentSeconds: Math.max(elapsedByClock, sumQuestionSeconds),
      answers: mergedAnswers,
      syncedToSheet: false,
    });

    store.submissions[idx] = evaluated;
    writeStore(store);

    res.json({
      submission: {
        id: evaluated.id,
        examId: evaluated.examId,
        studentName: evaluated.studentName,
        registerNumber: evaluated.registerNumber,
        status: evaluated.status,
        evaluationStatus: evaluated.evaluationStatus,
        startedAt: evaluated.startedAt,
        submittedAt: evaluated.submittedAt,
        totalTimeSpentSeconds: evaluated.totalTimeSpentSeconds,
        totalMarksObtained: exam.showResultToStudent ? evaluated.totalMarksObtained : null,
        maxMarks: evaluated.maxMarks,
        percentage: exam.showResultToStudent ? evaluated.percentage : null,
        passed: exam.showResultToStudent ? evaluated.passed : null,
        answeredCount: Object.values(evaluated.answers).filter(
          (a) => a.selectedOptionIds.length > 0 || Boolean(a.textAnswer?.trim())
        ).length,
      },
      showResultToStudent: exam.showResultToStudent,
    });
  });

  // Vite middleware in development, static files in production
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Talent-IQ server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
