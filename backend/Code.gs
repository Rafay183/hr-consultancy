/**
 * Clarity HR — inquiry backend (Google Apps Script, bound to a Google Sheet).
 * Receives website inquiries, stores them, prevents duplicates, and sends
 * an owner notification + a client acknowledgment email.
 * Setup steps: see SETUP.md in this folder.
 */

var CONFIG = {
  BUSINESS_NAME: 'Clarity HR Consulting',
  OWNER_EMAIL: '',                 // where new-lead alerts go. Empty = the Google account that owns the script.
  REPLY_TO: '',                    // reply-to address on client emails. Empty = OWNER_EMAIL.
  TIMEZONE: 'Asia/Karachi',
  SITE_URL: 'https://rafay183.github.io/hr-consultancy/',
  DUPLICATE_WINDOW_MINUTES: 1440,  // same email + service within 24h = duplicate
  MAX_PER_EMAIL_PER_DAY: 5          // simple flood protection
};

var SHEET_ALL = 'All Leads';
var HEADERS = ['Ref', 'Received (PKT)', 'Status', 'Service', 'Full Name', 'Company', 'Email', 'Phone / WhatsApp',
  'Country', 'Business Type', 'Timeline', 'Budget', 'Preferred Contact', 'Requirements', 'Owner Notes',
  'Last Updated', 'Source Page'];
var STATUSES = ['New', 'Contacted', 'Quoted', 'Won', 'Lost', 'Spam'];
var SERVICES = ['HR Documentation & Templates', 'HR Policies & SOPs', 'Job Descriptions & Recruitment Support',
  'HR Operations & Admin Support', 'CV Writing & Career Services', 'Training & Learning Solutions', 'Other / Not sure yet'];

/** Run once from the editor: creates sheets, headers, status dropdowns and the dashboard. */
function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  ss.setSpreadsheetTimeZone(CONFIG.TIMEZONE);
  var sh = ss.getSheetByName(SHEET_ALL) || ss.insertSheet(SHEET_ALL, 0);
  sh.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]).setFontWeight('bold')
    .setBackground('#14233A').setFontColor('#FFFFFF');
  sh.setFrozenRows(1);
  sh.setColumnWidth(14, 420);
  var rule = SpreadsheetApp.newDataValidation().requireValueInList(STATUSES, true).setAllowInvalid(false).build();
  sh.getRange(2, 3, sh.getMaxRows() - 1, 1).setDataValidation(rule);
  if (!sh.getFilter()) sh.getRange(1, 1, sh.getMaxRows(), HEADERS.length).createFilter();
  // Colour-code status
  var r = sh.getRange('C2:C');
  var colors = { New: '#FFF4D6', Contacted: '#E3F0FF', Quoted: '#EDE7FF', Won: '#DFF3E4', Lost: '#F3F3F3', Spam: '#FBE3E0' };
  var rules = Object.keys(colors).map(function (k) {
    return SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(k).setBackground(colors[k]).setRanges([r]).build();
  });
  sh.setConditionalFormatRules(rules);

  // One live, read-only view per service (FILTER formula — always in sync with All Leads)
  SERVICES.forEach(function (name) {
    var tab = name.replace(/[&\/]/g, 'and').slice(0, 30);
    var s = ss.getSheetByName(tab) || ss.insertSheet(tab);
    s.clear();
    s.getRange('A1').setFormula("=IFERROR(FILTER('" + SHEET_ALL + "'!A:Q, ('" + SHEET_ALL + "'!D:D=\"" + name + "\")+(ROW('" + SHEET_ALL + "'!D:D)=1)), \"No leads yet\")");
    s.setFrozenRows(1);
  });

  // Dashboard
  var d = ss.getSheetByName('Dashboard') || ss.insertSheet('Dashboard', 0);
  d.clear();
  d.getRange('A1').setValue('Lead dashboard').setFontSize(16).setFontWeight('bold');
  d.getRange('A3:H3').setValues([['Service'].concat(STATUSES).concat(['Total'])]).setFontWeight('bold').setBackground('#F3EDE2');
  SERVICES.forEach(function (name, i) {
    var row = 4 + i, f = [name];
    STATUSES.forEach(function (st) { f.push("=COUNTIFS('" + SHEET_ALL + "'!D:D,$A" + row + ",'" + SHEET_ALL + "'!C:C,\"" + st + "\")"); });
    f.push("=COUNTIF('" + SHEET_ALL + "'!D:D,$A" + row + ")");
    d.getRange(row, 1, 1, f.length).setValues([f]);
  });
  var tr = 4 + SERVICES.length;
  d.getRange(tr, 1).setValue('Total').setFontWeight('bold');
  for (var c = 2; c <= 8; c++) {
    var col = String.fromCharCode(64 + c);
    d.getRange(tr, c).setFormula('=SUM(' + col + '4:' + col + (tr - 1) + ')').setFontWeight('bold');
  }
  d.autoResizeColumns(1, 8);
  var def = ss.getSheetByName('Sheet1'); if (def && def.getLastRow() === 0) ss.deleteSheet(def);
  return 'Setup complete';
}

/** Web endpoint used by the website form. */
function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    var d = JSON.parse(e.postData.contents || '{}');
    if (d.website) return json({ ok: true, ref: 'OK' });               // honeypot: pretend success, store nothing
    var err = validate(d); if (err) return json({ ok: false, error: err });
    lock.waitLock(20000);
    var sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_ALL);
    var now = new Date(), email = String(d.email).trim().toLowerCase();

    // Duplicate + flood check against recent rows
    var last = sh.getLastRow(), dup = null, todayCount = 0;
    if (last > 1) {
      var start = Math.max(2, last - 500);
      var rows = sh.getRange(start, 1, last - start + 1, 7).getValues();
      rows.forEach(function (r) {
        var age = (now - new Date(r[1])) / 60000;
        if (String(r[6]).toLowerCase() === email) {
          if (age < 1440) todayCount++;
          if (r[3] === d.service && age < CONFIG.DUPLICATE_WINDOW_MINUTES) dup = r[0];
        }
      });
    }
    if (dup) return json({ ok: false, duplicate: true, ref: dup });
    if (todayCount >= CONFIG.MAX_PER_EMAIL_PER_DAY) return json({ ok: false, error: 'limit' });

    var ref = 'INQ-' + Utilities.formatDate(now, CONFIG.TIMEZONE, 'yyMMdd') + '-' + Math.floor(1000 + Math.random() * 9000);
    var stamp = Utilities.formatDate(now, CONFIG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss');
    var row = [ref, stamp, 'New', clean(d.service), clean(d.fullName), clean(d.company), email, "'" + clean(d.phone),
      clean(d.country), clean(d.businessType), clean(d.timeline), clean(d.budget), clean(d.contactMethod),
      clean(d.description, 3000), '', stamp, clean(d.pageUrl, 300)];
    sh.appendRow(row);
    lock.releaseLock();

    notifyOwner(ref, stamp, d, email);
    acknowledgeClient(ref, d, email);
    return json({ ok: true, ref: ref });
  } catch (x) {
    console.error(x);
    return json({ ok: false, error: 'server' });
  } finally {
    try { lock.releaseLock(); } catch (_) {}
  }
}

function doGet() { return json({ ok: true, service: CONFIG.BUSINESS_NAME + ' inquiry endpoint' }); }

/** Updates "Last Updated" whenever the owner changes a lead's status or notes. Add as an installable "On edit" trigger (optional). */
function onEdit(e) {
  var sh = e.range.getSheet();
  if (sh.getName() !== SHEET_ALL || e.range.getRow() < 2) return;
  var c = e.range.getColumn();
  if (c === 3 || c === 15) sh.getRange(e.range.getRow(), 16).setValue(Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd HH:mm:ss'));
}

// ---------------------------------------------------------------- helpers
function validate(d) {
  var req = ['fullName', 'company', 'email', 'phone', 'country', 'businessType', 'service', 'description', 'timeline', 'contactMethod'];
  for (var i = 0; i < req.length; i++) if (!d[req[i]] || !String(d[req[i]]).trim()) return 'missing ' + req[i];
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(d.email).trim())) return 'email';
  if (String(d.description).trim().length < 20) return 'description';
  if (d.consent !== true) return 'consent';
  if (SERVICES.indexOf(d.service) === -1) return 'service';
  return null;
}
function clean(v, max) {
  var s = String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max || 200);
  return /^[=+\-@]/.test(s) ? "'" + s : s;  // block spreadsheet formula injection
}
function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function json(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function ownerEmail() { return CONFIG.OWNER_EMAIL || Session.getEffectiveUser().getEmail(); }

function notifyOwner(ref, stamp, d, email) {
  var rows = [['Reference', ref], ['Received', stamp + ' (PKT)'], ['Service', d.service], ['Name', d.fullName], ['Company', d.company],
    ['Email', email], ['Phone / WhatsApp', d.phone], ['Country', d.country], ['Business type', d.businessType],
    ['Timeline', d.timeline], ['Budget', d.budget], ['Preferred contact', d.contactMethod]];
  var table = rows.map(function (r) { return '<tr><td style="padding:6px 12px;color:#6B778A">' + esc(r[0]) + '</td><td style="padding:6px 12px"><b>' + esc(r[1]) + '</b></td></tr>'; }).join('');
  var wa = String(d.phone).replace(/[^\d]/g, '');
  var htmlBody = '<div style="font-family:Arial,sans-serif;color:#14233A"><h2 style="margin:0 0 12px">New inquiry: ' + esc(d.service) + '</h2>' +
    '<table style="border-collapse:collapse;font-size:14px">' + table + '</table>' +
    '<h3>Requirements</h3><p style="white-space:pre-wrap;background:#F3EDE2;padding:12px;border-radius:8px">' + esc(d.description) + '</p>' +
    '<p><a href="mailto:' + esc(email) + '">Reply by email</a> · <a href="https://wa.me/' + wa + '">Open WhatsApp</a> · <a href="' + SpreadsheetApp.getActiveSpreadsheet().getUrl() + '">Open lead sheet</a></p></div>';
  MailApp.sendEmail({ to: ownerEmail(), replyTo: email, subject: '[New lead] ' + d.service + ' — ' + d.company + ' (' + ref + ')', htmlBody: htmlBody, name: CONFIG.BUSINESS_NAME + ' Website' });
}

function acknowledgeClient(ref, d, email) {
  var first = String(d.fullName).trim().split(/\s+/)[0];
  var htmlBody = '<div style="font-family:Arial,sans-serif;color:#14233A;max-width:560px;line-height:1.6">' +
    '<p>Dear ' + esc(first) + ',</p>' +
    '<p>Thank you for contacting <b>' + esc(CONFIG.BUSINESS_NAME) + '</b>. We have received your inquiry about <b>' + esc(d.service) + '</b>.</p>' +
    '<p>Your reference number is <b>' + ref + '</b>. We will review your requirements and contact you by <b>' + esc(d.contactMethod) + '</b> to discuss the details and share a written quote.</p>' +
    '<p style="background:#F3EDE2;padding:12px;border-radius:8px;font-size:13px"><b>Your summary</b><br>Service: ' + esc(d.service) + '<br>Timeline: ' + esc(d.timeline) + '<br>Company: ' + esc(d.company) + '</p>' +
    '<p>If you need to add anything, simply reply to this email and quote your reference number.</p>' +
    '<p>Kind regards,<br>' + esc(CONFIG.BUSINESS_NAME) + '<br><a href="' + CONFIG.SITE_URL + '">' + CONFIG.SITE_URL + '</a></p>' +
    '<p style="font-size:11px;color:#6B778A">You received this email because you submitted an inquiry on our website. Your information is handled according to our Privacy Policy.</p></div>';
  MailApp.sendEmail({ to: email, replyTo: CONFIG.REPLY_TO || ownerEmail(), subject: 'We received your inquiry — ' + CONFIG.BUSINESS_NAME + ' (' + ref + ')', htmlBody: htmlBody, name: CONFIG.BUSINESS_NAME });
}
