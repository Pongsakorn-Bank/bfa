/**
 * BFA lead form: saves website enquiries to this Google Sheet and emails an alert.
 * Setup: in the Sheet, open Extensions > Apps Script, paste this file, run "setup" once,
 * then Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone).
 */
const SHEET = 'Leads';
const NOTIFY = ''; // who gets the alert; empty = the Google account that owns this script
const MAX_ALERTS_PER_HOUR = 30;
const COLUMNS = ['Received', 'Status', 'Type', 'Name', 'Email', 'Phone', 'Organisation', 'Age group', 'Message'];

function setup() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  PropertiesService.getScriptProperties().setProperty('BOOK', book.getId());
  const sheet = book.getSheetByName(SHEET) || book.insertSheet(SHEET);
  if (sheet.getLastRow() === 0) {
    sheet.appendRow(COLUMNS);
    sheet.setFrozenRows(1);
  }
  MailApp.getRemainingDailyQuota(); // asks for email permission during setup
}

function doPost(e) {
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.website) return reply({ ok: true }); // hidden field: only bots fill it in
    const text = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
    const lead = {
      role: text(d.role, 20), name: text(d.name, 100), email: text(d.email, 200), phone: text(d.phone, 40),
      organisation: text(d.organisation, 150), age: text(d.age, 10), message: text(d.message, 3000),
    };
    if (['School', 'Parent', 'Sponsor'].indexOf(lead.role) < 0 || !lead.name || !lead.message ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(lead.email)) return reply({ ok: false, error: 'invalid' });

    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      const id = PropertiesService.getScriptProperties().getProperty('BOOK');
      SpreadsheetApp.openById(id).getSheetByName(SHEET).appendRow(
        [new Date(), 'New', lead.role, lead.name, lead.email, lead.phone, lead.organisation, lead.age, lead.message].map(safe));
      SpreadsheetApp.flush();
    } finally {
      lock.releaseLock();
    }
    try { alertTeam(lead); } catch (err) { console.error('Lead saved, alert failed: ' + err); }
    return reply({ ok: true });
  } catch (err) {
    console.error(err);
    return reply({ ok: false, error: 'server' });
  }
}

/** Stops text such as "=IMPORTXML(...)" from running as a formula. */
function safe(v) {
  return typeof v === 'string' && /^[=+\-@\t\r]/.test(v) ? "'" + v : v;
}

function alertTeam(lead) {
  const cache = CacheService.getScriptCache();
  const sent = Number(cache.get('alerts') || 0);
  if (sent >= MAX_ALERTS_PER_HOUR) return;
  cache.put('alerts', String(sent + 1), 3600);
  const lines = [['Type', lead.role], ['Name', lead.name], ['Email', lead.email], ['Phone', lead.phone],
    ['Organisation', lead.organisation], ['Age group', lead.age]].filter(x => x[1]).map(x => x[0] + ': ' + x[1]);
  MailApp.sendEmail({
    to: NOTIFY || Session.getEffectiveUser().getEmail(),
    replyTo: lead.email,
    subject: 'New BFA enquiry: ' + lead.role + ', ' + lead.name.replace(/[\r\n]+/g, ' '),
    body: lines.join('\n') + '\n\n' + lead.message,
  });
}

function reply(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
