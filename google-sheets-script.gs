/**
 * Google Sheets Sync & Backup Backend for Monthly Expense Tracker (iPhone PWA)
 *
 * Tabs created automatically:
 * - One separate sheet tab for EVERY tab in the app:
 *   Personal, Mama, Shanza, plus any new custom tabs you open (e.g. Baba, Car, Home)
 * - Monthly Summary : Monthly totals for every tab (budgets, left/owed, running owed)
 * - _AppBackup      : Full JSON snapshot for exact Restore / Merge across devices
 *
 * Setup (takes ~2 minutes, completely free):
 * 1. Create a new Google Sheet (e.g., "Monthly Expenses").
 * 2. Open Extensions -> Apps Script.
 * 3. Delete any code in Code.gs and paste this entire script.
 * 4. (Optional) Change SYNC_TOKEN below to a secret passphrase of your choice.
 * 5. Click Deploy -> New deployment -> Select type: Web app.
 *    - Execute as: Me
 *    - Who has access: Anyone
 * 6. If updating an existing deployment:
 *    Deploy -> Manage deployments -> Edit (pencil) -> Version: New version -> Deploy.
 */

const SYNC_TOKEN = ''; // Optional: e.g. 'my-secret-123' (must match app Settings)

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

function sanitizeSheetName(name) {
  const cleaned = String(name || 'Tab')
    .replace(/[:\\/?*\[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return 'Tab';
  if (cleaned === SHEET_SUMMARY || cleaned === SHEET_META) return cleaned + ' Tab';
  return cleaned.slice(0, 95);
}

function writeTable(ss, sheetName, headers, rows) {
  const sh = ensureSheet(ss, sheetName);
  sh.clearContents();
  const data = [headers].concat(rows);
  sh.getRange(1, 1, data.length, headers.length).setValues(data);
  sh.getRange(1, 1, 1, headers.length).setFontWeight('bold');
  sh.setFrozenRows(1);
}

function sortEntries(list) {
  return list.slice().sort(function (a, b) {
    if (a.date !== b.date) return String(b.date).localeCompare(String(a.date));
    return String(b.id).localeCompare(String(a.id));
  });
}

function round2(n) {
  return Math.round((Number(n) || 0) * 100) / 100;
}

function normalizeTabs(payload) {
  const defaults = [
    { id: 'personal', name: 'Personal', mode: 'personal', locked: true },
    { id: 'mama', name: 'Mama', mode: 'budget', locked: true },
    { id: 'shanza', name: 'Shanza', mode: 'owed', locked: true }
  ];
  const rawTabs = Array.isArray(payload.tabs) ? payload.tabs : defaults;
  const out = [];
  const seen = {};
  rawTabs.forEach(function (t) {
    if (!t || !t.id || seen[t.id]) return;
    seen[t.id] = true;
    out.push({
      id: String(t.id),
      name: String(t.name || t.id),
      mode: t.mode === 'budget' || t.mode === 'owed' ? t.mode : 'personal',
      locked: Boolean(t.locked)
    });
  });
  defaults.forEach(function (d) {
    if (!seen[d.id]) {
      seen[d.id] = true;
      out.push(d);
    }
  });
  // Include any orphaned tab IDs present in entries
  const entries = Array.isArray(payload.entries) ? payload.entries : [];
  entries.forEach(function (e) {
    if (e && e.tab && !seen[e.tab]) {
      seen[e.tab] = true;
      out.push({ id: String(e.tab), name: String(e.tab), mode: 'personal', locked: false });
    }
  });
  return out;
}

function writeFormattedBackup(payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const entries = Array.isArray(payload.entries) ? payload.entries : [];
  const currency = payload.currency || 'Rs.';
  const defaultMamaBudget = Number(payload.defaultMamaBudget) || 0;
  const mamaBudgets = (payload.mamaBudgets && typeof payload.mamaBudgets === 'object') ? payload.mamaBudgets : {};
  const budgets = (payload.budgets && typeof payload.budgets === 'object') ? payload.budgets : {};
  const defaultBudgets = (payload.defaultBudgets && typeof payload.defaultBudgets === 'object') ? payload.defaultBudgets : {};
  const tabs = normalizeTabs(payload);

  // Deduplicate sheet names cleanly in case two tabs sanitize to the same label
  const usedSheetNames = {};
  usedSheetNames[SHEET_SUMMARY] = true;
  usedSheetNames[SHEET_META] = true;

  function uniqueSheetName(rawName) {
    let base = sanitizeSheetName(rawName);
    let candidate = base;
    let n = 2;
    while (usedSheetNames[candidate]) {
      candidate = base.slice(0, 88) + ' (' + n + ')';
      n++;
    }
    usedSheetNames[candidate] = true;
    return candidate;
  }

  function getTabBudget(tabId, mk) {
    const tabMap = budgets[tabId] && typeof budgets[tabId] === 'object' ? budgets[tabId] : {};
    if (Object.prototype.hasOwnProperty.call(tabMap, mk)) return Number(tabMap[mk]) || 0;
    if (tabId === 'mama' && Object.prototype.hasOwnProperty.call(mamaBudgets, mk)) return Number(mamaBudgets[mk]) || 0;
    if (Object.prototype.hasOwnProperty.call(defaultBudgets, tabId)) return Number(defaultBudgets[tabId]) || 0;
    if (tabId === 'mama') return defaultMamaBudget;
    return 0;
  }

  // 1) Write one separate sheet tab per app tab (Personal, Mama, Shanza, + any custom tabs)
  const writtenTabs = [];
  tabs.forEach(function (tab) {
    const sheetName = uniqueSheetName(tab.name);
    writtenTabs.push(sheetName);
    const list = sortEntries(entries.filter(function (e) {
      return (e.tab || 'personal') === tab.id;
    }));
    if (tab.mode === 'personal') {
      const rows = list.map(function (e) {
        return [
          e.date || '',
          e.title || '',
          e.category || '',
          round2(e.amount),
          currency,
          e.note || '',
          e.id || ''
        ];
      });
      writeTable(ss, sheetName, ['Date', 'Title', 'Category', 'Amount', 'Currency', 'Note', 'ID'], rows);
    } else {
      const rows = list.map(function (e) {
        const isRepay = e.type === 'repayment';
        const amt = round2(e.amount);
        return [
          e.date || '',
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
      writeTable(ss, sheetName, ['Date', 'Type', 'Title', 'Category', 'Amount', 'Signed Amount', 'Currency', 'Note', 'ID'], rows);
    }
  });

  // 2) Monthly Summary sheet (covers all built-in + custom tabs)
  const monthSet = {};
  entries.forEach(function (e) {
    if (e.date && String(e.date).length >= 7) monthSet[String(e.date).slice(0, 7)] = true;
  });
  Object.keys(mamaBudgets).forEach(function (mk) { monthSet[mk] = true; });
  Object.keys(budgets).forEach(function (tid) {
    const m = budgets[tid];
    if (m && typeof m === 'object') Object.keys(m).forEach(function (mk) { monthSet[mk] = true; });
  });
  const months = Object.keys(monthSet).sort();

  const sumHeaders = ['Month'];
  tabs.forEach(function (t) {
    if (t.mode === 'personal') {
      sumHeaders.push(t.name + ' Spent');
    } else if (t.mode === 'budget') {
      sumHeaders.push(t.name + ' Budget', t.name + ' Spent', t.name + ' Repaid', t.name + ' Left / (Owes)');
    } else {
      sumHeaders.push(t.name + ' Spent', t.name + ' Repaid', t.name + ' Net Month', t.name + ' Running Owed');
    }
  });
  sumHeaders.push('Currency');

  const runningOwed = {};
  const sumRows = months.map(function (mk) {
    const row = [mk];
    tabs.forEach(function (t) {
      let spent = 0, repaid = 0;
      entries.forEach(function (e) {
        if (!e.date || String(e.date).slice(0, 7) !== mk) return;
        if ((e.tab || 'personal') !== t.id) return;
        const a = Number(e.amount) || 0;
        if (e.type === 'repayment') repaid += a;
        else spent += a;
      });
      if (t.mode === 'personal') {
        row.push(round2(spent));
      } else if (t.mode === 'budget') {
        const b = getTabBudget(t.id, mk);
        row.push(round2(b), round2(spent), round2(repaid), round2(b - spent + repaid));
      } else {
        const net = spent - repaid;
        runningOwed[t.id] = (runningOwed[t.id] || 0) + net;
        row.push(round2(spent), round2(repaid), round2(net), round2(runningOwed[t.id]));
      }
    });
    row.push(currency);
    return row;
  });
  writeTable(ss, SHEET_SUMMARY, sumHeaders, sumRows);

  // 3) Metadata / full JSON snapshot sheet (used for exact Pull/Restore)
  const metaSheet = ensureSheet(ss, SHEET_META);
  metaSheet.clearContents();
  const syncedAt = new Date().toISOString();
  const cleanSnapshot = {
    currency: currency,
    defaultMamaBudget: defaultMamaBudget,
    mamaBudgets: mamaBudgets,
    tabs: tabs,
    budgets: budgets,
    defaultBudgets: defaultBudgets,
    entries: entries,
    updatedAt: syncedAt
  };
  const json = JSON.stringify(cleanSnapshot);
  const chunkSize = 45000;
  const rows = [['Key', 'Value'], ['updatedAt', syncedAt], ['entryCount', entries.length], ['tabCount', tabs.length]];
  let idx = 0;
  for (let i = 0; i < json.length; i += chunkSize) {
    rows.push(['chunk_' + idx, json.slice(i, i + chunkSize)]);
    idx++;
  }
  rows.push(['chunkCount', idx]);
  metaSheet.getRange(1, 1, rows.length, 2).setValues(rows);
  metaSheet.getRange(1, 1, 1, 2).setFontWeight('bold');

  return { ok: true, updatedAt: syncedAt, entryCount: entries.length, tabs: writtenTabs };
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
