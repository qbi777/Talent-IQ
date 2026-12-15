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

function recomputeAndSyncLogbookMetrics(resultSheet, tabName, explicitEligibleCount) {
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
    totalSheetRows = allRows.length;
    for (var i = 0; i < allRows.length; i++) {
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

  var hasExplicit =
    typeof explicitEligibleCount === 'number' &&
    isFinite(explicitEligibleCount) &&
    explicitEligibleCount >= 0;
  var targetLower = String(tabName || '').trim().toLowerCase();
  var logRows = logSheet.getRange(2, 1, logLast - 1, logSheet.getLastColumn()).getValues();
  for (var r = 0; r < logRows.length; r++) {
    if (String(logRows[r][tabCol] || '').trim().toLowerCase() === targetLower) {
      var prevEligible = eligibleCol >= 0 ? Number(logRows[r][eligibleCol]) || 0 : 0;
      var eligible = hasExplicit
        ? Math.max(Math.floor(explicitEligibleCount), totalSheetRows, attended)
        : Math.max(prevEligible, totalSheetRows, attended);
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

function normalizeUniqueUpperListServer(raw) {
  var arr = Array.isArray(raw) ? raw : String(raw || '').split(/[;,]/);
  var seen = {};
  return arr
    .map(function (t) {
      return String(t || '').trim().toUpperCase();
    })
    .filter(function (c) {
      if (!c || seen[c]) return false;
      seen[c] = true;
      return true;
    })
    .sort();
}

function gradeSubmissionAgainstDriveConfig(answers, testCode, subSheetName) {
  try {
    var meta = findLogbookMetaByTestOrTab(testCode, subSheetName);
    if (!meta || !meta.configFileId) return null;
    var cfg = JSON.parse(DriveApp.getFileById(meta.configFileId).getBlob().getDataAsString());
    if (!cfg || !Array.isArray(cfg.questions) || cfg.questions.length === 0) return null;

    var isLiveQuizCfg = String(cfg.sessionMode || '').trim().toLowerCase() === 'live_quiz';
    var total = 0;
    cfg.questions.forEach(function (q, idx) {
      var qid = q.id || 'Q' + String(idx + 1).padStart(2, '0');
      var qType = String(q.type || 'single_choice').trim().toLowerCase();
      if (qType === 'descriptive') return;
      var ansRaw = String((answers && answers[qid]) || '').trim();
      var ansLow = ansRaw.toLowerCase();
      if (
        !ansRaw ||
        ansLow === 'unanswered' ||
        ansLow === 'not served' ||
        ansLow === 'not_served' ||
        ansLow === 'n/a' ||
        ansLow === '-'
      ) {
        return;
      }

      var marks = Number(q.marks !== undefined ? q.marks : 1);
      var neg = isLiveQuizCfg ? 0 : Math.abs(Number(q.negativeMarks) || 0);
      var liveLabelMatch = ansRaw.match(/^(correct|wrong|incorrect)(?:\s*\(([^)]+)\))?$/i);
      if (liveLabelMatch) {
        if (liveLabelMatch[1].toLowerCase() === 'correct') {
          total += marks;
        } else if (neg > 0 && qType !== 'short_answer') {
          total -= neg;
        }
        return;
      }

      if (qType === 'short_answer') {
        var expectedText = String(q.correctTextAnswer || '').trim();
        if (expectedText && ansLow === expectedText.toLowerCase()) {
          total += marks;
        }
        return;
      }

      var expectedList = normalizeUniqueUpperListServer(
        Array.isArray(q.correctOptions) && q.correctOptions.length > 0
          ? q.correctOptions
          : q.correctOption || 'A'
      );
      var chosenList = normalizeUniqueUpperListServer(ansRaw);
      if (
        chosenList.length > 0 &&
        chosenList.length === expectedList.length &&
        chosenList.join(';') === expectedList.join(';')
      ) {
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
