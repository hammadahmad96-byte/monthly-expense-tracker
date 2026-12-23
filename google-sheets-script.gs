/**
 * Google Sheets Sync & Backup Backend for Monthly Expense Tracker (iPhone PWA)
 *
 * Setup (takes ~2 minutes, completely free):
 * 1. Create a new Google Sheet (e.g., "Monthly Expenses").
 * 2. Open Extensions -> Apps Script.
 * 3. Delete any code in Code.gs and paste this entire script.
 * 4. (Optional) Change SYNC_TOKEN below to a secret passphrase of your choice.
 * 5. Click Deploy -> New deployment -> Select type: Web app.
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 6. Click Deploy, authorize access to your Sheet, and copy the Web app URL.
 * 7. Paste the Web app URL (and passphrase, if set) inside the app:
 *    Settings -> Google Sheets Sync.
 */

const SYNC_TOKEN = ''; // Optional: e.g. 'my-secret-123' (must match app Settings)

const SHEET_EXPENSES = 'Expenses';
const SHEET_SUMMARY = 'Monthly Summary';
const SHEET_META = '_AppBackup';

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function checkAuth(token) {
  if (!SYNC_TOKEN) return true;
  return String(token || '') === String(SYNC_TOKEN);
}

function ensureSheet(ss, name) {
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  return sh;
}

function writeFormattedBackup(payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const entries = Array.isArray(payload.entries) ? payload.entries : [];
  const currency = payload.currency || 'Rs.';
  const defaultMamaBudget = Number(payload.defaultMamaBudget) || 0;
  const mamaBudgets = (payload.mamaBudgets && typeof payload.mamaBudgets === 'object') ? payload.mamaBudgets : {};

  // 1) Expenses sheet (human-readable table)
  const expSheet = ensureSheet(ss, SHEET_EXPENSES);
  expSheet.clearContents();
  const expHeaders = ['Date', 'Tab', 'Type', 'Title', 'Category', 'Amount', 'Signed Amount', 'Currency', 'Note', 'ID'];
  const sorted = entries.slice().sort(function (a, b) {
    if (a.date !== b.date) return String(b.date).localeCompare(String(a.date));
    return String(b.id).localeCompare(String(a.id));
  });
  const expRows = sorted.map(function (e) {
    const isRepay = e.type === 'repayment';
    const amt = Math.round((Number(e.amount) || 0) * 100) / 100;
    return [
      e.date || '',
      e.tab === 'mama' ? 'Mama' : e.tab === 'shanza' ? 'Shanza' : 'Personal',
      isRepay ? 'Paid Back' : 'Expense',
      e.title || '',
      e.category || '',
      amt,
      isRepay ? -amt : amt,
      currency,
      e.note || '',
      e.id || ''
    ];
  });
  const allExp = [expHeaders].concat(expRows);
  expSheet.getRange(1, 1, allExp.length, expHeaders.length).setValues(allExp);
  expSheet.getRange(1, 1, 1, expHeaders.length).setFontWeight('bold');
  expSheet.setFrozenRows(1);

  // 2) Monthly Summary sheet
  const sumSheet = ensureSheet(ss, SHEET_SUMMARY);
  sumSheet.clearContents();
  const monthSet = {};
  entries.forEach(function (e) {
    if (e.date && String(e.date).length >= 7) monthSet[String(e.date).slice(0, 7)] = true;
  });
  Object.keys(mamaBudgets).forEach(function (mk) { monthSet[mk] = true; });
  const months = Object.keys(monthSet).sort();

  const sumHeaders = [
    'Month',
    'Personal Spent',
    'Mama Budget',
    'Mama Spent',
    'Mama Repaid',
    'Mama Left / (Owes)',
    'Shanza Spent',
    'Shanza Repaid',
    'Shanza Net Month',
    'Shanza Running Owed',
    'Currency'
  ];
  let shanzaRunning = 0;
  const sumRows = months.map(function (mk) {
    let pSpent = 0, mSpent = 0, mRepaid = 0, sSpent = 0, sRepaid = 0;
    entries.forEach(function (e) {
      if (!e.date || String(e.date).slice(0, 7) !== mk) return;
      const a = Number(e.amount) || 0;
      if (e.tab === 'personal') pSpent += a;
      else if (e.tab === 'mama') {
        if (e.type === 'repayment') mRepaid += a;
        else mSpent += a;
      } else if (e.tab === 'shanza') {
        if (e.type === 'repayment') sRepaid += a;
        else sSpent += a;
      }
    });
    const mBudget = Object.prototype.hasOwnProperty.call(mamaBudgets, mk)
      ? (Number(mamaBudgets[mk]) || 0)
      : defaultMamaBudget;
    const mLeftOrOwes = mBudget - mSpent + mRepaid; // positive = left, negative = Mama owes you
    const sNet = sSpent - sRepaid;
    shanzaRunning += sNet;
    const r = function (n) { return Math.round(n * 100) / 100; };
    return [mk, r(pSpent), r(mBudget), r(mSpent), r(mRepaid), r(mLeftOrOwes), r(sSpent), r(sRepaid), r(sNet), r(shanzaRunning), currency];
  });
  const allSum = [sumHeaders].concat(sumRows);
  sumSheet.getRange(1, 1, allSum.length, sumHeaders.length).setValues(allSum);
  sumSheet.getRange(1, 1, 1, sumHeaders.length).setFontWeight('bold');
  sumSheet.setFrozenRows(1);

  // 3) Metadata / full JSON snapshot sheet (used for exact Pull/Restore)
  const metaSheet = ensureSheet(ss, SHEET_META);
  metaSheet.clearContents();
  const syncedAt = new Date().toISOString();
  const cleanSnapshot = {
    currency: currency,
    defaultMamaBudget: defaultMamaBudget,
    mamaBudgets: mamaBudgets,
    entries: entries,
    updatedAt: syncedAt
  };
  // Split JSON into safe chunks under 45k chars per cell (Sheets max 50k chars/cell)
  const json = JSON.stringify(cleanSnapshot);
  const chunkSize = 45000;
  const rows = [['Key', 'Value'], ['updatedAt', syncedAt], ['entryCount', entries.length]];
  let idx = 0;
  for (let i = 0; i < json.length; i += chunkSize) {
    rows.push(['chunk_' + idx, json.slice(i, i + chunkSize)]);
    idx++;
  }
  rows.push(['chunkCount', idx]);
  metaSheet.getRange(1, 1, rows.length, 2).setValues(rows);
  metaSheet.getRange(1, 1, 1, 2).setFontWeight('bold');

  return { ok: true, updatedAt: syncedAt, entryCount: entries.length };
}

function readBackup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const metaSheet = ss.getSheetByName(SHEET_META);
  if (!metaSheet) {
    return { ok: true, empty: true, data: null };
  }
  const values = metaSheet.getDataRange().getValues();
  const map = {};
  for (let i = 1; i < values.length; i++) {
    map[String(values[i][0])] = values[i][1];
  }
  const chunkCount = Number(map.chunkCount) || 0;
  if (chunkCount === 0) {
    return { ok: true, empty: true, data: null };
  }
  let json = '';
  for (let j = 0; j < chunkCount; j++) {
    json += String(map['chunk_' + j] || '');
  }
  const parsed = JSON.parse(json);
  return { ok: true, empty: false, data: parsed, updatedAt: map.updatedAt || parsed.updatedAt || null };
}

function doPost(e) {
  try {
    const raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    const body = JSON.parse(raw);

    if (!checkAuth(body.token)) {
      return jsonResponse({ ok: false, error: 'Invalid sync passphrase.' });
    }

    const action = body.action || 'push';
    if (action === 'ping') {
      return jsonResponse({
        ok: true,
        message: 'Connected to Google Sheet: ' + SpreadsheetApp.getActiveSpreadsheet().getName()
      });
    }
    if (action === 'pull') {
      return jsonResponse(readBackup());
    }
    if (action === 'push') {
      const result = writeFormattedBackup(body.data || {});
      return jsonResponse(result);
    }

    return jsonResponse({ ok: false, error: 'Unknown action: ' + action });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}

function doGet() {
  return jsonResponse({
    ok: true,
    service: 'Monthly Expense Tracker Google Sheets Sync',
    note: 'Use POST requests from the app.'
  });
}
