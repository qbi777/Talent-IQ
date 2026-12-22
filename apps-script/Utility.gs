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

function isAttemptedCellServer(val) {
  var s = String(val === null || val === undefined ? '' : val).trim();
  if (!s) return false;
  return !/^(unanswered|not served|not_served|n\/a|-|skipped)$/i.test(s);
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

function jsonResponse(obj, callback) {
  var json = JSON.stringify(obj);
  if (callback) {
    return ContentService.createTextOutput(callback + '(' + json + ');').setMimeType(
      ContentService.MimeType.JAVASCRIPT
    );
  }
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}
