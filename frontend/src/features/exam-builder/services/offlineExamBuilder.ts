import type { Exam, Question } from '../../../types';
import {
  buildSubSheetName,
  formatCompactHHMM,
  getDepartmentSheetConfig,
  resolveActiveScriptUrl,
  sanitizeSheetSegment,
} from '../../../services/integrations/googleSheetsService';
import {
  OFFLINE_TEMPLATE_AFTER_POOL,
  OFFLINE_TEMPLATE_BODY_BEFORE_POOL,
  OFFLINE_TEMPLATE_DEFAULT_POOL_B64,
  OFFLINE_TEMPLATE_HEAD_META,
} from '../../../../../exam-runner/templates/offlineExamTemplate';
import { buildLiveQuizHtml } from '../../live-quizzes/services/liveQuizHtmlEngine';
import {
  POOL_XOR_KEY,
  base64ToBytes,
  bytesToBase64,
  bytesToHex,
  encryptExamMasterString,
  getWebCrypto,
} from '../../../../../exam-runner/src/security/examPackageSecurity';
export {
  GEO_GRID_STEP,
  PASS_KDF_ITERATIONS,
  encryptExamMasterString,
  enumerateRegionCells,
  encryptStage2LocationEnvelope,
  encryptStage2LogbookEnvelope,
  encryptStage3PasscodeEnvelope,
  haversineMeters,
} from '../../../../../exam-runner/src/security/examPackageSecurity';

interface OfflineOptionPayload {
  id: string;
  text: string;
}

interface OfflineQuestionPayload {
  id: string;
  type: Question['type'];
  typeOf: string;
  question: string;
  imageDataUri?: string;
  imageName?: string;
  marks: number;
  negativeMarks: number;
  options: OfflineOptionPayload[];
  correctOption: string;
  correctOptions?: string[];
  correctTextAnswer?: string;
  gradingRubric?: string;
  explanation?: string;
}

interface OfflineAllowedStudentPayload {
  studentId: string;
  email: string;
  name: string;
  clanName?: string;
}

export interface OfflineExamBundlePayload {
  credentials: {
    scriptUrl: string;
    deploymentId: string;
    spreadsheetId: string;
    spreadsheetName?: string;
  };
  examMeta: {
    testCode?: string;
    examName: string;
    examDate: string;
    slotNo: string;
    facultyId: string;
    targetSheet?: string;
    durationMinutes: number;
    randomizeQuestions: boolean;
    randomQuestionLimit?: number;
    randomizeOptions: boolean;
    showTopicToStudent?: boolean;
    timeLockEnabled?: boolean;
    sessionMode?: 'exam' | 'live_quiz';
    liveSyncIntervalMs?: number;
    windowStart: string;
    windowEnd: string;
    windowDate: string;
    googleDocId?: string;
    configFileId?: string;
  };
  allowedStudents: OfflineAllowedStudentPayload[];
  questions: OfflineQuestionPayload[];
}

export interface OfflineGeoSecurityConfig {
  enabled: boolean;
  latitude?: number;
  longitude?: number;
  radiusMeters?: number;
}

export interface OfflinePasscodeSecurityConfig {
  enabled: boolean;
  passcode?: string;
}

function jsStringLiteral(value: string): string {
  return JSON.stringify(String(value || ''));
}

function buildUpdatedPoolBase64(): string {
  const encBytes = base64ToBytes(OFFLINE_TEMPLATE_DEFAULT_POOL_B64);
  const decBytes = new Uint8Array(encBytes.length);
  for (let j = 0; j < encBytes.length; j++) {
    decBytes[j] =
      encBytes[j] ^ POOL_XOR_KEY[j % POOL_XOR_KEY.length] ^ ((j * 13) & 255);
  }
  const pool = JSON.parse(new TextDecoder().decode(decBytes)) as string[];

  // Never store schedule dates, open/close times, department, or subSheetName in the plaintext pool
  pool[3] = '';
  pool[5] = '';
  pool[7] = '';
  pool[9] = '';
  pool[11] = '';

  const plainBytes = new TextEncoder().encode(JSON.stringify(pool));
  const reEncBytes = new Uint8Array(plainBytes.length);
  for (let j = 0; j < plainBytes.length; j++) {
    reEncBytes[j] =
      plainBytes[j] ^ POOL_XOR_KEY[j % POOL_XOR_KEY.length] ^ ((j * 13) & 255);
  }
  return bytesToBase64(reEncBytes);
}

async function normalizeDataUriForOffline(rawDataUri: string): Promise<string> {
  if (/^data:image\/(png|jpeg|jpg|gif);base64,/i.test(rawDataUri)) {
    return rawDataUri;
  }
  if (typeof document === 'undefined' || typeof Image === 'undefined') {
    return rawDataUri;
  }
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image load failed'));
      el.src = rawDataUri;
    });
    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const targetW = Math.max(1, Math.round((img.width || 1) * scale));
    const targetH = Math.max(1, Math.round((img.height || 1) * scale));
    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return rawDataUri;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);
    const jpegUri = canvas.toDataURL('image/jpeg', 0.88);
    return /^data:image\/jpeg;base64,/i.test(jpegUri) ? jpegUri : rawDataUri;
  } catch {
    return rawDataUri;
  }
}

async function toBase64DataUri(src?: string): Promise<string | undefined> {
  const clean = String(src || '').trim();
  if (!clean) return undefined;
  if (/^data:image\/[a-zA-Z0-9.+-]+;base64,/i.test(clean)) {
    return normalizeDataUriForOffline(clean);
  }
  try {
    const res = await fetch(clean);
    if (!res.ok) return undefined;
    const blob = await res.blob();
    const rawDataUrl = await new Promise<string | undefined>((resolve) => {
      const reader = new FileReader();
      reader.onload = () =>
        resolve(typeof reader.result === 'string' ? reader.result : undefined);
      reader.onerror = () => resolve(undefined);
      reader.readAsDataURL(blob);
    });
    return rawDataUrl ? normalizeDataUriForOffline(rawDataUrl) : undefined;
  } catch {
    return undefined;
  }
}

function mapQuestionToOfflinePayload(
  q: Question,
  index: number,
  defaultTopic: string,
  resolvedDataUri?: string
): OfflineQuestionPayload {
  const qNum = String(index + 1).padStart(2, '0');
  const qid = `Q${qNum}`;
  const topic = (q.topic || defaultTopic || 'General').trim() || 'General';
  const qType: Question['type'] = q.type || 'single_choice';
  const isTextType = qType === 'short_answer' || qType === 'descriptive';

  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  let options: OfflineOptionPayload[] = [];
  let correctOptions: string[] = [];
  let correctOption = '';

  if (!isTextType) {
    options =
      q.options && q.options.length > 0
        ? q.options.map((opt, idx) => ({
            id: letters[idx] || String(idx + 1),
            text: opt.text || `Option ${letters[idx] || idx + 1}`,
          }))
        : qType === 'true_false'
          ? [
              { id: 'A', text: 'True' },
              { id: 'B', text: 'False' },
            ]
          : [];

    const rawCorrectIds = Array.isArray(q.correctOptionIds) ? q.correctOptionIds : [];
    if (q.options && q.options.length > 0 && rawCorrectIds.length > 0) {
      q.options.forEach((opt, idx) => {
        if (rawCorrectIds.includes(opt.id) && letters[idx]) {
          correctOptions.push(letters[idx]);
        }
      });
    }
    if (correctOptions.length === 0 && options.length > 0) {
      correctOptions = ['A'];
    }
    if (qType !== 'multiple_choice' && correctOptions.length > 1) {
      correctOptions = [correctOptions[0]];
    }
    correctOption = correctOptions.join(';');
  }

  const imageDataUri =
    resolvedDataUri ||
    (q.imageUrl && /^data:image\/[a-zA-Z0-9.+-]+;base64,/i.test(q.imageUrl)
      ? q.imageUrl
      : undefined);

  return {
    id: qid,
    type: qType,
    typeOf: topic,
    question: q.prompt || `Question ${qNum}`,
    ...(imageDataUri ? { imageDataUri, imageName: q.imageName || `${qid}-image` } : {}),
    marks: Math.max(0, Number(q.marks) || 1),
    negativeMarks: isTextType ? 0 : Math.max(0, Number(q.negativeMarks) || 0),
    options,
    correctOption,
    ...(correctOptions.length > 0 ? { correctOptions } : {}),
    ...(isTextType && q.correctTextAnswer?.trim()
      ? { correctTextAnswer: q.correctTextAnswer.trim() }
      : {}),
    ...(isTextType && q.gradingRubric?.trim()
      ? { gradingRubric: q.gradingRubric.trim() }
      : {}),
    ...(q.explanation && q.explanation.trim() ? { explanation: q.explanation.trim() } : {}),
  };
}

export function buildOfflineExamBundlePayload(exam: Exam): {
  windowStart: string;
  windowEnd: string;
  windowDate: string;
  department: string;
  subSheetName: string;
  payload: OfflineExamBundlePayload;
} {
  const today = new Date().toISOString().slice(0, 10);
  const windowDate = (exam.examDate || today).trim() || today;
  const windowStart = (exam.windowStart || '00:00').trim() || '00:00';
  const windowEnd = (exam.windowEnd || '23:59').trim() || '23:59';
  const facultyId = (exam.facultyId || 'FAC01').trim() || 'FAC01';
  const deptConfig = getDepartmentSheetConfig(exam.department);
  const department = deptConfig.department;
  const examName = sanitizeSheetSegment(exam.title) || 'TalentIQ_Exam';
  const slotNo = `${formatCompactHHMM(windowStart)}-${formatCompactHHMM(windowEnd)}`;
  const subSheetName =
    (exam.subSheetName || '').trim() ||
    buildSubSheetName({
      examTitle: exam.title,
      examDate: windowDate,
      windowStart,
      windowEnd,
      facultyId,
    });

  const allowedStudents: OfflineAllowedStudentPayload[] = (exam.allowedStudents || []).map(
    (s) => ({
      studentId: s.registerNumber.trim(),
      email: s.email.trim().toLowerCase(),
      name: s.name.trim(),
      ...(s.clanName?.trim() ? { clanName: s.clanName.trim() } : {}),
    })
  );

  const questions: OfflineQuestionPayload[] = exam.questions.map((q, idx) =>
    mapQuestionToOfflinePayload(q, idx, exam.subject)
  );

  const isLiveQuiz = exam.sessionMode === 'live_quiz';

  const payload: OfflineExamBundlePayload = {
    credentials: {
      scriptUrl: resolveActiveScriptUrl(exam.scriptUrl || deptConfig.scriptUrl),
      deploymentId: (exam.deploymentId || deptConfig.deploymentId).trim(),
      spreadsheetId: (exam.spreadsheetId || deptConfig.spreadsheetId).trim(),
      spreadsheetName: department,
    },
    examMeta: {
      ...(exam.testCode ? { testCode: exam.testCode } : {}),
      examName,
      examDate: windowDate,
      slotNo,
      facultyId,
      targetSheet: subSheetName,
      durationMinutes: Math.max(1, Number(exam.durationMinutes) || 30),
      randomizeQuestions: exam.shuffleQuestions !== false,
      ...(typeof exam.randomQuestionLimit === 'number' &&
      Number.isFinite(exam.randomQuestionLimit) &&
      exam.randomQuestionLimit >= 1 &&
      exam.randomQuestionLimit < exam.questions.length
        ? { randomQuestionLimit: Math.floor(exam.randomQuestionLimit) }
        : {}),
      randomizeOptions: exam.randomizeOptions !== false,
      showTopicToStudent: exam.showTopicToStudent ?? true,
      timeLockEnabled: exam.timeLockEnabled !== false,
      sessionMode: isLiveQuiz ? 'live_quiz' : 'exam',
      ...(isLiveQuiz ? { liveSyncIntervalMs: 1000 } : {}),
      windowStart,
      windowEnd,
      windowDate,
      ...(exam.googleDocId ? { googleDocId: exam.googleDocId } : {}),
      ...(exam.configFileId ? { configFileId: exam.configFileId } : {}),
    },
    allowedStudents,
    questions,
  };

  return {
    windowStart,
    windowEnd,
    windowDate,
    department,
    subSheetName,
    payload,
  };
}

export async function buildEncryptedOfflineExamHtml(exam: Exam): Promise<{
  html: string;
  filename: string;
  subSheetName: string;
}> {
  if (!exam.questions || exam.questions.length === 0) {
    throw new Error('Add at least one question before generating the encrypted offline exam HTML.');
  }

  if (exam.geoLockEnabled) {
    const hasLat =
      typeof exam.geoLatitude === 'number' &&
      Number.isFinite(exam.geoLatitude) &&
      exam.geoLatitude >= -90 &&
      exam.geoLatitude <= 90;
    const hasLon =
      typeof exam.geoLongitude === 'number' &&
      Number.isFinite(exam.geoLongitude) &&
      exam.geoLongitude >= -180 &&
      exam.geoLongitude <= 180;
    if (!hasLat || !hasLon) {
      throw new Error(
        'Geographical Location Security is enabled, but valid Latitude and Longitude are missing. Detect or enter coordinates in Examination Configuration before exporting.'
      );
    }
  }

  if (exam.passcodeLockEnabled) {
    const normalizedPasscode = String(exam.examPasscode || '').trim();
    if (normalizedPasscode.length < 4) {
      throw new Error(
        'Faculty Passcode Security is enabled, but a valid passcode (at least 4 characters) is missing. Enter or generate a passcode before exporting.'
      );
    }
  }

  const resolvedImages = await Promise.all(
    exam.questions.map((q) => toBase64DataUri(q.imageUrl))
  );
  const built = buildOfflineExamBundlePayload(exam);
  built.payload.questions = exam.questions.map((q, idx) =>
    mapQuestionToOfflinePayload(q, idx, exam.subject, resolvedImages[idx])
  );
  const encryptedMaster = await encryptExamMasterString(
    built.payload,
    {
      enabled: Boolean(exam.geoLockEnabled),
      latitude: exam.geoLatitude,
      longitude: exam.geoLongitude,
      radiusMeters: exam.geoRadiusMeters ?? 200,
    },
    {
      enabled: Boolean(exam.passcodeLockEnabled),
      passcode: exam.examPasscode,
    },
    exam.timeLockEnabled !== false
  );
  const updatedPoolB64 = buildUpdatedPoolBase64();
  const opaqueFileToken = bytesToHex(getWebCrypto().getRandomValues(new Uint8Array(8)));

  const safeFileBase =
    sanitizeSheetSegment(exam.testCode || exam.title || 'TalentIQ') || 'TalentIQ';

  if (exam.sessionMode === 'live_quiz') {
    const quizHtml = buildLiveQuizHtml({
      encryptedMaster,
      payload: built.payload,
      opaqueFileToken,
    });
    return {
      html: quizHtml,
      filename: `${safeFileBase}-live-quiz.html`,
      subSheetName: built.subSheetName,
    };
  }

  const topHeader = `<!doctype html>
<html lang="en">
<head>
  <script>
    var a = "";
    var b = "";
    var c = "";
    var d = "";
    var e = "";
    var k = ${jsStringLiteral(opaqueFileToken)};
    window.SESSION_MODE = ${jsStringLiteral(built.payload.examMeta.sessionMode || 'exam')};
    (function () {
      if (typeof window === "undefined") return;
      var savedMap = (window.__TIQ_PG_SAVED__ = window.__TIQ_PG_SAVED__ || {});
      function extractSubmissionId(rawPayload) {
        try {
          if (!rawPayload) return "";
          var obj = typeof rawPayload === "string" ? JSON.parse(rawPayload) : rawPayload;
          return obj && obj.submissionId ? String(obj.submissionId) : "";
        } catch (_e) {
          return "";
        }
      }
      function markSavedFromBody(bodyStr) {
        try {
          var s = String(bodyStr || "");
          if (s.indexOf("payload=") !== -1) {
            var params = new URLSearchParams(s);
            var sid = extractSubmissionId(params.get("payload"));
            if (sid) savedMap[sid] = true;
          } else {
            var sidDirect = extractSubmissionId(s);
            if (sidDirect) savedMap[sidDirect] = true;
          }
        } catch (_e) {}
      }
      function parseQueryParam(urlStr, name) {
        try {
          var idx = String(urlStr || "").indexOf("?");
          if (idx === -1) return "";
          var params = new URLSearchParams(String(urlStr).slice(idx + 1));
          return params.get(name) || "";
        } catch (_e) {
          return "";
        }
      }
      var nativeFetch = typeof window.fetch === "function" ? window.fetch.bind(window) : null;
      if (nativeFetch) {
        window.fetch = function (input, init) {
          var urlStr = typeof input === "string" ? input : (input && input.url ? String(input.url) : "");
          var method = (init && init.method ? String(init.method) : "GET").toUpperCase();
          var bodyStr = init && init.body ? String(init.body) : "";
          var isScriptWrite = method === "POST" && (urlStr.indexOf("script.google.com") !== -1 || bodyStr.indexOf("payload=") !== -1);
          if (isScriptWrite) {
            markSavedFromBody(bodyStr);
            return Promise.resolve(new Response(JSON.stringify({ ok: true, saved: true, logbookUpdated: true, simulated: true }), {
              status: 200,
              headers: { "Content-Type": "application/json" }
            }));
          }
          if (method === "GET" && urlStr.indexOf("action=status") !== -1) {
            var sid = parseQueryParam(urlStr, "submissionId");
            var isSaved = sid && sid !== "__TIQ_PING__" && Boolean(savedMap[sid]);
            return Promise.resolve(new Response(JSON.stringify({ ok: true, saved: isSaved, duplicateStudent: false, simulated: true }), {
              status: 200,
              headers: { "Content-Type": "application/json" }
            }));
          }
          return nativeFetch(input, init);
        };
      }
      if (typeof HTMLFormElement !== "undefined" && HTMLFormElement.prototype && HTMLFormElement.prototype.submit) {
        var nativeFormSubmit = HTMLFormElement.prototype.submit;
        HTMLFormElement.prototype.submit = function () {
          try {
            var act = String(this.action || "");
            if (this.id === "tiqPostForm" || act.indexOf("script.google.com") !== -1) {
              var inp = this.querySelector && this.querySelector("input[name='payload']");
              if (inp && inp.value) {
                var sid = extractSubmissionId(inp.value);
                if (sid) savedMap[sid] = true;
              }
              return;
            }
          } catch (_e) {}
          return nativeFormSubmit.apply(this, arguments);
        };
      }
      if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
        var nativeBeacon = navigator.sendBeacon.bind(navigator);
        navigator.sendBeacon = function (url, data) {
          if (String(url || "").indexOf("script.google.com") !== -1) {
            try {
              if (data && typeof data.get === "function") {
                var sid = extractSubmissionId(data.get("payload"));
                if (sid) savedMap[sid] = true;
              }
            } catch (_e) {}
            return true;
          }
          return nativeBeacon(url, data);
        };
      }
      function interceptStatusScript(node) {
        if (!node || String(node.tagName || "").toUpperCase() !== "SCRIPT") return false;
        var src = String(node.src || "");
        if (src.indexOf("action=status") === -1) return false;
        var cb = parseQueryParam(src, "callback");
        var sid = parseQueryParam(src, "submissionId");
        var isSaved = sid && sid !== "__TIQ_PING__" && Boolean(savedMap[sid]);
        window.setTimeout(function () {
          var fn = cb && window[cb];
          if (typeof fn === "function") {
            fn({ ok: true, saved: isSaved, duplicateStudent: false, simulated: true });
          }
        }, 90);
        return true;
      }
      if (typeof Node !== "undefined" && Node.prototype) {
        var nativeAppend = Node.prototype.appendChild;
        Node.prototype.appendChild = function (node) {
          if (interceptStatusScript(node)) return node;
          return nativeAppend.apply(this, arguments);
        };
        var nativeInsertBefore = Node.prototype.insertBefore;
        Node.prototype.insertBefore = function (node) {
          if (interceptStatusScript(node)) return node;
          return nativeInsertBefore.apply(this, arguments);
        };
      }
      if (typeof document !== "undefined" && typeof MutationObserver === "function") {
        window.addEventListener("DOMContentLoaded", function () {
          var desc = document.getElementById("syncBannerDesc");
          var title = document.getElementById("syncBannerTitle");
          if (!desc || !title) return;
          var obs = new MutationObserver(function () {
            var t = String(title.textContent || "");
            var d = String(desc.textContent || "");
            if ((t.indexOf("Synced") !== -1 || t.indexOf("Confirmed") !== -1) && d.indexOf("Playground") === -1) {
              desc.textContent = d + " (Playground Simulated Save — No Google Sheet changes were made.)";
            }
          });
          obs.observe(title, { childList: true, characterData: true, subtree: true });
        });
      }
    })();
  </script>

`;

  const masterBlock = `  <script id="EXAM_MASTER_STRING" type="text/plain">
${encryptedMaster}
  </script>

`;

  const html =
    topHeader +
    OFFLINE_TEMPLATE_HEAD_META +
    masterBlock +
    OFFLINE_TEMPLATE_BODY_BEFORE_POOL +
    updatedPoolB64 +
    OFFLINE_TEMPLATE_AFTER_POOL;

  return {
    html,
    filename: `${safeFileBase}-exam.html`,
    subSheetName: built.subSheetName,
  };
}

export async function downloadEncryptedOfflineExamHtml(exam: Exam): Promise<{
  filename: string;
  subSheetName: string;
}> {
  const { html, filename, subSheetName } = await buildEncryptedOfflineExamHtml(exam);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
  return { filename, subSheetName };
}
