/**
 * PEAR Club website backend (Google Apps Script, bound to a Google Sheet).
 *
 * 1. Talk registrations: saved to the "Registrations" sheet and emailed to
 *    the officers, who reply with the Zoom link.
 * 2. Reflection submissions (PDF uploads): the PDF is saved, private, in a
 *    "PEAR Club reflections" folder in Google Drive, logged in the
 *    "Reflections" sheet as Pending, and emailed to the officers with a review
 *    link. Approving makes the PDF viewable by link and publishes it on the
 *    website automatically.
 * 3. Anomalous Encounters (video uploads): the website sends the video in
 *    pieces, which are passed on to a private "PEAR Club encounters" folder in
 *    Google Drive. It's logged in the "Encounters" sheet as Pending, and the
 *    officers get an email with a review link. Needs the Drive API service
 *    (Services + in the Apps Script editor).
 * 4. Approved reflections and encounters are served to the website as JSON.
 *
 * Setup instructions: backend/SETUP.md
 */

// ---- Settings ----------------------------------------------------------
// Who receives registrations and reflection review emails.
const NOTIFY_EMAILS = ['cvaksman@princeton.edu'];
// The public website, used for links in emails.
const SITE_URL = 'https://www.pearsociety.org';
// -------------------------------------------------------------------------

const REG_SHEET = 'Registrations';
const REG_HEADERS = ['Submitted', 'Name', 'Email', 'Talk', 'Talk date'];
const REF_SHEET = 'Reflections';
const REF_HEADERS = ['ID', 'Submitted', 'Status', 'Category', 'Title', 'Author', 'Email', 'Description', 'PDF', 'Reviewed', 'Token', 'File ID'];
const COL = { id: 0, submitted: 1, status: 2, category: 3, title: 4, author: 5, email: 6, summary: 7, pdf: 8, reviewed: 9, token: 10, fileId: 11 };
const ENC_SHEET = 'Encounters';
const ENC_HEADERS = ['ID', 'Submitted', 'Status', 'Name', 'Description', 'Location', 'Date', 'Time', 'Video', 'Reviewed', 'Token', 'File ID'];
const ENC = { id: 0, submitted: 1, status: 2, name: 3, description: 4, location: 5, date: 6, time: 7, video: 8, reviewed: 9, token: 10, fileId: 11 };
const FOLDER_NAME = 'PEAR Club reflections';
const ENC_FOLDER_NAME = 'PEAR Club encounters';
const MAX_VIDEO_BYTES = 200 * 1024 * 1024;
const CHUNK_BYTES = 5 * 1024 * 1024; // Drive needs a multiple of 256 KB
const MAX_UPLOADS_PER_6H = 15;       // protects Drive storage from spam
const KEEP_FREE_BYTES = 1024 * 1024 * 1024;
const ENC_CACHE_KEY = 'approved-encounters';
const MAX_PDF_BYTES = 10 * 1024 * 1024;
const STATUS = { pending: 'Pending', approved: 'Approved', rejected: 'Rejected' };
const CACHE_KEY = 'approved-reflections';
const TIME_ZONE = 'America/New_York';

/** Run once from the editor: creates the sheets and Drive folder, and asks for permission to use them. */
function setup() {
  sheet_(REG_SHEET, REG_HEADERS);
  sheet_(REF_SHEET, REF_HEADERS);
  sheet_(ENC_SHEET, ENC_HEADERS);
  folder_(FOLDER_NAME);
  folder_(ENC_FOLDER_NAME);
  MailApp.getRemainingDailyQuota();
  // Checks that video uploads will work, without uploading anything.
  try {
    startDriveUpload_('setup-check.mp4', 'video/mp4', 1024);
  } catch (err) {
    throw new Error('Almost there: video uploads need the Drive API. In the left sidebar, click + next to Services, choose "Google Drive API", click Add, then run setup again. (' + err.message + ')');
  }
  console.log('Ready. First time: Deploy > New deployment > Web app. Updating: Deploy > Manage deployments > pencil > New version.');
}

/* ---------- Web endpoints ---------- */

function doPost(e) {
  try {
    const data = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    if (data.website) return json_({ ok: true }); // honeypot field: only bots fill it in
    if (data.type === 'register') return json_(register_(data));
    if (data.type === 'reflection') return json_(submitReflection_(data));
    if (data.type === 'encounter-start') return json_(startEncounter_(data));
    if (data.type === 'encounter-chunk') return json_(encounterChunk_(data));
    if (data.type === 'encounter-status') return json_(encounterStatus_(data));
    return json_({ ok: false, error: 'Unknown request.' });
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: 'Something went wrong on our end.' });
  }
}

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.action === 'reflections') return json_({ ok: true, reflections: approvedReflections_() });
  if (p.action === 'encounters') return json_({ ok: true, encounters: approvedEncounters_() });
  if (p.action === 'review') return reviewPage_(p.id, p.token);
  return json_({ ok: true, service: 'PEAR Club website backend' });
}

/* ---------- Talk registrations ---------- */

function register_(d) {
  const name = clean_(d.name, 120);
  const email = clean_(d.email, 200).toLowerCase();
  const talk = clean_(d.talk, 200) || 'All upcoming talks';
  const talkDate = clean_(d.talkDate, 20);
  if (!name || !isEmail_(email)) return { ok: false, error: 'Please enter your name and a valid email address.' };
  if (throttled_('reg:' + email + ':' + talk)) return { ok: true };

  append_(sheet_(REG_SHEET, REG_HEADERS), [new Date(), name, email, talk, talkDate]);

  MailApp.sendEmail({
    to: NOTIFY_EMAILS.join(','),
    replyTo: email,
    name: 'PEAR Club website',
    subject: 'Talk registration: ' + name + ' for ' + talk,
    body: [
      name + ' registered to attend a PEAR Club talk.',
      '',
      'Talk:  ' + talk + (talkDate ? ' (' + talkDate + ')' : ''),
      'Name:  ' + name,
      'Email: ' + email,
      '',
      'Reply to this email to send them the Zoom link.',
      'All registrations are in the "' + REG_SHEET + '" tab of the club spreadsheet.',
    ].join('\n'),
  });
  return { ok: true };
}

/* ---------- Reflections ---------- */

function submitReflection_(d) {
  const author = clean_(d.author, 120);
  const email = clean_(d.email, 200).toLowerCase();
  const category = String(d.category || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 60);
  const categoryName = clean_(d.categoryName, 80) || category;
  const title = clean_(d.title, 200);
  const summary = String(d.summary || '').replace(/\r\n?/g, '\n').trim().slice(0, 400);
  if (!author || !isEmail_(email) || !category || !title) {
    return { ok: false, error: 'Please fill in your name, email, category, and title.' };
  }

  let bytes;
  try { bytes = Utilities.base64Decode(String(d.fileData || '')); } catch (e) { bytes = []; }
  if (!bytes.length) return { ok: false, error: 'Please attach your reflection as a PDF.' };
  if (bytes.length > MAX_PDF_BYTES) return { ok: false, error: 'That file is over 10 MB. Please upload a smaller PDF.' };
  // Every PDF starts with the bytes "%PDF".
  if (String.fromCharCode(bytes[0] & 255, bytes[1] & 255, bytes[2] & 255, bytes[3] & 255) !== '%PDF') {
    return { ok: false, error: 'That file does not look like a PDF. Please export your piece as a PDF and try again.' };
  }
  if (throttled_('ref:' + email)) return { ok: false, error: 'Please wait a minute before sending another piece.' };

  const id = Utilities.getUuid().slice(0, 8);
  const token = Utilities.getUuid().replace(/-/g, '');
  const fileName = title.replace(/[\\/:*?"<>|]/g, '').slice(0, 80) + ' - ' + author.slice(0, 40) + '.pdf';
  const blob = Utilities.newBlob(bytes, 'application/pdf', fileName);
  const file = folder_(FOLDER_NAME).createFile(blob); // private until approved
  append_(sheet_(REF_SHEET, REF_HEADERS), [id, new Date(), STATUS.pending, category, title, author, email, summary, file.getUrl(), '', token, file.getId()]);

  const reviewUrl = ScriptApp.getService().getUrl() + '?action=review&id=' + id + '&token=' + token;
  MailApp.sendEmail({
    to: NOTIFY_EMAILS.join(','),
    replyTo: email,
    name: 'PEAR Club website',
    subject: 'New reflection to review: "' + title + '"',
    attachments: [blob],
    body: [
      author + ' submitted a reflection in ' + categoryName + '. The PDF is attached.',
      '',
      'Approve or reject it here: ' + reviewUrl,
      '',
      'Title: ' + title,
      'By: ' + author + ' <' + email + '>',
      summary ? 'Description: ' + summary : '',
    ].join('\n'),
    htmlBody:
      '<div style="font-family:Georgia,serif;max-width:640px;line-height:1.6;color:#1b1624">' +
      '<p style="font-family:Arial,sans-serif;font-size:14px;color:#4c4556">' + esc_(author) + ' submitted a reflection in <b>' +
      esc_(categoryName) + '</b>. The PDF is attached. It stays private until you approve it.</p>' +
      '<p><a href="' + reviewUrl + '" style="display:inline-block;background:#b34400;color:#fff;padding:12px 20px;border-radius:999px;' +
      'font-family:Arial,sans-serif;font-size:14px;text-decoration:none">Review and approve</a></p>' +
      '<hr style="border:0;border-top:1px solid #ddd;margin:24px 0">' +
      '<h2 style="margin:0 0 4px">' + esc_(title) + '</h2>' +
      '<p style="margin:0 0 16px;font-family:Arial,sans-serif;font-size:13px;color:#6b6375">By ' + esc_(author) + ' &lt;' + esc_(email) + '&gt;</p>' +
      (summary ? '<p style="white-space:pre-wrap">' + esc_(summary) + '</p>' : '') + '</div>',
  });
  return { ok: true };
}

/** Approved reflections for the website. Email addresses and tokens are never included. */
function approvedReflections_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get(CACHE_KEY);
  if (hit) return JSON.parse(hit);

  const rows = sheet_(REF_SHEET, REF_HEADERS).getDataRange().getValues().slice(1);
  const out = rows
    .filter((r) => String(r[COL.status]).trim().toLowerCase() === 'approved')
    .map((r) => {
      const when = r[COL.reviewed] instanceof Date ? r[COL.reviewed] : r[COL.submitted] instanceof Date ? r[COL.submitted] : null;
      return {
        id: String(r[COL.id]),
        category: String(r[COL.category]).trim(),
        title: read_(r[COL.title]),
        author: read_(r[COL.author]),
        date: when ? Utilities.formatDate(when, TIME_ZONE, 'yyyy-MM-dd') : '',
        summary: read_(r[COL.summary]),
        fileId: String(r[COL.fileId] || ''),
      };
    });
  out.forEach((r) => shareIfNeeded_(r.fileId));
  try { cache.put(CACHE_KEY, JSON.stringify(out), 120); } catch (e) { /* too large to cache */ }
  return out;
}

// Items approved by editing the Status cell directly still need their file shared.
function shareIfNeeded_(fileId) {
  if (!fileId) return;
  try {
    const file = DriveApp.getFileById(fileId);
    if (file.getSharingAccess() !== DriveApp.Access.ANYONE_WITH_LINK) {
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    }
  } catch (e) { console.warn('Could not share file ' + fileId, e); }
}

/* ---------- Anomalous Encounters (videos) ----------
   start  -> checks the details and opens an upload to Drive
   chunk  -> passes one piece of the video on to Drive; the last one files it
   status -> how much Drive has, so an interrupted upload can continue */

function startEncounter_(d) {
  const item = {
    name: clean_(d.name, 120),
    description: String(d.description || '').replace(/\r\n?/g, '\n').trim().slice(0, 1000),
    location: clean_(d.location, 200),
    date: /^\d{4}-\d{2}-\d{2}$/.test(d.date) ? d.date : '',
    time: /^\d{2}:\d{2}$/.test(d.time) ? d.time : '',
  };
  if (!item.description || !item.location || !item.date || !item.time) {
    return { ok: false, error: 'Please fill in the description, location, date, and time.' };
  }
  const size = Number(d.fileSize);
  const type = String(d.fileType || '');
  if (!/^video\/[\w.+-]+$/.test(type) || !(size > 0) || size !== Math.floor(size)) return { ok: false, error: 'Please attach a video.' };
  if (size > MAX_VIDEO_BYTES) return { ok: false, error: 'That video is over ' + MAX_VIDEO_BYTES / 1048576 + ' MB. Please trim it or send a smaller version.' };

  const cache = CacheService.getScriptCache();
  const recent = Number(cache.get('enc-count') || 0);
  if (recent >= MAX_UPLOADS_PER_6H) return { ok: false, error: 'We have had a lot of uploads today. Please try again tomorrow.' };
  if (DriveApp.getStorageLimit() - DriveApp.getStorageUsed() - size < KEEP_FREE_BYTES) {
    console.warn('Encounter upload refused: Drive is nearly full.');
    return { ok: false, error: 'Our video storage is full at the moment.' };
  }

  const ext = (/\.([a-z0-9]{2,4})$/i.exec(String(d.fileName || '')) || [])[1] || 'mp4';
  const label = (item.date + ' ' + item.location).replace(/[\\/:*?"<>|]/g, '').slice(0, 90);
  const uploadId = Utilities.getUuid();
  const state = { item: item, size: size, location: startDriveUpload_(label + '.' + ext.toLowerCase(), type, size) };
  cache.put('enc-count', String(recent + 1), 21600);
  cache.put('enc:' + uploadId, JSON.stringify(state), 21600);
  return { ok: true, uploadId: uploadId, chunkSize: CHUNK_BYTES };
}

function encounterChunk_(d) {
  const state = uploadState_(d.uploadId);
  if (!state) return { ok: false, error: 'That upload has expired. Please start again.' };
  if (state.done) return { ok: true, done: true };
  const offset = Number(d.offset);
  let bytes;
  try { bytes = Utilities.base64Decode(String(d.data || '')); } catch (e) { bytes = []; }
  const end = offset + bytes.length;
  if (!(offset >= 0) || offset !== Math.floor(offset) || !bytes.length || bytes.length > CHUNK_BYTES || end > state.size ||
      (end < state.size && bytes.length % 262144 !== 0)) {
    return { ok: false, error: 'Part of the video did not arrive correctly.' };
  }
  if (offset === 0 && !looksLikeVideo_(bytes)) {
    return { ok: false, fatal: true, error: 'That file does not look like a video we can show. Please use an MP4, MOV, or WebM file.' };
  }
  return afterDrive_(d.uploadId, state, putDrive_(state.location, 'bytes ' + offset + '-' + (end - 1) + '/' + state.size, bytes));
}

function encounterStatus_(d) {
  const state = uploadState_(d.uploadId);
  if (!state) return { ok: false, error: 'That upload has expired. Please start again.' };
  if (state.done) return { ok: true, done: true };
  return afterDrive_(d.uploadId, state, putDrive_(state.location, 'bytes */' + state.size, null));
}

function uploadState_(uploadId) {
  if (!/^[a-f0-9-]{36}$/.test(String(uploadId || ''))) return null;
  const hit = CacheService.getScriptCache().get('enc:' + uploadId);
  return hit ? JSON.parse(hit) : null;
}

// Drive answers 308 while it wants more, and 200 or 201 once it has the whole file.
function afterDrive_(uploadId, state, res) {
  const code = res.getResponseCode();
  if (code === 308) {
    const range = /-(\d+)$/.exec(header_(res, 'Range'));
    return { ok: true, received: range ? Number(range[1]) + 1 : 0 };
  }
  if (code !== 200 && code !== 201) {
    console.error('Drive upload failed (' + code + '): ' + res.getContentText().slice(0, 500));
    return { ok: false, error: 'The video could not be saved.' };
  }
  const fileId = JSON.parse(res.getContentText()).id;
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    // The last piece can arrive twice if the visitor's connection drops.
    const now = uploadState_(uploadId);
    if (now && now.done) return { ok: true, done: true };
    fileEncounter_(state.item, fileId);
    CacheService.getScriptCache().put('enc:' + uploadId, JSON.stringify({ done: true }), 21600);
  } finally {
    lock.releaseLock();
  }
  return { ok: true, done: true };
}

function fileEncounter_(item, fileId) {
  const id = Utilities.getUuid().slice(0, 8);
  const token = Utilities.getUuid().replace(/-/g, '');
  const videoUrl = 'https://drive.google.com/file/d/' + fileId + '/view';
  // The apostrophe keeps Sheets from converting the date and time.
  append_(sheet_(ENC_SHEET, ENC_HEADERS), [id, new Date(), STATUS.pending, item.name, item.description, item.location,
    "'" + item.date, "'" + item.time, videoUrl, '', token, fileId]);

  const reviewUrl = ScriptApp.getService().getUrl() + '?action=review&id=' + id + '&token=' + token;
  const who = item.name || 'Someone (no name given)';
  try {
    MailApp.sendEmail({
      to: NOTIFY_EMAILS.join(','),
      name: 'PEAR Club website',
      subject: 'New encounter video to review: ' + item.location,
      body: [
        who + ' submitted a video to Anomalous Encounters. It stays private until you approve it.',
        '',
        'Watch the video: ' + videoUrl,
        'Approve or reject it here: ' + reviewUrl,
        '',
        'Location: ' + item.location,
        'When: ' + item.date + ' at ' + item.time,
        'Description: ' + item.description,
      ].join('\n'),
    });
  } catch (err) { console.error('Encounter saved, but the email failed.', err); }
}

/** Approved encounters for the website. */
function approvedEncounters_() {
  const cache = CacheService.getScriptCache();
  const hit = cache.get(ENC_CACHE_KEY);
  if (hit) return JSON.parse(hit);
  const out = sheet_(ENC_SHEET, ENC_HEADERS).getDataRange().getValues().slice(1)
    .filter((r) => String(r[ENC.status]).trim().toLowerCase() === 'approved')
    .map((r) => ({
      id: String(r[ENC.id]),
      name: read_(r[ENC.name]),
      description: read_(r[ENC.description]),
      location: read_(r[ENC.location]),
      date: sheetText_(r[ENC.date], 'yyyy-MM-dd'),
      time: sheetText_(r[ENC.time], 'HH:mm'),
      fileId: String(r[ENC.fileId] || ''),
    }));
  out.forEach((r) => shareIfNeeded_(r.fileId));
  try { cache.put(ENC_CACHE_KEY, JSON.stringify(out), 120); } catch (e) { /* too large to cache */ }
  return out;
}

// A date or time cell: plain text, unless someone retyped it and Sheets converted it.
function sheetText_(v, format) {
  if (v instanceof Date) return Utilities.formatDate(v, SpreadsheetApp.getActiveSpreadsheet().getSpreadsheetTimeZone(), format);
  return String(v == null ? '' : v).replace(/^'/, '').trim();
}

// MP4/MOV, WebM/MKV, or AVI, judged by the first bytes of the file.
function looksLikeVideo_(b) {
  const hex = b.slice(0, 4).map((x) => ('0' + (x & 255).toString(16)).slice(-2)).join('');
  const text = (from) => b.slice(from, from + 4).map((x) => String.fromCharCode(x & 255)).join('');
  return hex === '1a45dfa3' || (text(0) === 'RIFF' && text(8) === 'AVI ') ||
    ['ftyp', 'moov', 'mdat', 'wide', 'free', 'skip'].indexOf(text(4)) !== -1;
}

// Opens a resumable upload and returns its private address. Viewers of an
// approved video can't download the original file, which may carry the exact
// spot it was filmed.
function startDriveUpload_(name, type, size) {
  const res = UrlFetchApp.fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id', {
    method: 'post',
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken(), 'X-Upload-Content-Type': type, 'X-Upload-Content-Length': String(size) },
    payload: JSON.stringify({ name: name, mimeType: type, parents: [folder_(ENC_FOLDER_NAME).getId()], copyRequiresWriterPermission: true }),
    muteHttpExceptions: true,
  });
  const location = header_(res, 'Location');
  if (res.getResponseCode() !== 200 || !location) {
    throw new Error('Drive answered ' + res.getResponseCode() + ': ' + res.getContentText().slice(0, 300));
  }
  return location;
}

function putDrive_(location, contentRange, bytes) {
  const options = { method: 'put', contentType: 'application/octet-stream', headers: { 'Content-Range': contentRange }, muteHttpExceptions: true, followRedirects: false };
  if (bytes) options.payload = bytes;
  return UrlFetchApp.fetch(location, options);
}

function header_(res, name) {
  const headers = res.getAllHeaders();
  const key = Object.keys(headers).filter((k) => k.toLowerCase() === name.toLowerCase())[0];
  return key ? String(headers[key]) : '';
}

/* ---------- Review page ---------- */

function reviewPage_(id, token) {
  const valid = /^[a-f0-9-]{1,36}$/.test(String(id || '')) && /^[a-f0-9]{32}$/.test(String(token || ''));
  const match = valid ? findItem_(id, token) : null;
  const t = HtmlService.createTemplateFromFile('Review');
  t.item = !match ? null : match.kind === 'encounter' ? {
    id: id,
    token: token,
    kind: 'Encounter',
    heading: 'Encounter for review',
    title: read_(match.row[ENC.location]),
    byline: 'By ' + (read_(match.row[ENC.name]) || 'Anonymous') + ' · ' + sheetText_(match.row[ENC.date], 'yyyy-MM-dd') + ' at ' + sheetText_(match.row[ENC.time], 'HH:mm'),
    status: String(match.row[ENC.status]) || STATUS.pending,
    summary: read_(match.row[ENC.description]),
    fileUrl: String(match.row[ENC.video]),
    fileLabel: 'Watch the video',
  } : {
    id: id,
    token: token,
    kind: 'Reflection',
    heading: 'Reflection for review · ' + String(match.row[COL.category]),
    title: read_(match.row[COL.title]),
    byline: 'By ' + read_(match.row[COL.author]) + ' <' + String(match.row[COL.email]) + '>',
    status: String(match.row[COL.status]) || STATUS.pending,
    summary: read_(match.row[COL.summary]),
    fileUrl: String(match.row[COL.pdf]),
    fileLabel: 'Open the PDF',
  };
  t.siteUrl = SITE_URL;
  return t.evaluate()
    .setTitle('Review submission · PEAR Club')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/**
 * Called from the review page. Approving publishes the piece; rejecting
 * hides it (including one that was already published).
 */
function decide(id, token, decision) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const match = findItem_(id, token);
    if (!match) return { ok: false, error: 'This review link is no longer valid.' };
    const col = match.kind === 'encounter' ? ENC : COL;
    const status = decision === 'approve' ? STATUS.approved : STATUS.rejected;
    match.sheet.getRange(match.rowNumber, col.status + 1).setValue(status);
    match.sheet.getRange(match.rowNumber, col.reviewed + 1).setValue(new Date());
    CacheService.getScriptCache().remove(match.kind === 'encounter' ? ENC_CACHE_KEY : CACHE_KEY);
    // Approved files are viewable by anyone with the link, so the website can show them.
    const fileId = String(match.row[col.fileId] || '');
    if (fileId) {
      DriveApp.getFileById(fileId).setSharing(
        status === STATUS.approved ? DriveApp.Access.ANYONE_WITH_LINK : DriveApp.Access.PRIVATE,
        DriveApp.Permission.VIEW);
    }
    return { ok: true, status: status };
  } finally {
    lock.releaseLock();
  }
}

/* ---------- Helpers ---------- */

// Finds a submission in either sheet.
function findItem_(id, token) {
  const places = [
    { kind: 'reflection', sheet: sheet_(REF_SHEET, REF_HEADERS), col: COL },
    { kind: 'encounter', sheet: sheet_(ENC_SHEET, ENC_HEADERS), col: ENC },
  ];
  for (const place of places) {
    const values = place.sheet.getDataRange().getValues();
    for (let i = 1; i < values.length; i++) {
      if (String(values[i][place.col.id]) === String(id) && String(values[i][place.col.token]) === String(token)) {
        return { kind: place.kind, sheet: place.sheet, row: values[i], rowNumber: i + 1 };
      }
    }
  }
  return null;
}

function folder_(name) {
  const found = DriveApp.getFoldersByName(name);
  return found.hasNext() ? found.next() : DriveApp.createFolder(name);
}

function sheet_(name, headers) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold');
    sh.setFrozenRows(1);
    if (name === REF_SHEET || name === ENC_SHEET) {
      // Both sheets have Status, Token, and File ID in the same columns.
      const rule = SpreadsheetApp.newDataValidation()
        .requireValueInList([STATUS.pending, STATUS.approved, STATUS.rejected], true)
        .build();
      sh.getRange(2, COL.status + 1, sh.getMaxRows() - 1, 1).setDataValidation(rule);
      sh.hideColumns(COL.token + 1, 2);
    }
  }
  return sh;
}

// Text that starts with = + - @ would be read by Sheets as a formula, so it
// gets a leading apostrophe (which Sheets treats as "plain text").
function append_(sh, values) {
  sh.appendRow(values.map((v) => (typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v)));
}

function read_(v) {
  return String(v == null ? '' : v).replace(/^'(?=[=+\-@])/, '');
}

function clean_(v, max) {
  return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max);
}

function isEmail_(s) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
}

function esc_(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

function throttled_(key) {
  const cache = CacheService.getScriptCache();
  if (cache.get(key)) return true;
  cache.put(key, '1', 60);
  return false;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
