import type { Exam, ExamStatistics, Question, QuestionResponseRecord, Submission } from '../types';

const DRIVE_API = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3';
const SHEETS_API = 'https://sheets.googleapis.com/v4/spreadsheets';

export class WorkspaceAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'WorkspaceAuthError';
  }
}

async function extractGoogleError(res: Response): Promise<string> {
  try {
    const data = (await res.json()) as {
      error?: { message?: string; status?: string; errors?: Array<{ reason?: string; message?: string }> };
    };
    return (
      data?.error?.message ||
      data?.error?.errors?.[0]?.message ||
      `Google API error (${res.status})`
    );
  } catch {
    return `Google API error (${res.status})`;
  }
}

async function driveFetch(url: string, accessToken: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init?.headers || {}),
    },
  });
  if (res.status === 401) {
    throw new WorkspaceAuthError('Google Drive authorization expired. Please reconnect your Google account.');
  }
  if (res.status === 403) {
    const detail = await extractGoogleError(res);
    if (
      detail.toLowerCase().includes('insufficient') ||
      detail.toLowerCase().includes('permission') ||
      detail.toLowerCase().includes('auth')
    ) {
      throw new WorkspaceAuthError(
        `Google Drive permission required: ${detail}. Please reconnect and allow Google Drive & Sheets access.`
      );
    }
    throw new Error(`Google Drive access error: ${detail}`);
  }
  return res;
}

async function fileExists(accessToken: string, fileId?: string): Promise<boolean> {
  if (!fileId) return false;
  try {
    const res = await driveFetch(`${DRIVE_API}/files/${fileId}?fields=id,trashed`, accessToken);
    if (!res.ok) return false;
    const data = (await res.json()) as { id?: string; trashed?: boolean };
    return Boolean(data.id && !data.trashed);
  } catch (err) {
    if (err instanceof WorkspaceAuthError) throw err;
    return false;
  }
}

async function findFolderByName(
  accessToken: string,
  name: string,
  parentId?: string
): Promise<{ id: string; webViewLink?: string } | null> {
  const escapedName = name.replace(/'/g, "\\'");
  const clauses = [
    `name = '${escapedName}'`,
    `mimeType = 'application/vnd.google-apps.folder'`,
    'trashed = false',
  ];
  if (parentId) {
    clauses.push(`'${parentId}' in parents`);
  }
  const q = encodeURIComponent(clauses.join(' and '));
  const res = await driveFetch(
    `${DRIVE_API}/files?q=${q}&fields=files(id,name,webViewLink)&pageSize=5`,
    accessToken
  );
  if (!res.ok) return null;
  const data = (await res.json()) as { files?: Array<{ id: string; webViewLink?: string }> };
  return data.files?.[0] ?? null;
}

async function ensureFolder(
  accessToken: string,
  name: string,
  existingId?: string,
  parentId?: string
): Promise<{ id: string; webViewLink: string }> {
  if (existingId && (await fileExists(accessToken, existingId))) {
    const res = await driveFetch(`${DRIVE_API}/files/${existingId}?fields=id,webViewLink`, accessToken);
    const info = (await res.json()) as { id: string; webViewLink?: string };
    return {
      id: info.id,
      webViewLink: info.webViewLink || `https://drive.google.com/drive/folders/${info.id}`,
    };
  }

  const found = await findFolderByName(accessToken, name, parentId);
  if (found) {
    return {
      id: found.id,
      webViewLink: found.webViewLink || `https://drive.google.com/drive/folders/${found.id}`,
    };
  }

  const metadata: Record<string, unknown> = {
    name,
    mimeType: 'application/vnd.google-apps.folder',
  };
  if (parentId) {
    metadata.parents = [parentId];
  }

  const createRes = await driveFetch(`${DRIVE_API}/files?fields=id,webViewLink`, accessToken, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(metadata),
  });
  if (!createRes.ok) {
    const errMsg = await extractGoogleError(createRes);
    throw new Error(`Failed to create Drive folder "${name}": ${errMsg}`);
  }
  const created = (await createRes.json()) as { id: string; webViewLink?: string };
  return {
    id: created.id,
    webViewLink: created.webViewLink || `https://drive.google.com/drive/folders/${created.id}`,
  };
}

async function upsertMultipartFile(
  accessToken: string,
  options: {
    existingFileId?: string;
    name: string;
    targetMimeType: string;
    sourceMimeType: string;
    content: string | Blob;
    parentFolderId: string;
  }
): Promise<{ id: string; webViewLink: string }> {
  const exists = await fileExists(accessToken, options.existingFileId);
  const boundary = `talent_iq_${Date.now()}_${Math.random().toString(36).slice(2)}`;

  // Only include mimeType and parents on initial creation (POST); PATCH updates name + media content safely
  const metadata: Record<string, unknown> = {
    name: options.name,
  };
  if (!exists) {
    metadata.mimeType = options.targetMimeType;
    metadata.parents = [options.parentFolderId];
  }

  const metadataPart =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n`;

  const mediaHeader =
    `--${boundary}\r\n` +
    `Content-Type: ${options.sourceMimeType}\r\n\r\n`;

  const closing = `\r\n--${boundary}--`;

  const bodyBlob = new Blob([metadataPart, mediaHeader, options.content, closing], {
    type: `multipart/related; boundary=${boundary}`,
  });

  const url = exists
    ? `${DRIVE_UPLOAD_API}/files/${options.existingFileId}?uploadType=multipart&fields=id,webViewLink`
    : `${DRIVE_UPLOAD_API}/files?uploadType=multipart&fields=id,webViewLink`;

  const res = await driveFetch(url, accessToken, {
    method: exists ? 'PATCH' : 'POST',
    body: bodyBlob,
  });

  if (!res.ok) {
    const errMsg = await extractGoogleError(res);
    throw new Error(`Failed to save "${options.name}" to Google Drive: ${errMsg}`);
  }

  const data = (await res.json()) as { id: string; webViewLink?: string };
  return {
    id: data.id,
    webViewLink: data.webViewLink || `https://drive.google.com/file/d/${data.id}/view`,
  };
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildQuestionPaperHtml(exam: Exam): string {
  const questionsHtml = exam.questions
    .map((q, idx) => {
      const typeLabel = q.type.replace('_', ' ').toUpperCase();
      const optsHtml =
        q.options.length > 0
          ? `<ol type="A">${q.options
              .map((o) => {
                const isCorrect = q.correctOptionIds.includes(o.id);
                return `<li>${escapeHtml(o.text)}${isCorrect ? ' <strong>[Correct]</strong>' : ''}</li>`;
              })
              .join('')}</ol>`
          : `<p><em>Reference / Rubric:</em> ${escapeHtml(q.correctTextAnswer || q.gradingRubric || 'Manual evaluation')}</p>`;

      return `
        <div style="margin-bottom: 18px; padding-bottom: 12px; border-bottom: 1px solid #e2e8f0;">
          <p><strong>Q${idx + 1}.</strong> [${typeLabel} | +${q.marks} marks${q.negativeMarks > 0 ? ` | -${q.negativeMarks} negative` : ''}]</p>
          <p>${escapeHtml(q.prompt)}</p>
          ${q.imageName ? `<p><em>Attached Image: ${escapeHtml(q.imageName)}</em></p>` : ''}
          ${optsHtml}
          ${q.explanation ? `<p><strong>Explanation:</strong> ${escapeHtml(q.explanation)}</p>` : ''}
        </div>
      `;
    })
    .join('');

  return `
    <html>
      <body style="font-family: Arial, sans-serif; color: #0f172a; line-height: 1.5;">
        <h1>${escapeHtml(exam.title)}</h1>
        <p><strong>Subject:</strong> ${escapeHtml(exam.subject)} &nbsp;|&nbsp; <strong>Duration:</strong> ${exam.durationMinutes} min &nbsp;|&nbsp; <strong>Total Marks:</strong> ${exam.totalMarks} &nbsp;|&nbsp; <strong>Pass %:</strong> ${exam.passingPercentage}%</p>
        ${exam.description ? `<p>${escapeHtml(exam.description)}</p>` : ''}
        ${exam.instructions ? `<p><strong>Instructions:</strong> ${escapeHtml(exam.instructions)}</p>` : ''}
        <hr />
        <h2>Question Paper &amp; Answer Key</h2>
        ${questionsHtml}
      </body>
    </html>
  `;
}

async function uploadQuestionImageToDrive(
  accessToken: string,
  question: Question,
  imagesFolderId: string
): Promise<{ driveImageFileId: string; driveImageUrl: string } | null> {
  if (!question.imageUrl) return null;
  if (question.driveImageFileId && (await fileExists(accessToken, question.driveImageFileId))) {
    return {
      driveImageFileId: question.driveImageFileId,
      driveImageUrl:
        question.driveImageUrl || `https://drive.google.com/file/d/${question.driveImageFileId}/view`,
    };
  }

  const imgRes = await fetch(question.imageUrl);
  if (!imgRes.ok) return null;
  const blob = await imgRes.blob();
  const mimeType = blob.type || 'image/png';
  const fileName = question.imageName || `question_${question.order}_image.png`;

  const uploaded = await upsertMultipartFile(accessToken, {
    name: fileName,
    targetMimeType: mimeType,
    sourceMimeType: mimeType,
    content: blob,
    parentFolderId: imagesFolderId,
  });

  return {
    driveImageFileId: uploaded.id,
    driveImageUrl: uploaded.webViewLink,
  };
}

async function moveFileToFolder(accessToken: string, fileId: string, targetFolderId: string) {
  const getRes = await driveFetch(`${DRIVE_API}/files/${fileId}?fields=parents`, accessToken);
  if (!getRes.ok) return;
  const meta = (await getRes.json()) as { parents?: string[] };
  const prevParents = (meta.parents || []).join(',');
  if (meta.parents?.includes(targetFolderId)) return;

  const params = new URLSearchParams({ addParents: targetFolderId });
  if (prevParents) params.set('removeParents', prevParents);

  await driveFetch(`${DRIVE_API}/files/${fileId}?${params.toString()}`, accessToken, {
    method: 'PATCH',
  });
}

function buildSummaryHeaders(exam: Exam): string[] {
  const headers: string[] = [
    'Submission ID',
    'Student Name',
    'Register Number',
    'Start Time',
    'Submission Time',
    'Total Duration (s)',
    'Total Marks Obtained',
    'Max Marks',
    'Percentage (%)',
    'Outcome',
    'Evaluation Status',
  ];

  exam.questions.forEach((_q, idx) => {
    const n = idx + 1;
    headers.push(
      `Q${n} Student Answer`,
      `Q${n} Correct Answer`,
      `Q${n} Marks Obtained`,
      `Q${n} Time Spent (s)`
    );
  });

  return headers;
}

async function ensureExamSpreadsheet(
  accessToken: string,
  exam: Exam,
  examFolderId: string
): Promise<{ spreadsheetId: string; spreadsheetUrl: string; createdNew: boolean }> {
  if (exam.spreadsheetId && (await fileExists(accessToken, exam.spreadsheetId))) {
    return {
      spreadsheetId: exam.spreadsheetId,
      spreadsheetUrl:
        exam.spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${exam.spreadsheetId}/edit`,
      createdNew: false,
    };
  }

  const createRes = await driveFetch(SHEETS_API, accessToken, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      properties: {
        title: `Results - ${exam.title}`,
      },
      sheets: [
        {
          properties: {
            title: 'Summary Results',
            gridProperties: { frozenRowCount: 1 },
          },
        },
        {
          properties: {
            title: 'Question Analytics',
            gridProperties: { frozenRowCount: 1 },
          },
        },
      ],
    }),
  });

  if (!createRes.ok) {
    const errMsg = await extractGoogleError(createRes);
    throw new Error(`Failed to create Google Spreadsheet: ${errMsg}`);
  }

  const created = (await createRes.json()) as {
    spreadsheetId: string;
    spreadsheetUrl?: string;
  };

  await moveFileToFolder(accessToken, created.spreadsheetId, examFolderId);

  // Seed header rows on newly created spreadsheet so it is structured immediately
  const summaryHeaders = buildSummaryHeaders(exam);
  await driveFetch(
    `${SHEETS_API}/${created.spreadsheetId}/values/${encodeURIComponent(`'Summary Results'!A1`)}?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ values: [summaryHeaders] }),
    }
  );

  await driveFetch(
    `${SHEETS_API}/${created.spreadsheetId}/values/${encodeURIComponent(`'Question Analytics'!A1`)}?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        values: [
          [
            'Question #',
            'Type',
            'Question Prompt',
            'Max Marks',
            'Average Marks',
            'Accuracy (%)',
            'Avg Time Spent (s)',
            'Attempts',
          ],
          ...exam.questions.map((q, idx) => [
            `Q${idx + 1}`,
            q.type,
            q.prompt,
            q.marks,
            0,
            0,
            0,
            0,
          ]),
        ],
      }),
    }
  );

  return {
    spreadsheetId: created.spreadsheetId,
    spreadsheetUrl:
      created.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${created.spreadsheetId}/edit`,
    createdNew: true,
  };
}

export async function saveExamBundleToDriveAndSheets(
  accessToken: string,
  exam: Exam
): Promise<{
  driveRootFolderId: string;
  driveExamFolderId: string;
  driveExamFolderUrl: string;
  driveImagesFolderId: string;
  drivePaperJsonFileId: string;
  drivePaperDocFileId: string;
  drivePaperDocUrl: string;
  driveLastSavedAt: string;
  spreadsheetId: string;
  spreadsheetUrl: string;
  updatedQuestions: Question[];
}> {
  const rootFolder = await ensureFolder(accessToken, 'Talent-IQ Examinations', exam.driveRootFolderId);
  const examFolder = await ensureFolder(
    accessToken,
    `${exam.title} (${exam.slug})`,
    exam.driveExamFolderId,
    rootFolder.id
  );
  const imagesFolder = await ensureFolder(
    accessToken,
    'Question Images',
    exam.driveImagesFolderId,
    examFolder.id
  );

  // Upload any question images to Drive
  const updatedQuestions: Question[] = [];
  for (const q of exam.questions) {
    if (q.imageUrl) {
      const imgMeta = await uploadQuestionImageToDrive(accessToken, q, imagesFolder.id);
      if (imgMeta) {
        updatedQuestions.push({
          ...q,
          driveImageFileId: imgMeta.driveImageFileId,
          driveImageUrl: imgMeta.driveImageUrl,
        });
        continue;
      }
    }
    updatedQuestions.push(q);
  }

  const examWithImages: Exam = { ...exam, questions: updatedQuestions };

  // Save JSON backup of Question Paper
  const jsonFile = await upsertMultipartFile(accessToken, {
    existingFileId: exam.drivePaperJsonFileId,
    name: `Question Paper - ${exam.title}.json`,
    targetMimeType: 'application/json',
    sourceMimeType: 'application/json',
    content: JSON.stringify(examWithImages, null, 2),
    parentFolderId: examFolder.id,
  });

  // Save formatted Google Doc version of Question Paper
  const docFile = await upsertMultipartFile(accessToken, {
    existingFileId: exam.drivePaperDocFileId,
    name: `Question Paper - ${exam.title}`,
    targetMimeType: 'application/vnd.google-apps.document',
    sourceMimeType: 'text/html',
    content: buildQuestionPaperHtml(examWithImages),
    parentFolderId: examFolder.id,
  });

  // Ensure separate Google Spreadsheet for this exam
  const sheet = await ensureExamSpreadsheet(accessToken, examWithImages, examFolder.id);

  return {
    driveRootFolderId: rootFolder.id,
    driveExamFolderId: examFolder.id,
    driveExamFolderUrl: examFolder.webViewLink,
    driveImagesFolderId: imagesFolder.id,
    drivePaperJsonFileId: jsonFile.id,
    drivePaperDocFileId: docFile.id,
    drivePaperDocUrl: docFile.webViewLink,
    driveLastSavedAt: new Date().toISOString(),
    spreadsheetId: sheet.spreadsheetId,
    spreadsheetUrl: sheet.spreadsheetUrl,
    updatedQuestions,
  };
}

function formatStudentAnswer(question: Question, record?: QuestionResponseRecord): string {
  if (!record) return '';
  if (question.type === 'short_answer' || question.type === 'descriptive') {
    return record.textAnswer || '';
  }
  const map = new Map(question.options.map((o) => [o.id, o.text]));
  return (record.selectedOptionIds || []).map((id) => map.get(id) || id).join('; ');
}

function formatCorrectAnswer(question: Question): string {
  if (question.type === 'short_answer' || question.type === 'descriptive') {
    return question.correctTextAnswer || question.gradingRubric || 'Manual evaluation';
  }
  const map = new Map(question.options.map((o) => [o.id, o.text]));
  return (question.correctOptionIds || []).map((id) => map.get(id) || id).join('; ');
}

function formatSheetName(tabTitle: string): string {
  return `'${tabTitle.replace(/'/g, "''")}'`;
}

export async function syncResultsToGoogleSheets(
  accessToken: string,
  exam: Exam,
  submissions: Submission[],
  statistics: ExamStatistics
): Promise<{ spreadsheetId: string; spreadsheetUrl: string }> {
  let spreadsheetId = exam.spreadsheetId;
  let spreadsheetUrl = exam.spreadsheetUrl;

  if (!spreadsheetId || !(await fileExists(accessToken, spreadsheetId))) {
    const rootFolder = await ensureFolder(accessToken, 'Talent-IQ Examinations', exam.driveRootFolderId);
    const examFolder = await ensureFolder(
      accessToken,
      `${exam.title} (${exam.slug})`,
      exam.driveExamFolderId,
      rootFolder.id
    );
    const created = await ensureExamSpreadsheet(accessToken, exam, examFolder.id);
    spreadsheetId = created.spreadsheetId;
    spreadsheetUrl = created.spreadsheetUrl;
  }

  // Always inspect spreadsheet metadata first (per Sheets API best practices)
  const metaRes = await driveFetch(
    `${SHEETS_API}/${spreadsheetId}?fields=sheets.properties.title`,
    accessToken
  );
  if (!metaRes.ok) {
    const errMsg = await extractGoogleError(metaRes);
    throw new Error(`Unable to inspect Google Spreadsheet tabs: ${errMsg}`);
  }
  const metaData = (await metaRes.json()) as {
    sheets?: Array<{ properties?: { title?: string } }>;
  };
  const sheetTitles = (metaData.sheets || [])
    .map((s) => s.properties?.title)
    .filter((t): t is string => Boolean(t));

  const summaryTab = sheetTitles.includes('Summary Results')
    ? 'Summary Results'
    : sheetTitles[0] || 'Summary Results';
  const analyticsTab = sheetTitles.includes('Question Analytics')
    ? 'Question Analytics'
    : sheetTitles[1];

  const headers = buildSummaryHeaders(exam);
  const summaryRows: Array<Array<string | number>> = [headers];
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
      sub.passed ? 'Pass' : 'Below Pass Threshold',
      sub.evaluationStatus === 'pending_manual' ? 'Pending Manual Review' : 'Evaluated',
    ];

    for (const q of exam.questions) {
      const rec = sub.answers[q.id];
      row.push(
        formatStudentAnswer(q, rec),
        formatCorrectAnswer(q),
        rec?.marksAwarded ?? 'Pending',
        rec?.timeSpentSeconds ?? 0
      );
    }
    summaryRows.push(row);
  }

  // Clear and update Summary Results tab
  const summaryRange = encodeURIComponent(`${formatSheetName(summaryTab)}!A1:ZZ`);
  await driveFetch(`${SHEETS_API}/${spreadsheetId}/values/${summaryRange}:clear`, accessToken, {
    method: 'POST',
  });

  const updateSummaryRes = await driveFetch(
    `${SHEETS_API}/${spreadsheetId}/values/${encodeURIComponent(`${formatSheetName(summaryTab)}!A1`)}?valueInputOption=USER_ENTERED`,
    accessToken,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ values: summaryRows }),
    }
  );
  if (!updateSummaryRes.ok) {
    const errMsg = await extractGoogleError(updateSummaryRes);
    throw new Error(`Failed to write results to Google Sheets: ${errMsg}`);
  }

  // Update Question Analytics tab if present
  if (analyticsTab) {
    const analyticsRows: Array<Array<string | number>> = [
      [
        'Question #',
        'Type',
        'Question Prompt',
        'Max Marks',
        'Average Marks',
        'Accuracy (%)',
        'Avg Time Spent (s)',
        'Attempts',
      ],
      ...statistics.questionStats.map((qs) => [
        `Q${qs.order}`,
        qs.type,
        qs.prompt,
        qs.maxMarks,
        qs.averageMarks,
        qs.accuracyPercent,
        qs.averageTimeSeconds,
        qs.attemptCount,
      ]),
    ];

    const analyticsRange = encodeURIComponent(`${formatSheetName(analyticsTab)}!A1:H`);
    await driveFetch(`${SHEETS_API}/${spreadsheetId}/values/${analyticsRange}:clear`, accessToken, {
      method: 'POST',
    });

    await driveFetch(
      `${SHEETS_API}/${spreadsheetId}/values/${encodeURIComponent(`${formatSheetName(analyticsTab)}!A1`)}?valueInputOption=USER_ENTERED`,
      accessToken,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ values: analyticsRows }),
      }
    );
  }

  return {
    spreadsheetId,
    spreadsheetUrl:
      spreadsheetUrl || `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
  };
}

export async function trashDriveExamFolder(accessToken: string, folderId: string): Promise<void> {
  if (!(await fileExists(accessToken, folderId))) return;
  const res = await driveFetch(`${DRIVE_API}/files/${folderId}`, accessToken, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ trashed: true }),
  });
  if (!res.ok) {
    const errMsg = await extractGoogleError(res);
    throw new Error(`Failed to move exam folder to Google Drive Trash: ${errMsg}`);
  }
}
