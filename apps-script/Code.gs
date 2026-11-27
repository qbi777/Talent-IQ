/**
 * Talent IQ — Unified Google Apps Script Web App (`Code.gs`, v12)
 *
 * Connects all platform Google Workspace stores via ONE deployment:
 *   - Master Logbook Spreadsheet (`Exam_Logbook`):          11myebPkSwxz-uYo-hRx60FcuhuhnVx1OVLGKIQkozGg
 *   - Default Department Result Sheet (`DemoDepartmentName01`): 1g3cCkhEKuBypVkAkKVTxVw6GqJ21VHQwq9uGUVVLMUg
 *   - Central Drive Folder (`MCQstore`):                     1BRCYQYxs8sKu8SN0QbeiaYy6nGS4YlY_
 *
 * Deploy as Web App: Execute as "Me", Who has access "Anyone".
 */

var SERVICE_NAME = 'Talent IQ Exam Data';
var SCRIPT_VERSION = 'dynamic-12';
var EXAM_LOGBOOK_SPREADSHEET_ID = '11myebPkSwxz-uYo-hRx60FcuhuhnVx1OVLGKIQkozGg';
var DEFAULT_DEPARTMENT_SPREADSHEET_ID = '1g3cCkhEKuBypVkAkKVTxVw6GqJ21VHQwq9uGUVVLMUg';
var DEFAULT_DEPARTMENT_NAME = 'DemoDepartmentName01';
var MCQ_STORE_FOLDER_ID = '1BRCYQYxs8sKu8SN0QbeiaYy6nGS4YlY_';

var LOGBOOK_HEADERS = [
  'Test Code',
  'Exam Name',
  'Faculty ID',
  'Faculty Name',
  'Created Date',
  'Exam Date',
  'Start Time / End Time',
  'Total Marks',
  'Eligible Students',
  'Attended',
  'Not Appeared',
  'Average Mark',
  'Highest Mark',
  'Google Doc Name',
  'Google Doc ID',
  'Config File ID',
  'Result Tab Name',
  'Distribution Type',
];

function sanitizeTabName(name) {
  return String(name || '')
    .trim()
    .replace(/[\/:?*\[\]]/g, '')
    .replace(/\s+/g, '')
    .replace(/^'+|'+$/g, '')
    .slice(0, 99);
}

function formatDateCell(val) {
  if (val instanceof Date) {
    try {
      return Utilities.formatDate(val, Session.getScriptTimeZone() || 'UTC', 'yyyy-MM-dd');
    } catch (e) {
      return val.toISOString().slice(0, 10);
    }
  }
  return String(val || '');
}

function getLogbookSpreadsheet() {
  return SpreadsheetApp.openById(EXAM_LOGBOOK_SPREADSHEET_ID);
}

function getLogbookSheet() {
  var ss = getLogbookSpreadsheet();
  var sheet = ss.getSheetByName('Exam_Logbook') || ss.getSheets()[0];
  if (!sheet) {
    sheet = ss.insertSheet('Exam_Logbook');
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, LOGBOOK_HEADERS.length).setValues([LOGBOOK_HEADERS]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function findSpreadsheetByNameInDrive(name) {
  var clean = String(name || '').trim();
  if (!clean) return null;
  if (clean.toLowerCase() === DEFAULT_DEPARTMENT_NAME.toLowerCase()) {
    try {
      return SpreadsheetApp.openById(DEFAULT_DEPARTMENT_SPREADSHEET_ID);
    } catch (e) {}
  }
  try {
    var files = DriveApp.getFilesByName(clean);
    while (files.hasNext()) {
      var f = files.next();
      if (f.isTrashed()) continue;
      if (f.getMimeType() === MimeType.GOOGLE_SHEETS && f.getId() !== EXAM_LOGBOOK_SPREADSHEET_ID) {
        return SpreadsheetApp.openById(f.getId());
      }
    }
  } catch (e2) {}
  return null;
}

function findLogbookMetaByTestOrTab(testCode, subSheetName) {
  var tCode = String(testCode || '').trim().toLowerCase();
  var tTab = sanitizeTabName(subSheetName).toLowerCase();
  if (!tCode && !tTab) return null;
  try {
    var logSheet = getLogbookSheet();
    var last = logSheet.getLastRow();
    if (last < 2) return null;
    var rows = logSheet.getRange(2, 1, last - 1, 18).getValues();
    for (var i = 0; i < rows.length; i++) {
      var rCode = String(rows[i][0] || '').trim().toLowerCase();
      var rTab = sanitizeTabName(rows[i][16] || '').toLowerCase();
      if ((tCode && rCode === tCode) || (tTab && rTab === tTab)) {
        return {
          testCode: String(rows[i][0] || ''),
          googleDocId: String(rows[i][14] || '').trim(),
          configFileId: String(rows[i][15] || '').trim(),
          resultTabName: String(rows[i][16] || '').trim(),
        };
      }
    }
  } catch (e) {}
  return null;
}

/**
 * Strictly resolves the target Department Google Spreadsheet (e.g., DemoDepartmentName01).
 * NEVER returns Exam_Logbook for exam sub-sheets or student submissions.
 */
function resolveDepartmentSpreadsheet(opts) {
  opts = opts || {};
  var id = String(opts.spreadsheetId || '').trim();
  if (id && id !== EXAM_LOGBOOK_SPREADSHEET_ID) {
    try {
      return SpreadsheetApp.openById(id);
    } catch (e) {}
  }

  var name = String(opts.spreadsheetName || opts.department || '').trim();
  if (name && name.toLowerCase() !== 'exam_logbook') {
    var byName = findSpreadsheetByNameInDrive(name);
    if (byName) return byName;
  }

  var meta = findLogbookMetaByTestOrTab(opts.testCode, opts.subSheetName || opts.targetSheet);
  if (meta && meta.configFileId) {
    try {
      var cfg = JSON.parse(DriveApp.getFileById(meta.configFileId).getBlob().getDataAsString());
      if (cfg && cfg.spreadsheetId && cfg.spreadsheetId !== EXAM_LOGBOOK_SPREADSHEET_ID) {
        return SpreadsheetApp.openById(cfg.spreadsheetId);
      }
      if (cfg && cfg.department) {
        var cfgByName = findSpreadsheetByNameInDrive(cfg.department);
        if (cfgByName) return cfgByName;
      }
    } catch (eCfg) {}
  }

  try {
    return SpreadsheetApp.openById(DEFAULT_DEPARTMENT_SPREADSHEET_ID);
  } catch (eDef) {}

  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (active && active.getId() !== EXAM_LOGBOOK_SPREADSHEET_ID) {
    return active;
  }
  return active;
}

function getSpreadsheet(spreadsheetIdParam, spreadsheetNameParam, subSheetNameParam, testCodeParam) {
  return resolveDepartmentSpreadsheet({
    spreadsheetId: spreadsheetIdParam,
    spreadsheetName: spreadsheetNameParam,
    subSheetName: subSheetNameParam,
    testCode: testCodeParam,
  });
}

function buildCanonicalHeaders(questionOrder) {
  var startCols = ['Student Name', 'Student Mail', 'Student ID'];
  var qCols = [];
  var sorted = (questionOrder || []).slice().sort(function (a, b) {
    var na = Number(String(a).replace(/\D+/g, '')) || 0;
    var nb = Number(String(b).replace(/\D+/g, '')) || 0;
    return na - nb;
  });

  sorted.forEach(function (qid) {
    qCols.push(qid);
    qCols.push(qid + '_Type');
    qCols.push(qid + '_Time');
  });

  var endCols = [
    'Total Mark',
    'Time Taken',
    'Start Time',
    'End Time',
    'Device Name',
    'Browser Name',
    'Proctoring Status',
    'Rank',
  ];
  return startCols.concat(qCols).concat(endCols);
}

function ensureExamTab(ss, tabName, questionOrder) {
  var cleanName = sanitizeTabName(tabName) || 'TalentIQ_Exam';
  var sheet = ss.getSheetByName(cleanName);
  var created = false;

  if (!sheet) {
    sheet = ss.insertSheet(cleanName);
    created = true;
    if (questionOrder && questionOrder.length > 0) {
      var headers = buildCanonicalHeaders(questionOrder);
      sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
      sheet.setFrozenRows(1);
    }
  } else if (sheet.getLastRow() === 0 && questionOrder && questionOrder.length > 0) {
    var headers2 = buildCanonicalHeaders(questionOrder);
    sheet.getRange(1, 1, 1, headers2.length).setValues([headers2]);
    sheet.setFrozenRows(1);
  } else if (sheet.getLastRow() >= 1 && questionOrder && questionOrder.length > 0) {
    var lastCol = sheet.getLastColumn();
    var existingHeaders =
      lastCol > 0
        ? sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
            return String(h || '').trim();
          })
        : [];
    var expectedHeaders = buildCanonicalHeaders(questionOrder);
    var missingHeaders = expectedHeaders.filter(function (eh) {
      return existingHeaders.indexOf(eh) === -1;
    });
    if (missingHeaders.length > 0) {
      sheet.getRange(1, lastCol + 1, 1, missingHeaders.length).setValues([missingHeaders]);
    }
  }

  return { sheet: sheet, created: created, tabName: cleanName };
}

function findOrCreateSubFolder(parentFolder, folderName) {
  var iter = parentFolder.getFoldersByName(folderName);
  if (iter.hasNext()) {
    return iter.next();
  }
  return parentFolder.createFolder(folderName);
}

function appendBase64ImageToDoc(body, dataUri) {
  var raw = String(dataUri || '').trim();
  if (!raw) return { ok: true };
  var match = raw.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([\s\S]+)$/i);
  if (!match) {
    return { ok: false, error: 'Image is not a valid Base64 data URI.' };
  }
  try {
    var mimeType = match[1].toLowerCase();
    if (mimeType === 'image/jpg') {
      mimeType = 'image/jpeg';
    }
    if (mimeType !== 'image/png' && mimeType !== 'image/jpeg' && mimeType !== 'image/gif') {
      return {
        ok: false,
        error: 'Drive Docs requires PNG, JPEG, or GIF images (received ' + mimeType + ').',
      };
    }
    var cleanBase64 = match[2].replace(/\s+/g, '');
    var bytes = Utilities.base64Decode(cleanBase64);
    var ext = mimeType.split('/')[1] || 'png';
    if (ext === 'jpeg') ext = 'jpg';
    var blob = Utilities.newBlob(bytes, mimeType, 'question-figure.' + ext);
    var img = body.appendImage(blob);
    var w = img.getWidth();
    var h = img.getHeight();
    if (w > 420 && h > 0) {
      img.setWidth(420);
      img.setHeight(Math.round((h * 420) / w));
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: String(err) };
  }
}

function createOrUpdateExamArtifacts(payload) {
  var parentFolder = DriveApp.getFolderById(MCQ_STORE_FOLDER_ID);
  var testCode = String(payload.testCode || 'TIQ-TEST').trim();
  var examName = String(payload.examName || payload.title || 'Examination').trim();
  var folderTitle = testCode + ' - ' + examName;
  var examFolder = null;

  if (payload.driveFolderId) {
    try {
      examFolder = DriveApp.getFolderById(payload.driveFolderId);
    } catch (e) {
      examFolder = null;
    }
  }
  if (!examFolder) {
    examFolder = findOrCreateSubFolder(parentFolder, folderTitle);
  }

  // 1. Readable Drive Doc for Question Paper
  var docName = testCode + ' - ' + examName + ' - QuestionPaper';
  var doc = null;
  if (payload.googleDocId) {
    try {
      doc = DocumentApp.openById(payload.googleDocId);
      doc.setName(docName);
    } catch (e) {
      doc = null;
    }
  }
  if (!doc) {
    doc = DocumentApp.create(docName);
    var docFile = DriveApp.getFileById(doc.getId());
    docFile.moveTo(examFolder);
  }

  var body = doc.getBody();
  body.clear();
  body
    .appendParagraph(examName + ' (' + testCode + ')')
    .setHeading(DocumentApp.ParagraphHeading.HEADING1);
  body.appendParagraph(
    'Subject: ' +
      (payload.subject || 'General') +
      ' | Faculty: ' +
      (payload.facultyName || '') +
      ' (' +
      (payload.facultyId || '') +
      ')'
  );
  body.appendParagraph(
    'Schedule: ' +
      (payload.examDate || '') +
      ' ' +
      (payload.windowStart || '') +
      ' - ' +
      (payload.windowEnd || '') +
      ' | Duration: ' +
      (payload.durationMinutes || 30) +
      ' min | Total Marks: ' +
      (payload.totalMarks || 0) +
      ' | Pass: ' +
      (payload.passingPercentage || 40) +
      '%'
  );
  if (payload.description) {
    body.appendParagraph('Description: ' + payload.description);
  }
  if (payload.instructions) {
    body.appendParagraph('Instructions: ' + payload.instructions);
  }
  body.appendHorizontalRule();

  var imageErrors = [];
  var questions = Array.isArray(payload.questions) ? payload.questions : [];
  if (questions.length === 0) {
    body.appendParagraph('Questions have not been added yet.');
  } else {
    questions.forEach(function (q, idx) {
      var qNum = q.id || 'Q' + String(idx + 1).padStart(2, '0');
      var qTopic = q.typeOf || q.topic || payload.subject || 'General';
      var qType = q.type || 'single_choice';
      body
        .appendParagraph(
          qNum +
            ' [' +
            qTopic +
            ' · ' +
            qType +
            '] (' +
            (q.marks || 1) +
            ' marks): ' +
            (q.question || q.prompt || '')
        )
        .setHeading(DocumentApp.ParagraphHeading.HEADING3);

      var qImgUri = q.imageDataUri || q.imageUrl || '';
      if (qImgUri) {
        var imgResult = appendBase64ImageToDoc(body, qImgUri);
        if (imgResult && !imgResult.ok) {
          imageErrors.push(qNum + ': ' + imgResult.error);
        }
      }

      if (Array.isArray(q.options) && q.options.length > 0) {
        var correctList = Array.isArray(q.correctOptionIds) ? q.correctOptionIds : [];
        q.options.forEach(function (opt) {
          var isCorrect =
            opt.id === q.correctOption ||
            (opt.rawId && correctList.indexOf(opt.rawId) >= 0) ||
            correctList.indexOf(opt.id) >= 0;
          var mark = isCorrect ? ' [CORRECT]' : '';
          body.appendListItem(opt.id + '. ' + opt.text + mark);
        });
      } else if (q.correctTextAnswer || q.gradingRubric) {
        body.appendParagraph(
          'Expected Answer / Rubric: ' + (q.correctTextAnswer || q.gradingRubric)
        );
      }

      if (q.explanation) {
        body.appendParagraph('Explanation: ' + q.explanation);
      }
    });
  }

  var roster = Array.isArray(payload.allowedStudents) ? payload.allowedStudents : [];
  if (roster.length > 0) {
    body.appendHorizontalRule();
    body
      .appendParagraph('Authorized Student Roster (' + roster.length + ')')
      .setHeading(DocumentApp.ParagraphHeading.HEADING2);
    roster.forEach(function (stu, idx) {
      body.appendParagraph(
        idx +
          1 +
          '. ' +
          (stu.name || '') +
          ' | ID: ' +
          (stu.studentId || stu.registerNumber || '') +
          ' | Email: ' +
          (stu.email || '')
      );
    });
  }

  doc.saveAndClose();

  // 2. Structured ExamConfig.json in Drive
  var configJson = JSON.stringify(payload, null, 2);
  var configFile = null;
  if (payload.configFileId) {
    try {
      configFile = DriveApp.getFileById(payload.configFileId);
      configFile.setContent(configJson);
    } catch (e) {
      configFile = null;
    }
  }
  if (!configFile) {
    configFile = examFolder.createFile(
      'ExamConfig_' + testCode + '.json',
      configJson,
      MimeType.PLAIN_TEXT
    );
  }

  return {
    driveFolderId: examFolder.getId(),
    driveFolderUrl: examFolder.getUrl(),
    googleDocName: docName,
    googleDocId: doc.getId(),
    googleDocUrl: doc.getUrl(),
    configFileId: configFile.getId(),
    imageErrors: imageErrors,
  };
}

function upsertLogbookRow(record) {
  var logSheet = getLogbookSheet();
  var headers = logSheet.getRange(1, 1, 1, Math.max(18, logSheet.getLastColumn())).getValues()[0];
  var codeCol = headers.indexOf('Test Code');
  var tabCol = headers.indexOf('Result Tab Name');
  var lastRow = logSheet.getLastRow();
  var matchRow = -1;
  var existingRow = null;

  var targetCode = String(record.testCode || '').trim().toLowerCase();
  var targetTab = String(record.resultTabName || '').trim().toLowerCase();

  if (lastRow >= 2) {
    var rows = logSheet.getRange(2, 1, lastRow - 1, Math.max(18, logSheet.getLastColumn())).getValues();
    for (var i = 0; i < rows.length; i++) {
      var rCode = codeCol >= 0 ? String(rows[i][codeCol] || '').trim().toLowerCase() : '';
      var rTab = tabCol >= 0 ? String(rows[i][tabCol] || '').trim().toLowerCase() : '';
      if ((targetCode && rCode === targetCode) || (targetTab && rTab === targetTab)) {
        matchRow = i + 2;
        existingRow = rows[i];
        break;
      }
    }
  }

  var attended = existingRow ? Math.max(Number(record.attended) || 0, Number(existingRow[9]) || 0) : Number(record.attended) || 0;
  var avgMark = existingRow && attended > 0 && !(Number(record.averageMark) > 0) ? Number(existingRow[11]) || 0 : Number(record.averageMark) || 0;
  var highMark = existingRow && attended > 0 && !(Number(record.highestMark) > 0) ? Number(existingRow[12]) || 0 : Number(record.highestMark) || 0;
  var eligible = Number(record.eligibleStudents) || 0;

  var rowValues = [
    record.testCode || '',
    record.examName || '',
    record.facultyId || '',
    record.facultyName || '',
    record.createdDate || new Date().toISOString().slice(0, 10),
    record.examDate || '',
    record.scheduleWindow || '',
    Number(record.totalMarks) || 0,
    eligible,
    attended,
    Math.max(0, eligible - attended),
    avgMark,
    highMark,
    record.googleDocName || (existingRow ? String(existingRow[13] || '') : ''),
    record.googleDocId || (existingRow ? String(existingRow[14] || '') : ''),
    record.configFileId || (existingRow ? String(existingRow[15] || '') : ''),
    record.resultTabName || '',
    record.distributionType || 'Both',
  ];

  if (matchRow > 0) {
    logSheet.getRange(matchRow, 1, 1, rowValues.length).setValues([rowValues]);
  } else {
    logSheet.appendRow(rowValues);
  }
}

function recomputeAndSyncLogbookMetrics(resultSheet, tabName) {
  var lastRow = resultSheet.getLastRow();
  var attended = 0;
  var sum = 0;
  var maxMark = 0;
  if (lastRow >= 2) {
    var headers = resultSheet.getRange(1, 1, 1, resultSheet.getLastColumn()).getValues()[0];
    var markCol = headers.indexOf('Total Mark');
    if (markCol >= 0) {
      var markRows = resultSheet.getRange(2, markCol + 1, lastRow - 1, 1).getValues();
      attended = markRows.length;
      for (var i = 0; i < markRows.length; i++) {
        var val = Number(markRows[i][0]) || 0;
        sum += val;
        if (i === 0 || val > maxMark) maxMark = val;
      }
    }
  }
  var avgMark = attended > 0 ? Number((sum / attended).toFixed(2)) : 0;

  var logSheet = getLogbookSheet();
  var logLast = logSheet.getLastRow();
  if (logLast < 2) return;
  var logHeaders = logSheet.getRange(1, 1, 1, logSheet.getLastColumn()).getValues()[0];
  var tabCol = logHeaders.indexOf('Result Tab Name');
  var eligibleCol = logHeaders.indexOf('Eligible Students');
  var attendedCol = logHeaders.indexOf('Attended');
  var notAppearedCol = logHeaders.indexOf('Not Appeared');
  var avgCol = logHeaders.indexOf('Average Mark');
  var highCol = logHeaders.indexOf('Highest Mark');
  if (tabCol < 0) return;

  var targetLower = String(tabName || '').trim().toLowerCase();
  var logRows = logSheet.getRange(2, 1, logLast - 1, logSheet.getLastColumn()).getValues();
  for (var r = 0; r < logRows.length; r++) {
    if (String(logRows[r][tabCol] || '').trim().toLowerCase() === targetLower) {
      var eligible = eligibleCol >= 0 ? Number(logRows[r][eligibleCol]) || 0 : attended;
      var rowNum = r + 2;
      if (attendedCol >= 0) logSheet.getRange(rowNum, attendedCol + 1).setValue(attended);
      if (notAppearedCol >= 0) {
        logSheet.getRange(rowNum, notAppearedCol + 1).setValue(Math.max(0, eligible - attended));
      }
      if (avgCol >= 0) logSheet.getRange(rowNum, avgCol + 1).setValue(avgMark);
      if (highCol >= 0) logSheet.getRange(rowNum, highCol + 1).setValue(maxMark);
      break;
    }
  }
}

function findStudentRowIndex(sheet, studentId, email) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return -1;
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var idCol = headers.indexOf('Student ID');
  var mailCol = headers.indexOf('Student Mail');
  if (idCol < 0 || mailCol < 0) return -1;

  var normId = String(studentId || '').trim().toLowerCase();
  var normMail = String(email || '').trim().toLowerCase();
  var rows = sheet.getRange(2, 1, lastRow - 1, sheet.getLastColumn()).getValues();

  for (var i = 0; i < rows.length; i++) {
    var rId = String(rows[i][idCol] || '').trim().toLowerCase();
    var rMail = String(rows[i][mailCol] || '').trim().toLowerCase();
    if (rId === normId && rMail === normMail) {
      return i + 2;
    }
  }
  return -1;
}

function updateSheetRanks(sheet) {
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return;
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var markCol = headers.indexOf('Total Mark');
  var timeCol = headers.indexOf('Time Taken');
  var rankCol = headers.indexOf('Rank');
  if (markCol < 0 || rankCol < 0) return;

  var rows = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
  var scored = rows.map(function (r, idx) {
    return {
      idx: idx,
      mark: Number(r[markCol]) || 0,
      time: timeCol >= 0 ? Number(r[timeCol]) || 0 : 0,
    };
  });
  scored.sort(function (a, b) {
    if (b.mark !== a.mark) return b.mark - a.mark;
    return a.time - b.time;
  });

  var ranks = new Array(rows.length);
  for (var i = 0; i < scored.length; i++) {
    ranks[scored[i].idx] = [i + 1];
  }
  sheet.getRange(2, rankCol + 1, ranks.length, 1).setValues(ranks);
}

/**
 * Moves any misplaced exam sub-sheet tab accidentally written inside Exam_Logbook
 * over to its intended Department Spreadsheet (e.g., DemoDepartmentName01), preserving all student rows.
 */
function migrateStrayTabFromLogbook(targetDeptSs, tabName) {
  var cleanTab = sanitizeTabName(tabName);
  if (!cleanTab || !targetDeptSs || targetDeptSs.getId() === EXAM_LOGBOOK_SPREADSHEET_ID) return;
  try {
    var logSs = getLogbookSpreadsheet();
    var mainLogSheet = getLogbookSheet();
    var stray = logSs.getSheetByName(cleanTab);
    if (!stray || stray.getSheetId() === mainLogSheet.getSheetId()) return;

    var lastRow = stray.getLastRow();
    var lastCol = stray.getLastColumn();
    if (lastRow >= 1 && lastCol >= 1) {
      var values = stray.getRange(1, 1, lastRow, lastCol).getValues();
      var dest = targetDeptSs.getSheetByName(cleanTab) || targetDeptSs.insertSheet(cleanTab);
      if (dest.getLastRow() === 0) {
        dest.getRange(1, 1, values.length, lastCol).setValues(values);
        dest.setFrozenRows(1);
      } else if (values.length > 1) {
        var destHeaders = dest.getRange(1, 1, 1, dest.getLastColumn()).getValues()[0];
        var srcHeaders = values[0];
        var idIdx = srcHeaders.indexOf('Student ID');
        var mailIdx = srcHeaders.indexOf('Student Mail');
        for (var r = 1; r < values.length; r++) {
          var sId = idIdx >= 0 ? values[r][idIdx] : '';
          var sMail = mailIdx >= 0 ? values[r][mailIdx] : '';
          if (findStudentRowIndex(dest, sId, sMail) < 0) {
            var mappedRow = destHeaders.map(function (dh) {
              var si = srcHeaders.indexOf(dh);
              return si >= 0 ? values[r][si] : '';
            });
            dest.appendRow(mappedRow);
          }
        }
      }
      updateSheetRanks(dest);
      recomputeAndSyncLogbookMetrics(dest, cleanTab);
    }

    if (logSs.getSheets().length > 1) {
      logSs.deleteSheet(stray);
    }
  } catch (eMig) {}
}

function migrateAllStrayTabsFromLogbook() {
  try {
    var logSs = getLogbookSpreadsheet();
    var mainLogSheet = getLogbookSheet();
    var sheets = logSs.getSheets();
    if (sheets.length <= 1) return;
    for (var i = 0; i < sheets.length; i++) {
      var sh = sheets[i];
      if (sh.getSheetId() === mainLogSheet.getSheetId()) continue;
      var tName = sh.getName();
      if (tName === 'Exam_Logbook') continue;
      var deptSs = resolveDepartmentSpreadsheet({ subSheetName: tName });
      if (deptSs && deptSs.getId() !== EXAM_LOGBOOK_SPREADSHEET_ID) {
        migrateStrayTabFromLogbook(deptSs, tName);
      }
    }
  } catch (e) {}
}

function gradeSubmissionAgainstDriveConfig(answers, testCode, subSheetName) {
  try {
    var meta = findLogbookMetaByTestOrTab(testCode, subSheetName);
    if (!meta || !meta.configFileId) return null;
    var cfg = JSON.parse(DriveApp.getFileById(meta.configFileId).getBlob().getDataAsString());
    if (!cfg || !Array.isArray(cfg.questions) || cfg.questions.length === 0) return null;

    var total = 0;
    cfg.questions.forEach(function (q, idx) {
      var qid = q.id || 'Q' + String(idx + 1).padStart(2, '0');
      var qType = String(q.type || 'single_choice');
      if (qType === 'short_answer' || qType === 'descriptive') return;
      var ansRaw = String((answers && answers[qid]) || '').trim();
      if (!ansRaw || ansRaw.toLowerCase() === 'unanswered') return;

      var marks = Number(q.marks) || 1;
      var neg = Math.abs(Number(q.negativeMarks) || 0);
      var correctLetter = String(q.correctOption || 'A').trim().toUpperCase();
      var chosen = ansRaw
        .split(';')
        .map(function (t) {
          return t.trim().toUpperCase();
        })
        .filter(Boolean);

      if (chosen.length === 1 && chosen[0] === correctLetter) {
        total += marks;
      } else if (neg > 0) {
        total -= neg;
      }
    });
    return Number(Math.max(0, total).toFixed(2));
  } catch (e) {
    return null;
  }
}

function parseSheetResults(sheet) {
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 1 || lastCol < 1) {
    return { headers: [], rows: [] };
  }
  var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
  var headers = values[0].map(function (h) {
    return String(h || '').trim();
  });
  var rows = [];

  for (var r = 1; r < values.length; r++) {
    var raw = values[r];
    var entry = {
      rowNumber: r + 1,
      studentName: '',
      studentMail: '',
      studentId: '',
      totalMark: 0,
      timeTaken: 0,
      startTime: '',
      endTime: '',
      deviceName: '',
      browserName: '',
      proctoringStatus: '',
      rank: '',
      answers: {},
      questionTypes: {},
      questionTimes: {},
    };

    for (var c = 0; c < headers.length; c++) {
      var h = headers[c];
      var v = raw[c];
      if (h === 'Student Name') entry.studentName = String(v || '');
      else if (h === 'Student Mail') entry.studentMail = String(v || '');
      else if (h === 'Student ID') entry.studentId = String(v || '');
      else if (h === 'Total Mark') entry.totalMark = Number(v) || 0;
      else if (h === 'Time Taken') entry.timeTaken = Number(v) || 0;
      else if (h === 'Start Time') entry.startTime = v instanceof Date ? v.toISOString() : String(v || '');
      else if (h === 'End Time') entry.endTime = v instanceof Date ? v.toISOString() : String(v || '');
      else if (h === 'Device Name') entry.deviceName = String(v || '');
      else if (h === 'Browser Name') entry.browserName = String(v || '');
      else if (h === 'Proctoring Status') entry.proctoringStatus = String(v || '');
      else if (h === 'Rank') entry.rank = String(v || '');
      else if (/_Type$/.test(h)) {
        var qtKey = h.replace(/_Type$/, '');
        entry.questionTypes[qtKey] = String(v || '');
      } else if (/_Time$/.test(h)) {
        var qKey = h.replace(/_Time$/, '');
        entry.questionTimes[qKey] = Number(v) || 0;
      } else if (/^Q\d+/i.test(h)) {
        entry.answers[h] = String(v || '');
      }
    }

    if (entry.studentId || entry.studentName || entry.studentMail) {
      rows.push(entry);
    }
  }

  return { headers: headers, rows: rows };
}

function jsonResponse(obj, callback) {
  var json = JSON.stringify(obj);
  if (callback) {
    return ContentService.createTextOutput(callback + '(' + json + ');').setMimeType(
      ContentService.MimeType.JAVASCRIPT
    );
  }
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}

function doGet(e) {
  var p = (e && e.parameter) || {};
  var action = String(p.action || '').trim();
  var cb = String(p.callback || '').trim();
  var targetTabParam =
    p.subSheetName ||
    p.targetSheet ||
    [p.examName, p.examDate, p.slotNo, p.facultyId].filter(Boolean).join('_');
  var ss = resolveDepartmentSpreadsheet({
    spreadsheetId: p.spreadsheetId,
    spreadsheetName: p.spreadsheetName,
    subSheetName: targetTabParam,
    testCode: p.testCode,
  });

  try {
    if (action === 'getLogbook') {
      migrateAllStrayTabsFromLogbook();
      var logSheet = getLogbookSheet();
      var lastRow = logSheet.getLastRow();
      var entries = [];
      if (lastRow >= 2) {
        var rows = logSheet.getRange(2, 1, lastRow - 1, 18).getValues();
        entries = rows
          .map(function (r) {
            return {
              testCode: String(r[0] || ''),
              examName: String(r[1] || ''),
              facultyId: String(r[2] || ''),
              facultyName: String(r[3] || ''),
              createdDate: formatDateCell(r[4]),
              examDate: formatDateCell(r[5]),
              scheduleWindow: String(r[6] || ''),
              totalMarks: Number(r[7]) || 0,
              eligibleStudents: Number(r[8]) || 0,
              attended: Number(r[9]) || 0,
              notAppeared: Number(r[10]) || 0,
              averageMark: Number(r[11]) || 0,
              highestMark: Number(r[12]) || 0,
              googleDocName: String(r[13] || ''),
              googleDocId: String(r[14] || ''),
              configFileId: String(r[15] || ''),
              resultTabName: String(r[16] || ''),
              distributionType: String(r[17] || 'Both'),
            };
          })
          .filter(function (entry) {
            return Boolean(entry.testCode || entry.examName || entry.resultTabName);
          });
      }
      return jsonResponse({ ok: true, version: SCRIPT_VERSION, entries: entries }, cb);
    }

    if (action === 'getResults') {
      var tabTarget = sanitizeTabName(targetTabParam);
      migrateStrayTabFromLogbook(ss, tabTarget);
      var resultSheet = ss.getSheetByName(tabTarget);
      if (!resultSheet) {
        return jsonResponse(
          {
            ok: true,
            version: SCRIPT_VERSION,
            found: false,
            spreadsheetId: ss.getId(),
            spreadsheetName: ss.getName(),
            tabName: tabTarget,
            headers: [],
            rows: [],
          },
          cb
        );
      }
      var parsedRes = parseSheetResults(resultSheet);
      recomputeAndSyncLogbookMetrics(resultSheet, tabTarget);
      return jsonResponse(
        {
          ok: true,
          version: SCRIPT_VERSION,
          found: true,
          spreadsheetId: ss.getId(),
          spreadsheetName: ss.getName(),
          tabName: tabTarget,
          headers: parsedRes.headers,
          rows: parsedRes.rows,
        },
        cb
      );
    }

    if (action === 'getExamConfig') {
      var cfgId = String(p.configFileId || '').trim();
      var docId = String(p.googleDocId || '').trim();
      var tCode = String(p.testCode || '').trim().toLowerCase();

      if ((!cfgId || !docId) && tCode) {
        var meta = findLogbookMetaByTestOrTab(tCode, '');
        if (meta) {
          if (!docId) docId = meta.googleDocId;
          if (!cfgId) cfgId = meta.configFileId;
        }
      }

      var configData = null;
      var docText = '';
      var docTitle = '';
      var driveErr = '';

      if (cfgId) {
        try {
          var cfgFile = DriveApp.getFileById(cfgId);
          configData = JSON.parse(cfgFile.getBlob().getDataAsString());
        } catch (errCfg) {
          driveErr += 'Config error: ' + String(errCfg) + ' ';
        }
      }

      if (docId) {
        try {
          var gDoc = DocumentApp.openById(docId);
          docTitle = gDoc.getName();
          docText = gDoc.getBody().getText();
        } catch (errDoc) {
          driveErr += 'Doc error: ' + String(errDoc);
        }
      }

      return jsonResponse(
        {
          ok: true,
          version: SCRIPT_VERSION,
          config: configData,
          configFileId: cfgId,
          googleDocId: docId,
          googleDocName: docTitle,
          googleDocText: docText,
          error: driveErr.trim(),
        },
        cb
      );
    }

    if (action === 'createSheet') {
      var lock = LockService.getScriptLock();
      lock.waitLock(15000);
      try {
        var qOrder = p.questionOrder ? String(p.questionOrder).split(',').filter(Boolean) : [];
        var res = ensureExamTab(ss, targetTabParam, qOrder);
        migrateStrayTabFromLogbook(ss, res.tabName);
        return jsonResponse(
          {
            ok: true,
            version: SCRIPT_VERSION,
            created: res.created,
            tabName: res.tabName,
            spreadsheet: ss.getName(),
            spreadsheetId: ss.getId(),
            error: '',
          },
          cb
        );
      } finally {
        lock.releaseLock();
      }
    }

    if (action === 'checkStudent') {
      var tabCheck = sanitizeTabName(targetTabParam);
      migrateStrayTabFromLogbook(ss, tabCheck);
      var sheetCheck = ss.getSheetByName(tabCheck);
      if (!sheetCheck) {
        return jsonResponse(
          {
            ok: true,
            exists: false,
            alreadyAttended: false,
            rowNumber: -1,
            tabName: tabCheck,
            spreadsheetId: ss.getId(),
            error: '',
          },
          cb
        );
      }
      var rowNum = findStudentRowIndex(sheetCheck, p.studentId, p.email);
      return jsonResponse(
        {
          ok: true,
          exists: rowNum > 0,
          alreadyAttended: rowNum > 0,
          rowNumber: rowNum,
          tabName: tabCheck,
          spreadsheetId: ss.getId(),
          error: '',
        },
        cb
      );
    }

    if (action === 'status') {
      var subId = String(p.submissionId || '').trim();
      var props = PropertiesService.getScriptProperties();
      var state = subId ? props.getProperty('SUB_' + subId) : null;
      if (state === 'DUP') {
        return jsonResponse(
          {
            ok: true,
            saved: false,
            duplicateStudent: true,
            submissionId: subId,
            version: SCRIPT_VERSION,
            error: 'Re-attempt blocked.',
          },
          cb
        );
      }
      return jsonResponse(
        {
          ok: true,
          saved: state === 'SAVED',
          duplicateStudent: false,
          submissionId: subId,
          version: SCRIPT_VERSION,
          error: '',
        },
        cb
      );
    }

    return jsonResponse(
      { ok: true, service: SERVICE_NAME, spreadsheet: ss.getName(), spreadsheetId: ss.getId(), version: SCRIPT_VERSION },
      cb
    );
  } catch (errGet) {
    return jsonResponse({ ok: false, version: SCRIPT_VERSION, error: String(errGet) }, cb);
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var raw =
      (e && e.parameter && e.parameter.payload) || (e && e.postData && e.postData.contents) || '{}';
    var payload = JSON.parse(raw);

    if (payload.action === 'createExamRecord') {
      var ssExam = resolveDepartmentSpreadsheet({
        spreadsheetId: payload.spreadsheetId,
        spreadsheetName: payload.department || payload.spreadsheetName,
        subSheetName: payload.subSheetName || payload.resultTabName,
        testCode: payload.testCode,
      });
      var qOrderCreate = Array.isArray(payload.questionOrder) ? payload.questionOrder : [];
      var tabEnsure = ensureExamTab(
        ssExam,
        payload.subSheetName || payload.resultTabName,
        qOrderCreate
      );
      migrateStrayTabFromLogbook(ssExam, tabEnsure.tabName);

      var artifacts = {
        driveFolderId: payload.driveFolderId || '',
        driveFolderUrl: '',
        googleDocName: payload.testCode ? payload.testCode + ' - QuestionPaper' : '',
        googleDocId: payload.googleDocId || '',
        googleDocUrl: '',
        configFileId: payload.configFileId || '',
        imageErrors: [],
      };
      var docError = '';

      try {
        artifacts = createOrUpdateExamArtifacts(payload);
        if (Array.isArray(artifacts.imageErrors) && artifacts.imageErrors.length > 0) {
          docError = 'Image embed notice: ' + artifacts.imageErrors.join('; ');
        }
      } catch (errArt) {
        docError = String(errArt);
      }

      upsertLogbookRow({
        testCode: payload.testCode,
        examName: payload.examName || payload.title,
        facultyId: payload.facultyId,
        facultyName: payload.facultyName,
        createdDate: payload.createdDate || new Date().toISOString().slice(0, 10),
        examDate: payload.examDate,
        scheduleWindow: (payload.windowStart || '') + ' - ' + (payload.windowEnd || ''),
        totalMarks: payload.totalMarks,
        eligibleStudents: payload.eligibleStudents || 0,
        attended: 0,
        notAppeared: payload.eligibleStudents || 0,
        averageMark: 0,
        highestMark: 0,
        googleDocName: artifacts.googleDocName,
        googleDocId: artifacts.googleDocId,
        configFileId: artifacts.configFileId,
        resultTabName: tabEnsure.tabName,
        distributionType: payload.distributionType || 'HTML',
      });
      recomputeAndSyncLogbookMetrics(tabEnsure.sheet, tabEnsure.tabName);

      return jsonResponse(
        {
          ok: true,
          version: SCRIPT_VERSION,
          spreadsheetId: ssExam.getId(),
          spreadsheetName: ssExam.getName(),
          tabName: tabEnsure.tabName,
          driveFolderId: artifacts.driveFolderId,
          driveFolderUrl: artifacts.driveFolderUrl,
          googleDocName: artifacts.googleDocName,
          googleDocId: artifacts.googleDocId,
          googleDocUrl: artifacts.googleDocUrl,
          configFileId: artifacts.configFileId,
          imageErrors: artifacts.imageErrors || [],
          logbookUpdated: true,
          docError: docError,
        },
        ''
      );
    }

    if (payload.action === 'deleteExamRecord') {
      var targetCodeDel = String(payload.testCode || '').trim().toLowerCase();
      var targetTabDel = sanitizeTabName(payload.subSheetName || payload.resultTabName || '').toLowerCase();
      var logDeleted = false;
      var subSheetDeleted = false;

      try {
        var logSheetDel = getLogbookSheet();
        var lastLogRow = logSheetDel.getLastRow();
        if (lastLogRow >= 2) {
          var logHeadersDel = logSheetDel.getRange(1, 1, 1, Math.max(18, logSheetDel.getLastColumn())).getValues()[0];
          var cCol = logHeadersDel.indexOf('Test Code');
          var tCol = logHeadersDel.indexOf('Result Tab Name');
          var logRowsDel = logSheetDel.getRange(2, 1, lastLogRow - 1, Math.max(18, logSheetDel.getLastColumn())).getValues();
          for (var lr = logRowsDel.length - 1; lr >= 0; lr--) {
            var rCodeDel = cCol >= 0 ? String(logRowsDel[lr][cCol] || '').trim().toLowerCase() : '';
            var rTabDel = tCol >= 0 ? sanitizeTabName(logRowsDel[lr][tCol] || '').toLowerCase() : '';
            if ((targetCodeDel && rCodeDel === targetCodeDel) || (targetTabDel && rTabDel === targetTabDel)) {
              logSheetDel.deleteRow(lr + 2);
              logDeleted = true;
            }
          }
        }
      } catch (eDelLog) {}

      try {
        var ssDel = resolveDepartmentSpreadsheet({
          spreadsheetId: payload.spreadsheetId,
          spreadsheetName: payload.department || payload.spreadsheetName,
          subSheetName: payload.subSheetName || payload.resultTabName,
          testCode: payload.testCode,
        });
        var rawTabDel = sanitizeTabName(payload.subSheetName || payload.resultTabName || '');
        if (ssDel && rawTabDel) {
          var tabToDelete = ssDel.getSheetByName(rawTabDel);
          if (tabToDelete) {
            if (ssDel.getSheets().length <= 1) {
              var fallbackName = rawTabDel === 'Sheet1' ? 'Overview' : 'Sheet1';
              if (!ssDel.getSheetByName(fallbackName)) {
                ssDel.insertSheet(fallbackName);
              }
            }
            if (ssDel.getSheets().length > 1) {
              ssDel.deleteSheet(tabToDelete);
              subSheetDeleted = true;
            }
          }
        }
      } catch (eDelSub) {}

      return jsonResponse(
        {
          ok: true,
          version: SCRIPT_VERSION,
          logDeleted: logDeleted,
          subSheetDeleted: subSheetDeleted,
        },
        ''
      );
    }

    var tab =
      payload.subSheetName ||
      payload.targetSheet ||
      [payload.examName, payload.examDate, payload.slotNo, payload.facultyId]
        .filter(Boolean)
        .join('_');

    var ss = resolveDepartmentSpreadsheet({
      spreadsheetId: payload.spreadsheetId,
      spreadsheetName: payload.spreadsheetName || payload.department,
      subSheetName: tab,
      testCode: payload.testCode,
    });

    var qOrder = Array.isArray(payload.questionOrder) ? payload.questionOrder : [];
    if (qOrder.length === 0 && payload.answers) {
      qOrder = Object.keys(payload.answers).filter(function (k) {
        return /^Q\d+/i.test(k);
      });
    }

    var ensured = ensureExamTab(ss, tab, qOrder);
    migrateStrayTabFromLogbook(ss, ensured.tabName);
    var sheet = ensured.sheet;

    var student = payload.student || {};
    var subId = String(payload.submissionId || '').trim();
    var props = PropertiesService.getScriptProperties();

    if (findStudentRowIndex(sheet, student.id, student.email) > 0) {
      if (subId) props.setProperty('SUB_' + subId, 'DUP');
      return jsonResponse(
        {
          ok: true,
          saved: false,
          duplicateStudent: true,
          spreadsheetId: ss.getId(),
          tabName: ensured.tabName,
          error: 'Duplicate submission blocked.',
        },
        ''
      );
    }

    var answers = payload.answers || {};
    var qTimes = payload.questionTimes || {};
    var qTypes = payload.questionTypes || {};
    var qResults = payload.questionResults || {};
    var computedTotalMark = Number(payload.totalMark) || 0;
    if (payload.needsServerGrading) {
      var serverGraded = gradeSubmissionAgainstDriveConfig(answers, payload.testCode, ensured.tabName);
      if (serverGraded !== null) {
        computedTotalMark = serverGraded;
      }
    }

    var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    var row = headers.map(function (h) {
      if (h === 'Student Name') return student.name || '';
      if (h === 'Student Mail') return student.email || '';
      if (h === 'Student ID') return student.id || '';
      if (h === 'Total Mark') return computedTotalMark;
      if (h === 'Time Taken') return Number(payload.timeTaken) || 0;
      if (h === 'Start Time') return payload.startTime || payload.startedAt || '';
      if (h === 'End Time') return payload.endTime || payload.submittedAt || '';
      if (h === 'Device Name') return payload.deviceName || payload.laptopName || '';
      if (h === 'Browser Name') return payload.browserName || '';
      if (h === 'Proctoring Status') {
        return payload.proctoringStatus || (payload.malpractice ? 'Malpractice' : 'Normal');
      }
      if (h === 'Rank') return '';
      if (/_Type$/.test(h)) {
        var qtKey = h.replace(/_Type$/, '');
        return qTypes[qtKey] || (qResults[qtKey] && qResults[qtKey].typeOf) || '';
      }
      if (/_Time$/.test(h)) {
        var qKey = h.replace(/_Time$/, '');
        return Number(qTimes[qKey]) || 0;
      }
      return answers[h] || 'Unanswered';
    });

    sheet.appendRow(row);
    if (subId) props.setProperty('SUB_' + subId, 'SAVED');
    updateSheetRanks(sheet);
    recomputeAndSyncLogbookMetrics(sheet, ensured.tabName);

    return jsonResponse(
      {
        ok: true,
        version: SCRIPT_VERSION,
        saved: true,
        spreadsheetId: ss.getId(),
        spreadsheetName: ss.getName(),
        tabName: ensured.tabName,
        submissionId: subId,
      },
      ''
    );
  } catch (errPost) {
    return jsonResponse({ ok: false, version: SCRIPT_VERSION, error: String(errPost) }, '');
  } finally {
    lock.releaseLock();
  }
}
