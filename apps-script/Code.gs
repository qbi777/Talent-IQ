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
      var rosterArrRos = Array.isArray(payload.allowedStudents) ? payload.allowedStudents : [];
      var rosterRes = syncStudentRosterRowsToSheet(tabRos.sheet, rosterArrRos, { pruneRemoved: true });
      updateSheetRanks(tabRos.sheet);
      recomputeAndSyncLogbookMetrics(tabRos.sheet, tabRos.tabName, rosterArrRos.length);
      return jsonResponse(
        {
          ok: true,
          version: SCRIPT_VERSION,
          spreadsheetId: ssRos.getId(),
          spreadsheetName: ssRos.getName(),
          tabName: tabRos.tabName,
          added: rosterRes.added,
          updated: rosterRes.updated,
          removed: rosterRes.removed || 0,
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
        if (tabEnsure.sheet) {
          rosterSyncInfo = syncStudentRosterRowsToSheet(tabEnsure.sheet, rosterCreate, { pruneRemoved: true });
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
        var explicitCreateElig =
          payload.eligibleStudents !== undefined
            ? Number(payload.eligibleStudents)
            : rosterCreate.length;
        recomputeAndSyncLogbookMetrics(tabEnsure.sheet, tabEnsure.tabName, explicitCreateElig);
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
      existingRowVals && timeTakenColIdx >= 0
        ? Number(existingRowVals[timeTakenColIdx]) || 0
        : -1;

    var row = headers.map(function (h, hIdx) {
      if (h === 'Student Name') return student.name || (existingRowVals ? existingRowVals[hIdx] || '' : '');
      if (h === 'Student Mail') return student.email || (existingRowVals ? existingRowVals[hIdx] || '' : '');
      if (h === 'Student ID') return cleanStudentId || student.id || (existingRowVals ? existingRowVals[hIdx] || '' : '');
      if (h === 'Clan Name') {
        var incomingClan = String(student.clanName || payload.clanName || '').trim();
        return incomingClan || (existingRowVals ? existingRowVals[hIdx] || '' : '');
      }
      if (h === 'Total Mark') {
        return !isFinalSubmit && prevMarkVal >= 0
          ? Math.max(computedTotalMark, prevMarkVal)
          : computedTotalMark;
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
    if (lockAcquired) {
      lock.releaseLock();
    }
  }
}
