/**
 * Talent IQ — Unified Data Base Script Web App (`Code.gs`, v19)
 *
 * Connects all platform Data Base & Drive stores via ONE deployment:
 *   - Master Logbook Data Base (`Exam_Logbook` & `Deletion_Log`): 11myebPkSwxz-uYo-hRx60FcuhuhnVx1OVLGKIQkozGg
 *   - Default Department Result Data Base (`DemoDepartmentName01`): 1g3cCkhEKuBypVkAkKVTxVw6GqJ21VHQwq9uGUVVLMUg
 *   - Central Drive Folder (`MCQstore`):                             1BRCYQYxs8sKu8SN0QbeiaYy6nGS4YlY_
 *
 * Deploy as Web App: Execute as "Me", Who has access "Anyone".
 */

var SERVICE_NAME = 'Talent IQ Exam Data';
var SCRIPT_VERSION = 'dynamic-19';
var EXAM_LOGBOOK_SPREADSHEET_ID = '11myebPkSwxz-uYo-hRx60FcuhuhnVx1OVLGKIQkozGg';
var DEFAULT_DEPARTMENT_SPREADSHEET_ID = '1g3cCkhEKuBypVkAkKVTxVw6GqJ21VHQwq9uGUVVLMUg';
var DEFAULT_DEPARTMENT_NAME = 'DemoDepartmentName01';
var MCQ_STORE_FOLDER_ID = '1BRCYQYxs8sKu8SN0QbeiaYy6nGS4YlY_';
var DELETION_LOG_TAB_NAME = 'Deletion_Log';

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
  'Time Lock',
  'Location Lock',
  'Latitude',
  'Longitude',
  'Radius (m)',
  'Passcode Lock',
  'Faculty Passcode',
  'Paper Role',
  'Parent Test Code',
  'Slot Name',
  'Session Mode',
];

var DELETION_LOG_HEADERS = [
  'Deleted At',
  'Entity Type',
  'Test Code',
  'Title / Exam Name',
  'Slot Name',
  'Parent Test Code',
  'Deleted By Name',
  'Deleted By ID',
  'Deleted By Email',
  'Deleted By Role',
  'Department',
  'Result Tab Name',
  'Eligible Students',
  'Attended Submissions',
  'Drive Cleaned',
  'Details / Cascade Note',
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

function formatTimestampCell(val) {
  if (val instanceof Date) {
    return val.toISOString();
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
  } else {
    var lastCol = Math.max(1, sheet.getLastColumn());
    var curHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    for (var hi = 0; hi < LOGBOOK_HEADERS.length; hi++) {
      if (hi >= curHeaders.length || !String(curHeaders[hi] || '').trim()) {
        sheet.getRange(1, hi + 1).setValue(LOGBOOK_HEADERS[hi]);
      }
    }
  }
  return sheet;
}

function getDeletionLogSheet() {
  var ss = getLogbookSpreadsheet();
  var sheet = ss.getSheetByName(DELETION_LOG_TAB_NAME);
  if (!sheet) {
    sheet = ss.insertSheet(DELETION_LOG_TAB_NAME);
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, DELETION_LOG_HEADERS.length).setValues([DELETION_LOG_HEADERS]);
    sheet.getRange(1, 1, 1, DELETION_LOG_HEADERS.length).setFontWeight('bold');
    sheet.setFrozenRows(1);
  } else {
    var lastCol = Math.max(1, sheet.getLastColumn());
    var curHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
    for (var hi = 0; hi < DELETION_LOG_HEADERS.length; hi++) {
      if (hi >= curHeaders.length || !String(curHeaders[hi] || '').trim()) {
        sheet.getRange(1, hi + 1).setValue(DELETION_LOG_HEADERS[hi]);
      }
    }
  }
  return sheet;
}

function haversineMetersServer(lat1, lon1, lat2, lon2) {
  var R = 6371000;
  var r = Math.PI / 180;
  var dLat = (lat2 - lat1) * r;
  var dLon = (lon2 - lon1) * r;
  var a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function sha256BytesServer(text) {
  var signed = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(text || ''),
    Utilities.Charset.UTF_8
  );
  var out = [];
  for (var i = 0; i < signed.length; i++) {
    out.push((signed[i] + 256) % 256);
  }
  return out;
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
    var rows = logSheet.getRange(2, 1, last - 1, Math.max(LOGBOOK_HEADERS.length, logSheet.getLastColumn())).getValues();
    for (var i = 0; i < rows.length; i++) {
      var rCode = String(rows[i][0] || '').trim().toLowerCase();
      var rTab = sanitizeTabName(rows[i][16] || '').toLowerCase();
      if ((tCode && rCode === tCode) || (tTab && rTab === tTab)) {
        var latVal = rows[i][20];
        var lonVal = rows[i][21];
        var radVal = rows[i][22];
        var hasLat = latVal !== '' && latVal !== null && latVal !== undefined && isFinite(Number(latVal));
        var hasLon = lonVal !== '' && lonVal !== null && lonVal !== undefined && isFinite(Number(lonVal));
        return {
          testCode: String(rows[i][0] || ''),
          googleDocId: String(rows[i][14] || '').trim(),
          configFileId: String(rows[i][15] || '').trim(),
          resultTabName: String(rows[i][16] || '').trim(),
          timeLockEnabled: String(rows[i][18] || '').trim().toLowerCase() !== 'disabled',
          geoLockEnabled: String(rows[i][19] || '').trim().toLowerCase() === 'enabled',
          geoLatitude: hasLat ? Number(latVal) : null,
          geoLongitude: hasLon ? Number(lonVal) : null,
          geoRadiusMeters: isFinite(Number(radVal)) && Number(radVal) > 0 ? Number(radVal) : 200,
          passcodeLockEnabled: String(rows[i][23] || '').trim().toLowerCase() === 'enabled',
          examPasscode: String(rows[i][24] || '').trim(),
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
  var startCols = ['Student Name', 'Student Mail', 'Student ID', 'Clan Name'];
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
    'Live Status',
    'Sync Seq',
    'Last Synced',
    'Rank',
  ];
  return startCols.concat(qCols).concat(endCols);
}

function ensureExamTab(ss, tabName, questionOrder, options) {
  options = options || {};
  var cleanName = sanitizeTabName(tabName) || 'TalentIQ_Exam';
  var prevName = sanitizeTabName(options.previousSubSheetName || '');
  var dbMode = String(options.subSheetDatabaseMode || '').trim();
  var renamedFrom = '';

  if (
    prevName &&
    prevName.toLowerCase() !== cleanName.toLowerCase() &&
    prevName.toLowerCase() !== 'exam_logbook' &&
    prevName.toLowerCase() !== 'deletion_log' &&
    dbMode === 'continue_old_rename'
  ) {
    var oldSheet = ss.getSheetByName(prevName);
    if (oldSheet) {
      var existingTarget = ss.getSheetByName(cleanName);
      if (!existingTarget) {
        oldSheet.setName(cleanName);
        renamedFrom = prevName;
      } else if (existingTarget.getSheetId() !== oldSheet.getSheetId()) {
        if (existingTarget.getLastRow() <= 1) {
          ss.deleteSheet(existingTarget);
          oldSheet.setName(cleanName);
          renamedFrom = prevName;
        } else {
          var oldLastRow = oldSheet.getLastRow();
          var oldLastCol = oldSheet.getLastColumn();
          if (oldLastRow > 1 && oldLastCol >= 1) {
            var oldVals = oldSheet.getRange(1, 1, oldLastRow, oldLastCol).getValues();
            var srcHeaders = oldVals[0];
            var destHeaders = existingTarget
              .getRange(1, 1, 1, existingTarget.getLastColumn())
              .getValues()[0];
            var idIdx = srcHeaders.indexOf('Student ID');
            var mailIdx = srcHeaders.indexOf('Student Mail');
            var nameIdx = srcHeaders.indexOf('Student Name');
            for (var r = 1; r < oldVals.length; r++) {
              var sId = idIdx >= 0 ? oldVals[r][idIdx] : '';
              var sMail = mailIdx >= 0 ? oldVals[r][mailIdx] : '';
              var sName = nameIdx >= 0 ? oldVals[r][nameIdx] : '';
              if (!hasStudentIdentityValues(sName, sMail, sId)) continue;
              if (findStudentRowIndex(existingTarget, sId, sMail) < 0) {
                var mappedRow = destHeaders.map(function (dh) {
                  var si = srcHeaders.indexOf(dh);
                  return si >= 0 ? oldVals[r][si] : '';
                });
                existingTarget.appendRow(mappedRow);
              }
            }
            updateSheetRanks(existingTarget);
          }
          if (ss.getSheets().length > 1) {
            ss.deleteSheet(oldSheet);
          }
          renamedFrom = prevName;
        }
      }
    }
  }

  var sheet = ss.getSheetByName(cleanName);
  var created = false;
  var effectiveOrder = Array.isArray(questionOrder) ? questionOrder : [];

  if (!sheet) {
    sheet = ss.insertSheet(cleanName);
    created = true;
    var headers = buildCanonicalHeaders(effectiveOrder);
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    sheet.setFrozenRows(1);
  } else if (sheet.getLastRow() === 0) {
    var headers2 = buildCanonicalHeaders(effectiveOrder);
    sheet.getRange(1, 1, 1, headers2.length).setValues([headers2]);
    sheet.setFrozenRows(1);
  } else if (sheet.getLastRow() >= 1) {
    var lastCol = sheet.getLastColumn();
    var existingHeaders =
      lastCol > 0
        ? sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
            return String(h || '').trim();
          })
        : [];
    var expectedHeaders = buildCanonicalHeaders(effectiveOrder);
    var missingHeaders = expectedHeaders.filter(function (eh) {
      return existingHeaders.indexOf(eh) === -1;
    });
    if (missingHeaders.length > 0) {
      sheet.getRange(1, lastCol + 1, 1, missingHeaders.length).setValues([missingHeaders]);
    }
  }

  return {
    sheet: sheet,
    created: created,
    tabName: cleanName,
    renamed: Boolean(renamedFrom),
    previousTabName: renamedFrom,
  };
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
  var isLiveQuizDoc = String(payload.sessionMode || '').trim().toLowerCase() === 'live_quiz';
  if (String(payload.paperRole || '').trim().toLowerCase() === 'slot' || isLiveQuizDoc) {
    body.appendParagraph(
      'Session Type: ' +
        (isLiveQuizDoc ? 'Live Quiz Session' : 'Exam Session') +
        (payload.slotName ? ' (Slot: ' + payload.slotName + ')' : '') +
        ' | Master Paper Code: ' +
        (payload.parentPaperTestCode || '—') +
        ' | Data Base Tab: ' +
        (payload.subSheetName || payload.resultTabName || '')
    );
  }
  body.appendParagraph(
    'Subject: ' +
      (payload.subject || 'General') +
      ' | Faculty: ' +
      (payload.facultyName || '') +
      ' (' +
      (payload.facultyId || '') +
      ')'
  );
  var bankCount = Array.isArray(payload.questions) ? payload.questions.length : 0;
  var rqlNum = Number(payload.randomQuestionLimit) || 0;
  var hasRandomLimit = rqlNum >= 1 && bankCount > 0 && rqlNum < bankCount;
  var marksText = String(payload.totalMarks || 0);
  if (hasRandomLimit && Number(payload.bankTotalMarks) > 0 && Number(payload.bankTotalMarks) !== Number(payload.totalMarks)) {
    marksText += ' per student (Bank: ' + payload.bankTotalMarks + ')';
  }
  var qCountText = hasRandomLimit
    ? ' | Questions: ' + Math.floor(rqlNum) + ' random/student (from ' + bankCount + ')'
    : bankCount > 0
      ? ' | Questions: ' + bankCount
      : '';

  body.appendParagraph(
    'Schedule: ' +
      (payload.examDate || '') +
      ' ' +
      (payload.windowStart || '') +
      ' - ' +
      (payload.windowEnd || '') +
      ' | Duration: ' +
      (payload.durationMinutes || 30) +
      ' min' +
      qCountText +
      ' | Total Marks: ' +
      marksText +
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
      var lockedTag = q.locked ? ' [LOCKED]' : '';
      body
        .appendParagraph(
          qNum +
            ' [' +
            qTopic +
            ' · ' +
            qType +
            '] (' +
            (q.marks || 1) +
            ' marks)' +
            lockedTag +
            ': ' +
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
        var correctOptionTokens = String(q.correctOption || '')
          .split(/[;,]/)
          .map(function (t) {
            return t.trim().toUpperCase();
          })
          .filter(Boolean);
        q.options.forEach(function (opt) {
          var optIdUpper = String(opt.id || '').trim().toUpperCase();
          var isCorrect =
            correctOptionTokens.indexOf(optIdUpper) >= 0 ||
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
      var clanPart = stu.clanName ? ' | Clan: ' + stu.clanName : '';
      body.appendParagraph(
        idx +
          1 +
          '. ' +
          (stu.name || '') +
          ' | ID: ' +
          (stu.studentId || stu.registerNumber || '') +
          ' | Email: ' +
          (stu.email || '') +
          clanPart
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
  var totalCols = Math.max(LOGBOOK_HEADERS.length, logSheet.getLastColumn());
  var headers = logSheet.getRange(1, 1, 1, totalCols).getValues()[0];
  var codeCol = headers.indexOf('Test Code');
  var tabCol = headers.indexOf('Result Tab Name');
  var lastRow = logSheet.getLastRow();
  var matchRow = -1;
  var existingRow = null;

  var targetCode = String(record.testCode || '').trim().toLowerCase();
  var targetTab = String(record.resultTabName || '').trim().toLowerCase();
  var targetPrevTab = String(record.previousSubSheetName || '').trim().toLowerCase();

  if (lastRow >= 2) {
    var rows = logSheet.getRange(2, 1, lastRow - 1, totalCols).getValues();
    for (var i = 0; i < rows.length; i++) {
      var rCode = codeCol >= 0 ? String(rows[i][codeCol] || '').trim().toLowerCase() : '';
      var rTab = tabCol >= 0 ? String(rows[i][tabCol] || '').trim().toLowerCase() : '';
      if (
        (targetCode && rCode === targetCode) ||
        (targetTab && rTab === targetTab) ||
        (targetPrevTab && rTab === targetPrevTab)
      ) {
        matchRow = i + 2;
        existingRow = rows[i];
        break;
      }
    }
  }

  var isFreshSheetMode = String(record.subSheetDatabaseMode || '').trim() === 'create_new_sheet';
  var attended =
    existingRow && !isFreshSheetMode
      ? Math.max(Number(record.attended) || 0, Number(existingRow[9]) || 0)
      : Number(record.attended) || 0;
  var avgMark =
    existingRow && !isFreshSheetMode && attended > 0 && !(Number(record.averageMark) > 0)
      ? Number(existingRow[11]) || 0
      : Number(record.averageMark) || 0;
  var highMark =
    existingRow && !isFreshSheetMode && attended > 0 && !(Number(record.highestMark) > 0)
      ? Number(existingRow[12]) || 0
      : Number(record.highestMark) || 0;
  var eligible = Number(record.eligibleStudents) || 0;

  var timeLockText = record.timeLockEnabled === false ? 'Disabled' : 'Enabled';
  var geoEnabled = Boolean(record.geoLockEnabled);
  var hasLat = record.geoLatitude !== null && record.geoLatitude !== undefined && record.geoLatitude !== '' && isFinite(Number(record.geoLatitude));
  var hasLon = record.geoLongitude !== null && record.geoLongitude !== undefined && record.geoLongitude !== '' && isFinite(Number(record.geoLongitude));
  var geoRad = isFinite(Number(record.geoRadiusMeters)) && Number(record.geoRadiusMeters) > 0 ? Number(record.geoRadiusMeters) : 200;
  var passEnabled = Boolean(record.passcodeLockEnabled);
  var passVal = passEnabled && record.examPasscode ? String(record.examPasscode).trim() : '';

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
    record.distributionType || 'HTML',
    timeLockText,
    geoEnabled ? 'Enabled' : 'Disabled',
    geoEnabled && hasLat ? Number(record.geoLatitude) : '',
    geoEnabled && hasLon ? Number(record.geoLongitude) : '',
    geoEnabled ? geoRad : '',
    passEnabled ? 'Enabled' : 'Disabled',
    passVal,
    String(record.paperRole || '').trim().toLowerCase() === 'slot' ? 'Slot' : 'Paper',
    record.parentPaperTestCode || '',
    record.slotName || '',
    String(record.sessionMode || '').trim().toLowerCase() === 'live_quiz' ? 'Live Quiz' : 'Exam',
  ];

  if (matchRow > 0) {
    logSheet.getRange(matchRow, 1, 1, rowValues.length).setValues([rowValues]);
  } else {
    logSheet.appendRow(rowValues);
  }
}

function isRowUnattemptedStatusVal(statusVal) {
  var ls = String(statusVal === null || statusVal === undefined ? '' : statusVal)
    .trim()
    .toLowerCase();
  return ls === 'not appeared' || ls === 'not_appeared' || ls === 'registered' || ls === 'absent';
}

function isRowAttendedValues(rowVals, headers) {
  if (!rowVals || !headers) return false;
  if (!isRowValidStudentIdentityServer(rowVals, headers)) return false;
  var lsCol = headers.indexOf('Live Status');
  var endCol = headers.indexOf('End Time');
  var startCol = headers.indexOf('Start Time');
  var markCol = headers.indexOf('Total Mark');

  var ls = lsCol >= 0 ? String(rowVals[lsCol] || '').trim().toLowerCase() : '';
  var endT = endCol >= 0 ? String(rowVals[endCol] || '').trim() : '';
  var startT = startCol >= 0 ? String(rowVals[startCol] || '').trim() : '';

  var hasAttemptedQ = false;
  for (var c = 0; c < headers.length; c++) {
    if (/^Q\d+$/i.test(String(headers[c] || '').trim()) && isAttemptedCellServer(rowVals[c])) {
      hasAttemptedQ = true;
      break;
    }
  }

  if (isRowUnattemptedStatusVal(ls) && !endT && !hasAttemptedQ) {
    return false;
  }
  if (ls === 'in progress' || ls === 'in_progress' || ls === 'submitted' || ls === 'attended') {
    return true;
  }
  if (!ls) {
    var markRaw = markCol >= 0 ? rowVals[markCol] : '';
    var hasMarkVal = markRaw !== '' && markRaw !== null && markRaw !== undefined;
    return Boolean(endT || startT || hasAttemptedQ || hasMarkVal);
  }
  return true;
}

function isRowUnattemptedRosterServer(sheet, rowNum) {
  if (!sheet || rowNum < 2) return false;
  var lastCol = sheet.getLastColumn();
  if (lastCol < 1) return false;
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var rowVals = sheet.getRange(rowNum, 1, 1, lastCol).getValues()[0];
  return !isRowAttendedValues(rowVals, headers);
}

function recomputeAndSyncLogbookMetrics(resultSheet, tabName) {
  if (!resultSheet || !tabName) return;
  var lastRow = resultSheet.getLastRow();
  var lastCol = resultSheet.getLastColumn();
  var attended = 0;
  var totalSheetRows = 0;
  var sum = 0;
  var maxMark = 0;
  if (lastRow >= 2 && lastCol >= 1) {
    var headers = resultSheet.getRange(1, 1, 1, lastCol).getValues()[0];
    var markCol = headers.indexOf('Total Mark');
    var allRows = resultSheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
    totalSheetRows = 0;
    for (var i = 0; i < allRows.length; i++) {
      if (isRowValidStudentIdentityServer(allRows[i], headers)) {
        totalSheetRows++;
      }
      if (!isRowAttendedValues(allRows[i], headers)) {
        continue;
      }
      var val = markCol >= 0 ? Number(allRows[i][markCol]) || 0 : 0;
      if (attended === 0 || val > maxMark) maxMark = val;
      sum += val;
      attended++;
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
      var prevEligible = eligibleCol >= 0 ? Number(logRows[r][eligibleCol]) || 0 : 0;
      var eligible = Math.max(prevEligible, totalSheetRows, attended);
      var rowNum = r + 2;
      if (eligibleCol >= 0 && eligible !== prevEligible) {
        logSheet.getRange(rowNum, eligibleCol + 1).setValue(eligible);
      }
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

function recomputeLogbookMetricsThrottled(resultSheet, tabName, forceSync) {
  if (!forceSync) {
    try {
      var cache = CacheService.getScriptCache();
      var cacheKey = 'TIQ_LBM_' + sanitizeTabName(tabName).slice(0, 60);
      if (cache.get(cacheKey)) {
        return;
      }
      cache.put(cacheKey, '1', 4);
    } catch (eCache) {}
  }
  recomputeAndSyncLogbookMetrics(resultSheet, tabName);
}

function stripLiveStepSuffixServer(val) {
  return String(val || '')
    .replace(/\s*#[0-9A-Za-z_-]+$/, '')
    .trim();
}

function canonicalStudentIdServer(val) {
  return stripLiveStepSuffixServer(val)
    .replace(/[\s_-]+/g, '')
    .toLowerCase();
}

function hasStudentIdentityValues(nameVal, mailVal, idVal) {
  return Boolean(
    String(nameVal === null || nameVal === undefined ? '' : nameVal).trim() ||
      String(mailVal === null || mailVal === undefined ? '' : mailVal).trim() ||
      String(idVal === null || idVal === undefined ? '' : idVal).trim()
  );
}

function isRowValidStudentIdentityServer(rowVals, headers) {
  if (!rowVals || !headers) return false;
  var nameCol = headers.indexOf('Student Name');
  var mailCol = headers.indexOf('Student Mail');
  var idCol = headers.indexOf('Student ID');
  return hasStudentIdentityValues(
    nameCol >= 0 ? rowVals[nameCol] : '',
    mailCol >= 0 ? rowVals[mailCol] : '',
    idCol >= 0 ? rowVals[idCol] : ''
  );
}

function isAttemptedCellServer(val) {
  var s = String(val === null || val === undefined ? '' : val).trim();
  if (!s) return false;
  return !/^(unanswered|not served|not_served|n\/a|-|skipped)$/i.test(s);
}

function findStudentRowIndices(sheet, studentId, email) {
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  var headers = sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
  var idCol = headers.indexOf('Student ID');
  var mailCol = headers.indexOf('Student Mail');
  if (idCol < 0 || mailCol < 0) return [];

  var normId = canonicalStudentIdServer(studentId);
  var normIdNoZero = normId.replace(/^0+(?=\d)/, '');
  var normMail = String(email || '').trim().toLowerCase();
  var rows = sheet.getRange(2, 1, lastRow - 1, sheet.getLastColumn()).getValues();
  var matches = [];

  for (var i = 0; i < rows.length; i++) {
    var rId = canonicalStudentIdServer(rows[i][idCol]);
    var rIdNoZero = rId.replace(/^0+(?=\d)/, '');
    var rMail = String(rows[i][mailCol] || '').trim().toLowerCase();
    var idMatch =
      Boolean(normId && rId) &&
      (rId === normId || (normIdNoZero && rIdNoZero && rIdNoZero === normIdNoZero));
    var mailMatch = Boolean(normMail && rMail) && rMail === normMail;
    if (idMatch || (mailMatch && (!normId || !rId || isRowUnattemptedStatusVal(rows[i][headers.indexOf('Live Status')])))) {
      matches.push(i + 2);
    }
  }
  return matches;
}

function findStudentRowIndex(sheet, studentId, email) {
  var matches = findStudentRowIndices(sheet, studentId, email);
  return matches.length > 0 ? matches[0] : -1;
}

function syncStudentRosterRowsToSheet(sheet, allowedStudents) {
  if (!sheet || !Array.isArray(allowedStudents) || allowedStudents.length === 0) {
    return { added: 0, updated: 0 };
  }
  var lastCol = sheet.getLastColumn();
  if (lastCol < 1) return { added: 0, updated: 0 };
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });
  var nameCol = headers.indexOf('Student Name');
  var mailCol = headers.indexOf('Student Mail');
  var idCol = headers.indexOf('Student ID');
  var clanCol = headers.indexOf('Clan Name');
  var statusCol = headers.indexOf('Live Status');

  var byId = {};
  var byMail = {};
  var lastRow = sheet.getLastRow();
  var existingRows = lastRow >= 2 ? sheet.getRange(2, 1, lastRow - 1, lastCol).getValues() : [];

  for (var r = 0; r < existingRows.length; r++) {
    var rowVals = existingRows[r];
    var rId = idCol >= 0 ? canonicalStudentIdServer(rowVals[idCol]) : '';
    var rIdNoZero = rId.replace(/^0+(?=\d)/, '');
    var rMail = mailCol >= 0 ? String(rowVals[mailCol] || '').trim().toLowerCase() : '';
    if (rId && !byId[rId]) byId[rId] = r;
    if (rIdNoZero && !byId[rIdNoZero]) byId[rIdNoZero] = r;
    if (rMail && !byMail[rMail]) byMail[rMail] = r;
  }

  var rowsToAppend = [];
  var updated = 0;
  var dirtyExisting = false;

  for (var si = 0; si < allowedStudents.length; si++) {
    var stu = allowedStudents[si] || {};
    var cleanId = stripLiveStepSuffixServer(stu.studentId || stu.registerNumber || '');
    var normId = canonicalStudentIdServer(cleanId);
    var normIdNoZero = normId.replace(/^0+(?=\d)/, '');
    var stuMail = String(stu.email || '').trim();
    var normMail = stuMail.toLowerCase();
    var stuName = String(stu.name || '').trim();
    var stuClan = String(stu.clanName || '').trim();

    if (!cleanId && !stuMail && !stuName) continue;

    var matchIdx = -1;
    if (normId && byId[normId] !== undefined) matchIdx = byId[normId];
    else if (normIdNoZero && byId[normIdNoZero] !== undefined) matchIdx = byId[normIdNoZero];
    else if (normMail && byMail[normMail] !== undefined) matchIdx = byMail[normMail];

    if (matchIdx >= 0 && matchIdx < existingRows.length) {
      var targetRow = existingRows[matchIdx];
      var rowChanged = false;
      var isUnattempted = !isRowAttendedValues(targetRow, headers);
      if (nameCol >= 0 && stuName && (!String(targetRow[nameCol] || '').trim() || isUnattempted)) {
        if (String(targetRow[nameCol] || '').trim() !== stuName) {
          targetRow[nameCol] = stuName;
          rowChanged = true;
        }
      }
      if (mailCol >= 0 && stuMail && (!String(targetRow[mailCol] || '').trim() || isUnattempted)) {
        if (String(targetRow[mailCol] || '').trim() !== stuMail) {
          targetRow[mailCol] = stuMail;
          rowChanged = true;
        }
      }
      if (idCol >= 0 && cleanId && !String(targetRow[idCol] || '').trim()) {
        targetRow[idCol] = cleanId;
        rowChanged = true;
      }
      if (clanCol >= 0 && stuClan && (!String(targetRow[clanCol] || '').trim() || isUnattempted)) {
        if (String(targetRow[clanCol] || '').trim() !== stuClan) {
          targetRow[clanCol] = stuClan;
          rowChanged = true;
        }
      }
      if (statusCol >= 0 && !String(targetRow[statusCol] || '').trim() && isUnattempted) {
        targetRow[statusCol] = 'Not Appeared';
        rowChanged = true;
      }
      if (rowChanged) {
        dirtyExisting = true;
        updated++;
      }
    } else if (matchIdx === -1) {
      var newRow = headers.map(function (h) {
        if (h === 'Student Name') return stuName;
        if (h === 'Student Mail') return stuMail;
        if (h === 'Student ID') return cleanId;
        if (h === 'Clan Name') return stuClan;
        if (h === 'Live Status') return 'Not Appeared';
        return '';
      });
      var newVirtualIdx = existingRows.length + rowsToAppend.length;
      if (normId) byId[normId] = newVirtualIdx;
      if (normIdNoZero) byId[normIdNoZero] = newVirtualIdx;
      if (normMail) byMail[normMail] = newVirtualIdx;
      rowsToAppend.push(newRow);
    }
  }

  if (dirtyExisting && existingRows.length > 0) {
    sheet.getRange(2, 1, existingRows.length, lastCol).setValues(existingRows);
  }
  if (rowsToAppend.length > 0) {
    sheet.getRange(sheet.getLastRow() + 1, 1, rowsToAppend.length, headers.length).setValues(rowsToAppend);
  }

  return { added: rowsToAppend.length, updated: updated };
}

function consolidateStudentRowsToSingleRow(sheet, studentId, email) {
  var matches = findStudentRowIndices(sheet, studentId, email);
  if (matches.length <= 1) {
    return matches.length === 1 ? matches[0] : -1;
  }
  var lastCol = sheet.getLastColumn();
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var primaryRowNum = matches[0];
  var mergedRow = sheet.getRange(primaryRowNum, 1, 1, lastCol).getValues()[0];
  var cleanId = stripLiveStepSuffixServer(studentId);

  for (var m = 1; m < matches.length; m++) {
    var dupRowNum = matches[m];
    var dupVals = sheet.getRange(dupRowNum, 1, 1, lastCol).getValues()[0];
    for (var c = 0; c < headers.length; c++) {
      var h = String(headers[c] || '').trim();
      var dv = dupVals[c];
      if (h === 'Student ID') {
        mergedRow[c] = cleanId || stripLiveStepSuffixServer(mergedRow[c]);
      } else if (h === 'Total Mark' || h === 'Time Taken' || h === 'Sync Seq' || /_Time$/i.test(h)) {
        mergedRow[c] = Math.max(Number(mergedRow[c]) || 0, Number(dv) || 0);
      } else if (/^Q\d+$/i.test(h)) {
        if (isAttemptedCellServer(dv) || !isAttemptedCellServer(mergedRow[c])) {
          if (dv !== '' && dv !== null && dv !== undefined) {
            mergedRow[c] = dv;
          }
        }
      } else if (dv !== '' && dv !== null && dv !== undefined) {
        mergedRow[c] = dv;
      }
    }
  }

  sheet.getRange(primaryRowNum, 1, 1, lastCol).setValues([mergedRow]);
  for (var d = matches.length - 1; d >= 1; d--) {
    sheet.deleteRow(matches[d]);
  }
  return primaryRowNum;
}

function readRowCellByHeader(sheet, rowNum, headerName) {
  if (!sheet || rowNum < 2) return '';
  var lastCol = sheet.getLastColumn();
  if (lastCol < 1) return '';
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var colIdx = headers.indexOf(headerName);
  if (colIdx < 0) return '';
  return sheet.getRange(rowNum, colIdx + 1).getValue();
}

function updateSheetRanks(sheet) {
  var lastRow = sheet.getLastRow();
  var lastCol = sheet.getLastColumn();
  if (lastRow < 2 || lastCol < 1) return;
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });
  var markCol = headers.indexOf('Total Mark');
  var timeCol = headers.indexOf('Time Taken');
  var rankCol = headers.indexOf('Rank');
  if (markCol < 0 || rankCol < 0) return;

  var rows = sheet.getRange(2, 1, lastRow - 1, lastCol).getValues();
  var scored = [];
  var ranks = new Array(rows.length);

  for (var rIdx = 0; rIdx < rows.length; rIdx++) {
    ranks[rIdx] = [''];
    if (isRowValidStudentIdentityServer(rows[rIdx], headers) && isRowAttendedValues(rows[rIdx], headers)) {
      scored.push({
        idx: rIdx,
        mark: Number(rows[rIdx][markCol]) || 0,
        time: timeCol >= 0 ? Number(rows[rIdx][timeCol]) || 0 : 0,
      });
    }
  }

  scored.sort(function (a, b) {
    if (b.mark !== a.mark) return b.mark - a.mark;
    return a.time - b.time;
  });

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
  var lowTab = cleanTab.toLowerCase();
  if (
    !cleanTab ||
    lowTab === 'exam_logbook' ||
    lowTab === 'deletion_log' ||
    !targetDeptSs ||
    targetDeptSs.getId() === EXAM_LOGBOOK_SPREADSHEET_ID
  ) {
    return;
  }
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
        var srcHeadAll = values[0].map(function (h) {
          return String(h || '').trim();
        });
        var nIdxAll = srcHeadAll.indexOf('Student Name');
        var mIdxAll = srcHeadAll.indexOf('Student Mail');
        var iIdxAll = srcHeadAll.indexOf('Student ID');
        var cleanValues = [values[0]];
        for (var cr = 1; cr < values.length; cr++) {
          if (
            hasStudentIdentityValues(
              nIdxAll >= 0 ? values[cr][nIdxAll] : '',
              mIdxAll >= 0 ? values[cr][mIdxAll] : '',
              iIdxAll >= 0 ? values[cr][iIdxAll] : ''
            )
          ) {
            cleanValues.push(values[cr]);
          }
        }
        dest.getRange(1, 1, cleanValues.length, lastCol).setValues(cleanValues);
        dest.setFrozenRows(1);
      } else if (values.length > 1) {
        var destHeaders = dest.getRange(1, 1, 1, dest.getLastColumn()).getValues()[0];
        var srcHeaders = values[0];
        var idIdx = srcHeaders.indexOf('Student ID');
        var mailIdx = srcHeaders.indexOf('Student Mail');
        var nameIdx = srcHeaders.indexOf('Student Name');
        for (var r = 1; r < values.length; r++) {
          var sId = idIdx >= 0 ? values[r][idIdx] : '';
          var sMail = mailIdx >= 0 ? values[r][mailIdx] : '';
          var sName = nameIdx >= 0 ? values[r][nameIdx] : '';
          if (!hasStudentIdentityValues(sName, sMail, sId)) continue;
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
      var tLow = String(tName || '').trim().toLowerCase();
      if (tLow === 'exam_logbook' || tLow === 'deletion_log') continue;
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
      var ansLow = ansRaw.toLowerCase();
      if (!ansRaw || ansLow === 'unanswered' || ansLow === 'not served' || ansLow === 'not_served' || ansLow === 'n/a' || ansLow === '-') return;

      var marks = Number(q.marks) || 1;
      var neg = Math.abs(Number(q.negativeMarks) || 0);
      var liveLabelMatch = ansRaw.match(/^(correct|wrong|incorrect)(?:\s*\(([^)]+)\))?$/i);
      if (liveLabelMatch) {
        if (liveLabelMatch[1].toLowerCase() === 'correct') {
          total += marks;
        } else if (neg > 0) {
          total -= neg;
        }
        return;
      }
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
      clanName: '',
      totalMark: 0,
      timeTaken: 0,
      startTime: '',
      endTime: '',
      deviceName: '',
      browserName: '',
      proctoringStatus: '',
      liveStatus: '',
      syncSeq: 0,
      lastSyncedAt: '',
      rank: '',
      answers: {},
      questionTypes: {},
      questionTimes: {},
    };

    for (var c = 0; c < headers.length; c++) {
      var h = headers[c];
      var hl = h.toLowerCase();
      var v = raw[c];
      if (hl === 'student name' || hl === 'name') entry.studentName = String(v || '');
      else if (hl === 'student mail' || hl === 'student email' || hl === 'email' || hl === 'mail') entry.studentMail = String(v || '');
      else if (hl === 'student id' || hl === 'register number' || hl === 'reg no' || hl === 'regno') entry.studentId = String(v || '');
      else if (hl === 'clan name' || hl === 'clan' || hl === 'team' || hl === 'house') entry.clanName = String(v || '');
      else if (hl === 'total mark' || hl === 'total marks' || hl === 'marks' || hl === 'score') entry.totalMark = Number(v) || 0;
      else if (hl === 'time taken' || hl === 'duration') entry.timeTaken = Number(v) || 0;
      else if (hl === 'start time') entry.startTime = v instanceof Date ? v.toISOString() : String(v || '');
      else if (hl === 'end time' || hl === 'submission time' || hl === 'submitted at') entry.endTime = v instanceof Date ? v.toISOString() : String(v || '');
      else if (hl === 'device name') entry.deviceName = String(v || '');
      else if (hl === 'browser name') entry.browserName = String(v || '');
      else if (hl === 'proctoring status') entry.proctoringStatus = String(v || '');
      else if (hl === 'live status') entry.liveStatus = String(v || '');
      else if (hl === 'sync seq') entry.syncSeq = Number(v) || 0;
      else if (hl === 'last synced') entry.lastSyncedAt = v instanceof Date ? v.toISOString() : String(v || '');
      else if (hl === 'rank') entry.rank = String(v || '');
      else if (/_type$/i.test(h)) {
        var qtKey = h.replace(/_type$/i, '').toUpperCase();
        entry.questionTypes[qtKey] = String(v || '');
      } else if (/_time$/i.test(h)) {
        var qKey = h.replace(/_time$/i, '').toUpperCase();
        entry.questionTimes[qKey] = Number(v) || 0;
      } else if (/^q\d+$/i.test(h)) {
        entry.answers[h.toUpperCase()] = String(v || '');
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

  try {
    if (action === 'getLogbook') {
      migrateAllStrayTabsFromLogbook();
      var logSheet = getLogbookSheet();
      var lastRow = logSheet.getLastRow();
      var entries = [];
      if (lastRow >= 2) {
        var totalLogCols = Math.max(LOGBOOK_HEADERS.length, logSheet.getLastColumn());
        var rows = logSheet.getRange(2, 1, lastRow - 1, totalLogCols).getValues();
        entries = rows
          .map(function (r) {
            var latVal = r[20];
            var lonVal = r[21];
            var radVal = r[22];
            var hasLat = latVal !== '' && latVal !== null && latVal !== undefined && isFinite(Number(latVal));
            var hasLon = lonVal !== '' && lonVal !== null && lonVal !== undefined && isFinite(Number(lonVal));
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
              distributionType: String(r[17] || 'HTML'),
              timeLockEnabled: String(r[18] || '').trim().toLowerCase() !== 'disabled',
              geoLockEnabled: String(r[19] || '').trim().toLowerCase() === 'enabled',
              geoLatitude: hasLat ? Number(latVal) : undefined,
              geoLongitude: hasLon ? Number(lonVal) : undefined,
              geoRadiusMeters: isFinite(Number(radVal)) && Number(radVal) > 0 ? Number(radVal) : 200,
              passcodeLockEnabled: String(r[23] || '').trim().toLowerCase() === 'enabled',
              examPasscode: String(r[24] || '').trim() || undefined,
              paperRole: String(r[25] || '').trim().toLowerCase() === 'slot' ? 'slot' : 'paper',
              parentPaperTestCode: String(r[26] || '').trim() || undefined,
              slotName: String(r[27] || '').trim() || undefined,
              sessionMode: String(r[28] || '').trim().toLowerCase().indexOf('live') >= 0 ? 'live_quiz' : 'exam',
            };
          })
          .filter(function (entry) {
            return Boolean(entry.testCode || entry.examName || entry.resultTabName);
          });
      }
      return jsonResponse({ ok: true, version: SCRIPT_VERSION, entries: entries }, cb);
    }

    if (action === 'getDeletionLogs') {
      var delLogSheet = getDeletionLogSheet();
      var delLastRow = delLogSheet.getLastRow();
      var deletionLogs = [];
      if (delLastRow >= 2) {
        var totalDelCols = Math.max(DELETION_LOG_HEADERS.length, delLogSheet.getLastColumn());
        var delRows = delLogSheet.getRange(2, 1, delLastRow - 1, totalDelCols).getValues();
        for (var dl = delRows.length - 1; dl >= 0; dl--) {
          var dr = delRows[dl];
          if (!dr[0] && !dr[2] && !dr[3]) continue;
          deletionLogs.push({
            deletedAt: formatTimestampCell(dr[0]),
            entityType: String(dr[1] || 'Paper'),
            testCode: String(dr[2] || ''),
            examTitle: String(dr[3] || ''),
            slotName: String(dr[4] || ''),
            parentTestCode: String(dr[5] || ''),
            deletedByName: String(dr[6] || ''),
            deletedById: String(dr[7] || ''),
            deletedByEmail: String(dr[8] || ''),
            deletedByRole: String(dr[9] || ''),
            department: String(dr[10] || ''),
            resultTabName: String(dr[11] || ''),
            eligibleStudents: Number(dr[12]) || 0,
            attended: Number(dr[13]) || 0,
            driveCleaned: String(dr[14] || ''),
            note: String(dr[15] || ''),
          });
        }
      }
      return jsonResponse({ ok: true, version: SCRIPT_VERSION, logs: deletionLogs }, cb);
    }

    if (action === 'verifyExamLocation') {
      var sLat = Number(p.lat);
      var sLon = Number(p.lon);
      var sAcc = isFinite(Number(p.acc)) && Number(p.acc) >= 0 ? Number(p.acc) : 50;
      var nonce = String(p.nonce || 'default').trim();
      if (!isFinite(sLat) || !isFinite(sLon) || sLat < -90 || sLat > 90 || sLon < -180 || sLon > 180) {
        return jsonResponse({ ok: false, gateVerified: true, allowed: false, error: 'Invalid device coordinates.' }, cb);
      }

      var logMeta = findLogbookMetaByTestOrTab(p.testCode, targetTabParam);
      var targetLat = logMeta ? logMeta.geoLatitude : null;
      var targetLon = logMeta ? logMeta.geoLongitude : null;
      var radiusM = logMeta ? logMeta.geoRadiusMeters : 200;
      var scopeId = String((logMeta && (logMeta.testCode || logMeta.resultTabName)) || p.testCode || targetTabParam || '')
        .trim()
        .toUpperCase();

      if ((targetLat === null || targetLon === null) && logMeta && logMeta.configFileId) {
        try {
          var cfgGeo = JSON.parse(DriveApp.getFileById(logMeta.configFileId).getBlob().getDataAsString());
          if (cfgGeo && isFinite(Number(cfgGeo.geoLatitude)) && isFinite(Number(cfgGeo.geoLongitude))) {
            targetLat = Number(cfgGeo.geoLatitude);
            targetLon = Number(cfgGeo.geoLongitude);
            radiusM = isFinite(Number(cfgGeo.geoRadiusMeters)) && Number(cfgGeo.geoRadiusMeters) > 0
              ? Number(cfgGeo.geoRadiusMeters)
              : 200;
          }
        } catch (eCfgGeo) {}
      }

      if (targetLat === null || targetLon === null || !isFinite(targetLat) || !isFinite(targetLon)) {
        return jsonResponse(
          { ok: false, gateVerified: true, allowed: false, error: 'Location boundaries were not found in Exam_Logbook for this exam.' },
          cb
        );
      }

      var clampedRad = Math.min(300, Math.max(100, Math.round(radiusM || 200)));
      var gpsPad = Math.min(Math.max(sAcc, 0), 150);
      var distM = haversineMetersServer(sLat, sLon, targetLat, targetLon);
      var withinZone = distM <= clampedRad + gpsPad;

      if (!withinZone) {
        return jsonResponse(
          {
            ok: true,
            gateVerified: true,
            allowed: false,
            distanceMeters: Math.round(distM),
            radiusMeters: clampedRad,
          },
          cb
        );
      }

      var geoSeed = 'TIQ-GEO-KEY-V1|' + scopeId + '|' + Number(targetLat).toFixed(6) + '|' + Number(targetLon).toFixed(6);
      var keyBytes = sha256BytesServer(geoSeed);
      var maskBytes = sha256BytesServer('TIQ-NONCE|' + nonce);
      var masked = [];
      for (var bi = 0; bi < 32; bi++) {
        masked.push(keyBytes[bi] ^ maskBytes[bi]);
      }
      var maskedB64 = Utilities.base64Encode(masked);

      return jsonResponse(
        {
          ok: true,
          gateVerified: true,
          allowed: true,
          distanceMeters: Math.round(distM),
          radiusMeters: clampedRad,
          maskedKey: maskedB64,
        },
        cb
      );
    }

    if (action === 'getExamConfig') {
      var cfgId = String(p.configFileId || '').trim();
      var docId = String(p.googleDocId || '').trim();
      var tCode = String(p.testCode || '').trim().toLowerCase();

      if (!cfgId && !docId && tCode) {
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

    var ss = resolveDepartmentSpreadsheet({
      spreadsheetId: p.spreadsheetId,
      spreadsheetName: p.spreadsheetName,
      subSheetName: targetTabParam,
      testCode: p.testCode,
    });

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
      recomputeLogbookMetricsThrottled(resultSheet, tabTarget, false);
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

    if (action === 'createSheet' || action === 'renameSheet') {
      var lock = LockService.getScriptLock();
      lock.waitLock(15000);
      try {
        var qOrder = p.questionOrder ? String(p.questionOrder).split(',').filter(Boolean) : [];
        var prevSheetParam = String(p.previousSubSheetName || p.oldSubSheetName || '').trim();
        var dbModeParam = String(
          p.subSheetDatabaseMode ||
            (action === 'renameSheet' || p.renameExisting === 'true' ? 'continue_old_rename' : '')
        ).trim();
        if (!prevSheetParam && dbModeParam === 'continue_old_rename' && p.testCode) {
          var metaGet = findLogbookMetaByTestOrTab(p.testCode, '');
          if (metaGet && metaGet.resultTabName) {
            prevSheetParam = metaGet.resultTabName;
          }
        }
        var res = ensureExamTab(ss, targetTabParam, qOrder, {
          previousSubSheetName: prevSheetParam,
          subSheetDatabaseMode: dbModeParam,
        });
        migrateStrayTabFromLogbook(ss, res.tabName);
        if (res.renamed && prevSheetParam) {
          try {
            var logSheetRen = getLogbookSheet();
            var logLastRen = logSheetRen.getLastRow();
            if (logLastRen >= 2) {
              var logHeadersRen = logSheetRen
                .getRange(1, 1, 1, logSheetRen.getLastColumn())
                .getValues()[0];
              var tabColRen = logHeadersRen.indexOf('Result Tab Name');
              var codeColRen = logHeadersRen.indexOf('Test Code');
              var targetPrevLow = sanitizeTabName(prevSheetParam).toLowerCase();
              var targetCodeLow = String(p.testCode || '').trim().toLowerCase();
              var logRowsRen = logSheetRen
                .getRange(2, 1, logLastRen - 1, logSheetRen.getLastColumn())
                .getValues();
              for (var rRen = 0; rRen < logRowsRen.length; rRen++) {
                var rowTabLow =
                  tabColRen >= 0 ? sanitizeTabName(logRowsRen[rRen][tabColRen]).toLowerCase() : '';
                var rowCodeLow =
                  codeColRen >= 0 ? String(logRowsRen[rRen][codeColRen] || '').trim().toLowerCase() : '';
                if (
                  (targetPrevLow && rowTabLow === targetPrevLow) ||
                  (targetCodeLow && rowCodeLow === targetCodeLow)
                ) {
                  if (tabColRen >= 0) {
                    logSheetRen.getRange(rRen + 2, tabColRen + 1).setValue(res.tabName);
                  }
                  break;
                }
              }
            }
          } catch (eLogRen) {}
        }
        return jsonResponse(
          {
            ok: true,
            version: SCRIPT_VERSION,
            created: res.created,
            renamed: Boolean(res.renamed),
            tabRenamed: Boolean(res.renamed),
            previousTabName: res.previousTabName || '',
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
      var liveStatusVal = rowNum > 0 ? String(readRowCellByHeader(sheetCheck, rowNum, 'Live Status') || '').trim().toLowerCase() : '';
      var isInProgressRow = rowNum > 0 && (liveStatusVal === 'in progress' || liveStatusVal === 'in_progress');
      var isNotAppearedRow = rowNum > 0 && isRowUnattemptedRosterServer(sheetCheck, rowNum);
      var isFinalizedAttended = rowNum > 0 && !isInProgressRow && !isNotAppearedRow;
      return jsonResponse(
        {
          ok: true,
          exists: isFinalizedAttended,
          alreadyAttended: isFinalizedAttended,
          inProgress: isInProgressRow,
          notAppeared: isNotAppearedRow,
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
  var lockAcquired = false;
  try {
    lock.waitLock(25000);
    lockAcquired = true;
  } catch (eLock) {
    return jsonResponse(
      {
        ok: false,
        version: SCRIPT_VERSION,
        busy: true,
        synced: false,
        saved: false,
        error: 'Server busy, please retry.',
      },
      ''
    );
  }
  try {
    var raw =
      (e && e.parameter && e.parameter.payload) || (e && e.postData && e.postData.contents) || '{}';
    var payload = JSON.parse(raw);

    if (payload.action === 'syncRoster') {
      var ssRos = resolveDepartmentSpreadsheet({
        spreadsheetId: payload.spreadsheetId,
        spreadsheetName: payload.department || payload.spreadsheetName,
        subSheetName: payload.subSheetName || payload.resultTabName,
        testCode: payload.testCode,
      });
      var qOrderRos = Array.isArray(payload.questionOrder) ? payload.questionOrder : [];
      var tabRos = ensureExamTab(ssRos, payload.subSheetName || payload.resultTabName, qOrderRos, {
        previousSubSheetName: String(payload.previousSubSheetName || '').trim(),
        subSheetDatabaseMode: String(payload.subSheetDatabaseMode || '').trim(),
      });
      migrateStrayTabFromLogbook(ssRos, tabRos.tabName);
      var rosterRes = syncStudentRosterRowsToSheet(tabRos.sheet, payload.allowedStudents || []);
      updateSheetRanks(tabRos.sheet);
      recomputeAndSyncLogbookMetrics(tabRos.sheet, tabRos.tabName);
      return jsonResponse(
        {
          ok: true,
          version: SCRIPT_VERSION,
          spreadsheetId: ssRos.getId(),
          spreadsheetName: ssRos.getName(),
          tabName: tabRos.tabName,
          added: rosterRes.added,
          updated: rosterRes.updated,
        },
        ''
      );
    }

    if (payload.action === 'createExamRecord') {
      var ssExam = resolveDepartmentSpreadsheet({
        spreadsheetId: payload.spreadsheetId,
        spreadsheetName: payload.department || payload.spreadsheetName,
        subSheetName: payload.subSheetName || payload.resultTabName,
        testCode: payload.testCode,
      });
      var qOrderCreate = Array.isArray(payload.questionOrder) ? payload.questionOrder : [];
      var prevSubSheetCreate = String(payload.previousSubSheetName || '').trim();
      var dbModeCreate = String(payload.subSheetDatabaseMode || '').trim();
      if (!prevSubSheetCreate && dbModeCreate === 'continue_old_rename' && payload.testCode) {
        var existingLogMeta = findLogbookMetaByTestOrTab(payload.testCode, '');
        if (existingLogMeta && existingLogMeta.resultTabName) {
          prevSubSheetCreate = existingLogMeta.resultTabName;
        }
      }

      var roleCreate = String(payload.paperRole || 'paper').trim().toLowerCase();
      var modeCreate = String(payload.sessionMode || 'exam').trim().toLowerCase();
      var rosterCreate = Array.isArray(payload.allowedStudents) ? payload.allowedStudents : [];
      var rawRequestedTab = String(payload.subSheetName || payload.resultTabName || '').trim();
      var shouldEnsureSubSheet =
        payload.createSubSheet !== false &&
        (roleCreate === 'slot' ||
          modeCreate === 'live_quiz' ||
          rosterCreate.length > 0 ||
          payload.createSubSheet === true);

      var tabEnsure = {
        sheet: null,
        created: false,
        tabName: rawRequestedTab ? sanitizeTabName(rawRequestedTab) : '',
        renamed: false,
        previousTabName: '',
      };
      var rosterSyncInfo = { added: 0, updated: 0 };

      if (shouldEnsureSubSheet && rawRequestedTab) {
        tabEnsure = ensureExamTab(
          ssExam,
          rawRequestedTab,
          qOrderCreate,
          {
            previousSubSheetName: prevSubSheetCreate,
            subSheetDatabaseMode: dbModeCreate,
          }
        );
        migrateStrayTabFromLogbook(ssExam, tabEnsure.tabName);
        if (rosterCreate.length > 0 && tabEnsure.sheet) {
          rosterSyncInfo = syncStudentRosterRowsToSheet(tabEnsure.sheet, rosterCreate);
          updateSheetRanks(tabEnsure.sheet);
        }
      }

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
        eligibleStudents: payload.eligibleStudents || rosterCreate.length || 0,
        attended: 0,
        notAppeared: payload.eligibleStudents || rosterCreate.length || 0,
        averageMark: 0,
        highestMark: 0,
        googleDocName: artifacts.googleDocName,
        googleDocId: artifacts.googleDocId,
        configFileId: artifacts.configFileId,
        resultTabName: tabEnsure.tabName,
        previousSubSheetName: prevSubSheetCreate,
        subSheetDatabaseMode: dbModeCreate,
        distributionType: payload.distributionType || 'HTML',
        timeLockEnabled: payload.timeLockEnabled !== false,
        geoLockEnabled: Boolean(payload.geoLockEnabled),
        geoLatitude: payload.geoLatitude,
        geoLongitude: payload.geoLongitude,
        geoRadiusMeters: payload.geoRadiusMeters,
        passcodeLockEnabled: Boolean(payload.passcodeLockEnabled),
        examPasscode: payload.examPasscode,
        paperRole: payload.paperRole || 'paper',
        parentPaperTestCode: payload.parentPaperTestCode || '',
        slotName: payload.slotName || '',
        sessionMode: payload.sessionMode || 'exam',
      });
      if (tabEnsure.sheet && tabEnsure.tabName) {
        recomputeAndSyncLogbookMetrics(tabEnsure.sheet, tabEnsure.tabName);
      }

      return jsonResponse(
        {
          ok: true,
          version: SCRIPT_VERSION,
          spreadsheetId: ssExam.getId(),
          spreadsheetName: ssExam.getName(),
          tabName: tabEnsure.tabName,
          subSheetSynced: Boolean(tabEnsure.sheet),
          rosterAdded: rosterSyncInfo.added,
          rosterUpdated: rosterSyncInfo.updated,
          tabRenamed: Boolean(tabEnsure.renamed),
          previousTabName: tabEnsure.previousTabName || '',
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
      var rawTabInputDel = String(payload.subSheetName || payload.resultTabName || '').trim();
      var targetTabDel = sanitizeTabName(rawTabInputDel).toLowerCase();
      var logDeleted = false;
      var subSheetDeleted = false;
      var deletedSnapshot = {
        testCode: String(payload.testCode || '').trim(),
        examName: String(payload.examName || payload.title || '').trim(),
        eligibleStudents: Number(payload.eligibleStudents) || 0,
        attended: Number(payload.attended) || 0,
        googleDocId: String(payload.googleDocId || '').trim(),
        configFileId: String(payload.configFileId || '').trim(),
        driveFolderId: String(payload.driveFolderId || '').trim(),
        resultTabName: sanitizeTabName(rawTabInputDel),
        paperRole: String(payload.paperRole || '').trim().toLowerCase(),
        parentPaperTestCode: String(payload.parentPaperTestCode || '').trim(),
        slotName: String(payload.slotName || '').trim(),
      };

      try {
        var logSheetDel = getLogbookSheet();
        var lastLogRow = logSheetDel.getLastRow();
        if (lastLogRow >= 2) {
          var totalColsDel = Math.max(LOGBOOK_HEADERS.length, logSheetDel.getLastColumn());
          var logHeadersDel = logSheetDel.getRange(1, 1, 1, totalColsDel).getValues()[0];
          var cCol = logHeadersDel.indexOf('Test Code');
          var tCol = logHeadersDel.indexOf('Result Tab Name');
          var logRowsDel = logSheetDel.getRange(2, 1, lastLogRow - 1, totalColsDel).getValues();
          for (var lr = logRowsDel.length - 1; lr >= 0; lr--) {
            var rCodeDel = cCol >= 0 ? String(logRowsDel[lr][cCol] || '').trim().toLowerCase() : '';
            var rTabDel = tCol >= 0 ? sanitizeTabName(logRowsDel[lr][tCol] || '').toLowerCase() : '';
            if ((targetCodeDel && rCodeDel === targetCodeDel) || (targetTabDel && rTabDel === targetTabDel)) {
              if (!deletedSnapshot.testCode) deletedSnapshot.testCode = String(logRowsDel[lr][0] || '').trim();
              if (!deletedSnapshot.examName) deletedSnapshot.examName = String(logRowsDel[lr][1] || '').trim();
              if (!deletedSnapshot.eligibleStudents) deletedSnapshot.eligibleStudents = Number(logRowsDel[lr][8]) || 0;
              if (!deletedSnapshot.attended) deletedSnapshot.attended = Number(logRowsDel[lr][9]) || 0;
              if (!deletedSnapshot.googleDocId) deletedSnapshot.googleDocId = String(logRowsDel[lr][14] || '').trim();
              if (!deletedSnapshot.configFileId) deletedSnapshot.configFileId = String(logRowsDel[lr][15] || '').trim();
              if (!deletedSnapshot.resultTabName) deletedSnapshot.resultTabName = sanitizeTabName(logRowsDel[lr][16] || '');
              if (!deletedSnapshot.paperRole) deletedSnapshot.paperRole = String(logRowsDel[lr][25] || '').trim().toLowerCase();
              if (!deletedSnapshot.parentPaperTestCode) deletedSnapshot.parentPaperTestCode = String(logRowsDel[lr][26] || '').trim();
              if (!deletedSnapshot.slotName) deletedSnapshot.slotName = String(logRowsDel[lr][27] || '').trim();
              logSheetDel.deleteRow(lr + 2);
              logDeleted = true;
            }
          }
        }
      } catch (eDelLog) {}

      var resolvedSpreadsheetIdForCleanup = String(payload.spreadsheetId || '').trim();
      var shouldDeleteSubSheet = payload.deleteSubSheet !== false;
      if (shouldDeleteSubSheet && !resolvedSpreadsheetIdForCleanup && deletedSnapshot.configFileId) {
        try {
          var cfgForDel = JSON.parse(
            DriveApp.getFileById(deletedSnapshot.configFileId).getBlob().getDataAsString()
          );
          if (cfgForDel && cfgForDel.spreadsheetId) {
            resolvedSpreadsheetIdForCleanup = String(cfgForDel.spreadsheetId).trim();
          }
        } catch (eCfgReadDel) {}
      }

      if (shouldDeleteSubSheet) {
        try {
          var ssDel = resolveDepartmentSpreadsheet({
            spreadsheetId: resolvedSpreadsheetIdForCleanup,
            spreadsheetName: payload.department || payload.spreadsheetName,
            subSheetName: deletedSnapshot.resultTabName || rawTabInputDel,
            testCode: deletedSnapshot.testCode || payload.testCode,
          });
          var rawTabDel = sanitizeTabName(deletedSnapshot.resultTabName || rawTabInputDel);
          if (
            ssDel &&
            rawTabDel &&
            rawTabDel.toLowerCase() !== 'exam_logbook' &&
            rawTabDel.toLowerCase() !== 'deletion_log'
          ) {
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
      }

      var driveCleanupSummary = 'Skipped';
      var trashedItems = [];
      if (payload.deleteDriveArtifacts !== false) {
        var candidateFolderId = deletedSnapshot.driveFolderId;
        var idsToTrash = [deletedSnapshot.configFileId, deletedSnapshot.googleDocId];
        for (var di = 0; di < idsToTrash.length; di++) {
          var fid = idsToTrash[di];
          if (!fid) continue;
          try {
            var driveFile = DriveApp.getFileById(fid);
            if (!candidateFolderId) {
              try {
                var parents = driveFile.getParents();
                while (parents.hasNext()) {
                  var pf = parents.next();
                  if (pf.getId() !== MCQ_STORE_FOLDER_ID) {
                    candidateFolderId = pf.getId();
                    break;
                  }
                }
              } catch (ePar) {}
            }
            if (!driveFile.isTrashed()) {
              driveFile.setTrashed(true);
              trashedItems.push(di === 0 ? 'ConfigJSON' : 'QuestionDoc');
            }
          } catch (eTrashFile) {}
        }

        if (candidateFolderId && candidateFolderId !== MCQ_STORE_FOLDER_ID) {
          try {
            var examFolder = DriveApp.getFolderById(candidateFolderId);
            if (!examFolder.isTrashed()) {
              var hasActiveFiles = examFolder.getFiles().hasNext();
              var hasActiveSubfolders = examFolder.getFolders().hasNext();
              if (!hasActiveFiles && !hasActiveSubfolders) {
                examFolder.setTrashed(true);
                trashedItems.push('Folder');
              }
            }
          } catch (eTrashFolder) {}
        }
        driveCleanupSummary =
          trashedItems.length > 0 ? 'Trashed: ' + trashedItems.join(', ') : 'No linked Drive artifacts';
      }

      var deletionLogged = false;
      try {
        var delBy = payload.deletedBy || {};
        var resolvedEntityType = String(payload.entityType || '').trim();
        if (!resolvedEntityType) {
          resolvedEntityType = deletedSnapshot.paperRole === 'slot' ? 'Slot' : 'Paper';
        }
        var delAuditSheet = getDeletionLogSheet();
        delAuditSheet.appendRow([
          new Date().toISOString(),
          resolvedEntityType,
          deletedSnapshot.testCode,
          deletedSnapshot.examName,
          deletedSnapshot.slotName,
          deletedSnapshot.parentPaperTestCode,
          String(delBy.name || payload.deletedByName || 'Unknown User').trim(),
          String(delBy.facultyId || payload.deletedById || '').trim(),
          String(delBy.email || payload.deletedByEmail || '').trim(),
          String(delBy.role || payload.deletedByRole || '').trim(),
          String(payload.department || payload.spreadsheetName || DEFAULT_DEPARTMENT_NAME).trim(),
          deletedSnapshot.resultTabName,
          deletedSnapshot.eligibleStudents,
          deletedSnapshot.attended,
          driveCleanupSummary,
          String(
            payload.note ||
              (logDeleted || subSheetDeleted
                ? 'Deleted from Exam_Logbook and Department Data Base'
                : 'Deleted from local workspace; remote Data Base row not present')
          ).trim(),
        ]);
        deletionLogged = true;
      } catch (eAuditLog) {}

      return jsonResponse(
        {
          ok: true,
          version: SCRIPT_VERSION,
          logDeleted: logDeleted,
          subSheetDeleted: subSheetDeleted,
          driveCleaned: driveCleanupSummary,
          deletionLogged: deletionLogged,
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

    var cleanTabName = sanitizeTabName(tab);
    var student = payload.student || {};
    var cleanStudentId = stripLiveStepSuffixServer(student.rawId || student.id);
    var subId = String(payload.submissionId || '').trim();
    var props = PropertiesService.getScriptProperties();
    var isLiveSyncAction = payload.action === 'liveQuizSync';
    var isLiveQuizPayload =
      isLiveSyncAction ||
      String(payload.sessionMode || '').trim().toLowerCase() === 'live_quiz' ||
      Boolean(payload.allowUpsertOnResubmit);
    var isFinalSubmit = Boolean(payload.isFinalSubmit) || (!isLiveSyncAction && !isLiveQuizPayload);

    var incomingStudentName = String(student.name || '').trim();
    var incomingStudentMail = String(student.email || '').trim();
    var incomingStudentId = String(cleanStudentId || student.id || '').trim();
    if (!hasStudentIdentityValues(incomingStudentName, incomingStudentMail, incomingStudentId)) {
      return jsonResponse(
        {
          ok: false,
          version: SCRIPT_VERSION,
          saved: false,
          synced: false,
          invalidStudent: true,
          spreadsheetId: ss.getId(),
          tabName: cleanTabName,
          submissionId: subId,
          error: 'Submission rejected: student name, email and ID are all missing.',
        },
        ''
      );
    }

    var qOrder = Array.isArray(payload.questionOrder) ? payload.questionOrder : [];
    if (qOrder.length === 0 && payload.answers) {
      qOrder = Object.keys(payload.answers).filter(function (k) {
        return /^Q\d+/i.test(k);
      });
    }

    var sheet = null;
    var ensuredTabName = cleanTabName;
    var existingRowNum = -1;
    var fastPathRowVals = null;
    var fastPathHeaders = null;
    var requestedTargetRow = Number(payload.targetRowNumber || payload.markedRowNumber || 0);

    if (isLiveSyncAction && !isFinalSubmit && requestedTargetRow >= 2 && cleanTabName) {
      try {
        var directSheet = ss.getSheetByName(cleanTabName);
        if (directSheet && directSheet.getLastRow() >= requestedTargetRow && directSheet.getLastColumn() >= 5) {
          var directLastCol = directSheet.getLastColumn();
          var directHeaders = directSheet.getRange(1, 1, 1, directLastCol).getValues()[0].map(function (h) {
            return String(h || '').trim();
          });
          var directRowVals = directSheet.getRange(requestedTargetRow, 1, 1, directLastCol).getValues()[0];
          var dIdCol = directHeaders.indexOf('Student ID');
          var dMailCol = directHeaders.indexOf('Student Mail');
          var dRowId = dIdCol >= 0 ? canonicalStudentIdServer(directRowVals[dIdCol]) : '';
          var dRowMail = dMailCol >= 0 ? String(directRowVals[dMailCol] || '').trim().toLowerCase() : '';
          var dInId = canonicalStudentIdServer(cleanStudentId);
          var dInMail = String(student.email || '').trim().toLowerCase();
          var dIdOk = Boolean(dInId && dRowId && dInId === dRowId);
          var dMailOk = Boolean(dInMail && dRowMail && dInMail === dRowMail);
          var hasAllQCols = true;
          for (var qi = 0; qi < qOrder.length; qi++) {
            if (directHeaders.indexOf(String(qOrder[qi]).trim()) < 0) {
              hasAllQCols = false;
              break;
            }
          }
          if ((dIdOk || dMailOk) && hasAllQCols && directHeaders.indexOf('Sync Seq') >= 0 && directHeaders.indexOf('Last Synced') >= 0) {
            sheet = directSheet;
            ensuredTabName = directSheet.getName();
            existingRowNum = requestedTargetRow;
            fastPathRowVals = directRowVals;
            fastPathHeaders = directHeaders;
          }
        }
      } catch (eFast) {}
    }

    if (!sheet) {
      var ensured = ensureExamTab(ss, tab, qOrder);
      migrateStrayTabFromLogbook(ss, ensured.tabName);
      sheet = ensured.sheet;
      ensuredTabName = ensured.tabName;
      existingRowNum = isLiveQuizPayload
        ? consolidateStudentRowsToSingleRow(sheet, cleanStudentId, student.email)
        : findStudentRowIndex(sheet, cleanStudentId, student.email);
    }

    if (existingRowNum > 0) {
      var headersCheck = fastPathHeaders || sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
      var valsCheck = fastPathRowVals || sheet.getRange(existingRowNum, 1, 1, headersCheck.length).getValues()[0];
      var lsIdxCheck = headersCheck.indexOf('Live Status');
      var seqIdxCheck = headersCheck.indexOf('Sync Seq');
      var existingLiveStatus = lsIdxCheck >= 0 ? String(valsCheck[lsIdxCheck] || '').trim().toLowerCase() : '';
      var existingIsInProgress = existingLiveStatus === 'in progress' || existingLiveStatus === 'in_progress';
      var existingIsNotAppeared = !isRowAttendedValues(valsCheck, headersCheck);

      if (isLiveQuizPayload) {
        var incomingSeq = Number(payload.syncSeq) || 0;
        var existingSeq = seqIdxCheck >= 0 ? Number(valsCheck[seqIdxCheck]) || 0 : 0;
        if (!isFinalSubmit && incomingSeq > 0 && existingSeq > 0 && incomingSeq < existingSeq) {
          return jsonResponse(
            {
              ok: true,
              version: SCRIPT_VERSION,
              synced: false,
              skippedStale: true,
              rowNumber: existingRowNum,
              tabName: ensuredTabName,
            },
            ''
          );
        }
        if (
          !isFinalSubmit &&
          (existingLiveStatus === 'submitted' || existingLiveStatus === 'attended')
        ) {
          return jsonResponse(
            {
              ok: true,
              version: SCRIPT_VERSION,
              saved: true,
              synced: false,
              skippedFinalized: true,
              rowNumber: existingRowNum,
              tabName: ensuredTabName,
              submissionId: subId,
            },
            ''
          );
        }
      } else if (!existingIsInProgress && !existingIsNotAppeared) {
        if (subId) props.setProperty('SUB_' + subId, 'DUP');
        return jsonResponse(
          {
            ok: true,
            saved: false,
            duplicateStudent: true,
            spreadsheetId: ss.getId(),
            tabName: ensuredTabName,
            error: 'Duplicate submission blocked.',
          },
          ''
        );
      }
    }

    var answers = payload.answers || {};
    var qTimes = payload.questionTimes || {};
    var qTypes = payload.questionTypes || {};
    var qResults = payload.questionResults || {};
    var servedList = Array.isArray(payload.servedQuestionIds) ? payload.servedQuestionIds : [];
    var servedSet = null;
    if (servedList.length > 0) {
      servedSet = {};
      for (var si = 0; si < servedList.length; si++) {
        servedSet[String(servedList[si] || '').trim().toUpperCase()] = true;
      }
    }
    var computedTotalMark = Number(payload.totalMark) || 0;
    if (payload.needsServerGrading) {
      var serverGraded = gradeSubmissionAgainstDriveConfig(answers, payload.testCode, ensuredTabName);
      if (serverGraded !== null) {
        computedTotalMark = serverGraded;
      }
    }

    var headers = fastPathHeaders || sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0];
    var nowIsoStamp = new Date().toISOString();
    var existingRowVals =
      fastPathRowVals || (existingRowNum > 0 ? sheet.getRange(existingRowNum, 1, 1, headers.length).getValues()[0] : null);
    var markColIdx = headers.indexOf('Total Mark');
    var prevMarkVal = existingRowVals && markColIdx >= 0 ? Number(existingRowVals[markColIdx]) || 0 : -1;
    var timeTakenColIdx = headers.indexOf('Time Taken');
    var prevTimeTakenVal =
      existingRowVals && timeTakenColIdx >= 0 ? Number(existingRowVals[timeTakenColIdx]) || 0 : -1;

    var row = headers.map(function (h, hIdx) {
      if (h === 'Student Name') return student.name || (existingRowVals ? existingRowVals[hIdx] || '' : '');
      if (h === 'Student Mail') return student.email || (existingRowVals ? existingRowVals[hIdx] || '' : '');
      if (h === 'Student ID') return cleanStudentId || student.id || (existingRowVals ? existingRowVals[hIdx] || '' : '');
      if (h === 'Clan Name') {
        var incomingClan = String(student.clanName || payload.clanName || '').trim();
        return incomingClan || (existingRowVals ? existingRowVals[hIdx] || '' : '');
      }
      if (h === 'Total Mark') {
        return !isFinalSubmit && prevMarkVal >= 0 ? Math.max(computedTotalMark, prevMarkVal) : computedTotalMark;
      }
      if (h === 'Time Taken') {
        var incomingTimeTaken = Number(payload.timeTaken) || 0;
        return !isFinalSubmit && prevTimeTakenVal >= 0
          ? Math.max(incomingTimeTaken, prevTimeTakenVal)
          : incomingTimeTaken;
      }
      if (h === 'Start Time') return payload.startTime || payload.startedAt || (existingRowVals ? existingRowVals[hIdx] || '' : '');
      if (h === 'End Time') {
        return isFinalSubmit
          ? payload.endTime || payload.submittedAt || nowIsoStamp
          : existingRowVals
            ? existingRowVals[hIdx] || ''
            : '';
      }
      if (h === 'Device Name') return payload.deviceName || payload.laptopName || '';
      if (h === 'Browser Name') return payload.browserName || '';
      if (h === 'Proctoring Status') {
        return payload.proctoringStatus || (payload.malpractice ? 'Malpractice' : 'Normal');
      }
      if (h === 'Live Status') return isFinalSubmit ? 'Submitted' : 'In Progress';
      if (h === 'Sync Seq') {
        var seqVal = Number(payload.syncSeq) || 0;
        var prevSeqVal = existingRowVals ? Number(existingRowVals[hIdx]) || 0 : 0;
        return Math.max(seqVal, prevSeqVal);
      }
      if (h === 'Last Synced') return nowIsoStamp;
      if (h === 'Rank') return existingRowVals ? existingRowVals[hIdx] || '' : '';
      if (/_Type$/.test(h)) {
        var qtKey = h.replace(/_Type$/, '');
        return qTypes[qtKey] || (qResults[qtKey] && qResults[qtKey].typeOf) || '';
      }
      if (/_Time$/.test(h)) {
        var qKey = h.replace(/_Time$/, '');
        var incomingQTime = Number(qTimes[qKey]) || 0;
        return !isFinalSubmit && existingRowVals
          ? Math.max(incomingQTime, Number(existingRowVals[hIdx]) || 0)
          : incomingQTime;
      }
      if (answers[h] !== undefined && answers[h] !== null && String(answers[h]).trim() !== '') {
        if (
          !isFinalSubmit &&
          existingRowVals &&
          isAttemptedCellServer(existingRowVals[hIdx]) &&
          /^(unanswered|not served|not_served)$/i.test(String(answers[h]).trim())
        ) {
          return existingRowVals[hIdx];
        }
        return answers[h];
      }
      if (
        !isFinalSubmit &&
        existingRowVals &&
        /^Q\d+$/i.test(String(h).trim()) &&
        isAttemptedCellServer(existingRowVals[hIdx])
      ) {
        return existingRowVals[hIdx];
      }
      if (/^Q\d+$/i.test(String(h).trim()) && servedSet && !servedSet[String(h).trim().toUpperCase()]) {
        return 'Not Served';
      }
      return 'Unanswered';
    });

    var writtenRowNum = existingRowNum;
    if (existingRowNum > 0) {
      sheet.getRange(existingRowNum, 1, 1, row.length).setValues([row]);
    } else {
      sheet.appendRow(row);
      writtenRowNum = sheet.getLastRow();
    }

    if (isFinalSubmit && subId) props.setProperty('SUB_' + subId, 'SAVED');

    var shouldUpdateRanks = isFinalSubmit || existingRowNum <= 0 || prevMarkVal !== computedTotalMark;
    if (!shouldUpdateRanks) {
      try {
        var rCache = CacheService.getScriptCache();
        var rKey = 'TIQ_RANK_' + sanitizeTabName(ensuredTabName).slice(0, 60);
        if (!rCache.get(rKey)) {
          shouldUpdateRanks = true;
          rCache.put(rKey, '1', 3);
        }
      } catch (eRC) {
        shouldUpdateRanks = true;
      }
    }
    if (shouldUpdateRanks) {
      updateSheetRanks(sheet);
    }
    recomputeLogbookMetricsThrottled(sheet, ensuredTabName, isFinalSubmit);

    return jsonResponse(
      {
        ok: true,
        version: SCRIPT_VERSION,
        saved: isFinalSubmit,
        synced: true,
        rowNumber: writtenRowNum,
        liveStatus: isFinalSubmit ? 'Submitted' : 'In Progress',
        spreadsheetId: ss.getId(),
        spreadsheetName: ss.getName(),
        tabName: ensuredTabName,
        submissionId: subId,
      },
      ''
    );
  } catch (errPost) {
    return jsonResponse({ ok: false, version: SCRIPT_VERSION, error: String(errPost) }, '');
  } finally {
    if (lockAcquired) lock.releaseLock();
  }
}
