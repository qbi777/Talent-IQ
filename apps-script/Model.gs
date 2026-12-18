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
            for (var r = 1; r < oldVals.length; r++) {
              var sId = idIdx >= 0 ? oldVals[r][idIdx] : '';
              var sMail = mailIdx >= 0 ? oldVals[r][mailIdx] : '';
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

function isRowUnattemptedRosterServer(sheet, rowNum) {
  if (!sheet || rowNum < 2) return false;
  var lastCol = sheet.getLastColumn();
  if (lastCol < 1) return false;
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var rowVals = sheet.getRange(rowNum, 1, 1, lastCol).getValues()[0];
  return !isRowAttendedValues(rowVals, headers);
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

function syncStudentRosterRowsToSheet(sheet, allowedStudents, opts) {
  var list = Array.isArray(allowedStudents) ? allowedStudents : [];
  var pruneRemoved = Boolean(opts && opts.pruneRemoved);
  if (!sheet || (!pruneRemoved && list.length === 0)) {
    return { added: 0, updated: 0, removed: 0 };
  }
  var lastCol = sheet.getLastColumn();
  if (lastCol < 1) return { added: 0, updated: 0, removed: 0 };
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h || '').trim();
  });
  var nameCol = headers.indexOf('Student Name');
  var mailCol = headers.indexOf('Student Mail');
  var idCol = headers.indexOf('Student ID');
  var clanCol = headers.indexOf('Clan Name');
  var statusCol = headers.indexOf('Live Status');

  var targetIds = {};
  var targetMails = {};
  for (var ti = 0; ti < list.length; ti++) {
    var ts = list[ti] || {};
    var tCleanId = stripLiveStepSuffixServer(ts.studentId || ts.registerNumber || '');
    var tNormId = canonicalStudentIdServer(tCleanId);
    var tNoZero = tNormId.replace(/^0+(?=\d)/, '');
    var tMail = String(ts.email || '').trim().toLowerCase();
    if (tNormId) targetIds[tNormId] = true;
    if (tNoZero) targetIds[tNoZero] = true;
    if (tMail) targetMails[tMail] = true;
  }

  var lastRow = sheet.getLastRow();
  var existingRows = lastRow >= 2 ? sheet.getRange(2, 1, lastRow - 1, lastCol).getValues() : [];
  var removedCount = 0;

  if (pruneRemoved && existingRows.length > 0) {
    for (var pr = existingRows.length - 1; pr >= 0; pr--) {
      var prVals = existingRows[pr];
      if (isRowAttendedValues(prVals, headers)) continue;
      var pId = idCol >= 0 ? canonicalStudentIdServer(prVals[idCol]) : '';
      var pNoZero = pId.replace(/^0+(?=\d)/, '');
      var pMail = mailCol >= 0 ? String(prVals[mailCol] || '').trim().toLowerCase() : '';
      var keepById = Boolean((pId && targetIds[pId]) || (pNoZero && targetIds[pNoZero]));
      var keepByMail = Boolean(pMail && targetMails[pMail]);
      if (!keepById && !keepByMail) {
        sheet.deleteRow(pr + 2);
        existingRows.splice(pr, 1);
        removedCount++;
      }
    }
  }

  if (list.length === 0) {
    return { added: 0, updated: 0, removed: removedCount };
  }

  var byId = {};
  var byMail = {};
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

  for (var si = 0; si < list.length; si++) {
    var stu = list[si] || {};
    var cleanId = stripLiveStepSuffixServer(stu.studentId || stu.registerNumber || '');
    var normId = canonicalStudentIdServer(cleanId);
    var normIdNoZero = normId.replace(/^0+(?=\d)/, '');
    var stuMail = String(stu.email || '').trim();
    var normMail = stuMail.toLowerCase();
    var stuName = String(stu.name || '').trim();
    var stuClan = String(stu.clanName || '').trim();

    if (!hasStudentIdentityValues(stuName, stuMail, cleanId)) continue;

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

  return { added: rowsToAppend.length, updated: updated, removed: removedCount };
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
    if (isRowAttendedValues(rows[rIdx], headers)) {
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
      var srcHeaders = values[0];
      var nameIdx = srcHeaders.indexOf('Student Name');
      var idIdx = srcHeaders.indexOf('Student ID');
      var mailIdx = srcHeaders.indexOf('Student Mail');

      if (dest.getLastRow() === 0) {
        dest.getRange(1, 1, 1, srcHeaders.length).setValues([srcHeaders]);
        dest.setFrozenRows(1);
      }

      var destHeaders = dest.getRange(1, 1, 1, dest.getLastColumn()).getValues()[0];
      for (var r = 1; r < values.length; r++) {
        var sName = nameIdx >= 0 ? values[r][nameIdx] : '';
        var sId = idIdx >= 0 ? values[r][idIdx] : '';
        var sMail = mailIdx >= 0 ? values[r][mailIdx] : '';
        if (!hasStudentIdentityValues(sName, sMail, sId)) {
          continue;
        }
        if (findStudentRowIndex(dest, sId, sMail) < 0) {
          var mappedRow = destHeaders.map(function (dh) {
            var si = srcHeaders.indexOf(dh);
            return si >= 0 ? values[r][si] : '';
          });
          dest.appendRow(mappedRow);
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
