const INVENTORY_TAB = 'DB LACI YAMAHA';
const INVENTORY_TAB_ID = 0;
const AUDIT_TAB = 'Audit Log';
const HEADERS = ['No Tas', 'No Barang', 'Jenis Barang', 'Ket', 'No Laci', 'Harga'];

function doGet() {
  try {
    requireInventoryEditor_();
    return HtmlService.createHtmlOutputFromFile('Index').setTitle('Inventaris Yamaha');
  } catch (error) {
    return HtmlService.createHtmlOutput('<p>Akses ditolak. Masuk dengan akun Google yang dapat mengedit inventaris.</p>')
      .setTitle('Inventaris Yamaha');
  }
}

function loadSheetInventory() {
  requireInventoryEditor_();
  return { rows: readInventory_() };
}

function updateSheetInventory(change) {
  const started = Date.now();
  const timings = {};
  let phaseStarted = started;
  let lock;
  let outcome = 'failed';
  const action = change?.action;
  try {
    requireInventoryEditor_();
    timings.permissionMs = Date.now() - phaseStarted;

    if (!['add', 'edit', 'delete'].includes(action)) throw new Error('Tindakan tidak valid.');
    const values = change.values;
    if (action !== 'delete' && (!Array.isArray(values) || values.length !== HEADERS.length ||
        values.some(value => typeof value !== 'string' || value.length > 50000) ||
        !values.some(value => value.trim()) || (action === 'add' && !values[3].trim()))) {
      throw new Error('Data barang tidak valid.');
    }

    phaseStarted = Date.now();
    const scriptLock = LockService.getScriptLock();
    scriptLock.waitLock(10000);
    lock = scriptLock;
    timings.lockMs = Date.now() - phaseStarted;

    const spreadsheetId = inventoryId_();
    phaseStarted = Date.now();
    let tab;
    let rowNumber;
    let previous;
    if (action === 'add') {
      tab = inventoryTab_();
      rowNumber = Math.max(2, tab.getLastRow()) + 1;
      timings.locateAddMs = Date.now() - phaseStarted;
    } else {
      rowNumber = Number(change.id);
      if (!Number.isSafeInteger(rowNumber) || rowNumber < 3 || String(rowNumber) !== change.id || !change.version) {
        throw new Error('Muat ulang halaman sebelum menyimpan perubahan.');
      }
      previous = readInventoryRow_(spreadsheetId, rowNumber);
      timings.rowReadMs = Date.now() - phaseStarted;
      if (!previous || previous.item.version !== change.version) {
        throw new Error('Barang ini telah berubah atau dipindah. Muat ulang halaman sebelum menyimpan lagi.');
      }
      if (action === 'edit' && values.every((value, index) => value === previous.item.values[index])) {
        outcome = 'unchanged';
        timings.totalMs = Date.now() - started;
        return { item: previous.item, timings };
      }
    }

    const cells = action === 'delete' ? HEADERS.map(() => ({})) : values.map((value, index) => {
      // Retain unchanged formulas and original cell types.
      if (previous && value === previous.item.values[index]) return previous.cells[index];
      if (!value) return {};
      const rupiah = index === 5 && /^(?:Rp\s*)?\d+(?:\.\d{3})*$/i.test(value.trim());
      const amount = rupiah ? Number(value.replace(/[^0-9]/g, '')) : NaN;
      return { userEnteredValue: Number.isSafeInteger(amount) ? { numberValue: amount } : { stringValue: value } };
    });
    const email = Session.getActiveUser().getEmail().trim();
    if (!email) throw new Error('Akun Google tidak dapat diidentifikasi. Masuk dan izinkan akses email sebelum menyimpan.');

    const requests = [];
    if (tab && rowNumber > tab.getMaxRows()) {
      requests.push({ appendDimension: { sheetId: INVENTORY_TAB_ID, dimension: 'ROWS', length: rowNumber - tab.getMaxRows() } });
    }
    requests.push({
      updateCells: {
        range: { sheetId: INVENTORY_TAB_ID, startRowIndex: rowNumber - 1, endRowIndex: rowNumber, startColumnIndex: 0, endColumnIndex: HEADERS.length },
        rows: [{ values: cells }],
        fields: 'userEnteredValue'
      }
    });

    phaseStarted = Date.now();
    const before = previous?.item.values ?? HEADERS.map(() => '');
    const after = action === 'delete' ? HEADERS.map(() => '') : values;
    const spreadsheet = tab ? tab.getParent() : SpreadsheetApp.openById(spreadsheetId);
    requests.push(...auditRequests_(spreadsheet, email, action, before, after));
    timings.auditPrepareMs = Date.now() - phaseStarted;

    phaseStarted = Date.now();
    const response = Sheets.Spreadsheets.batchUpdate({
      requests,
      ...(action === 'delete' ? {} : {
        includeSpreadsheetInResponse: true,
        responseRanges: [inventoryRange_(rowNumber, rowNumber)],
        responseIncludeGridData: true
      })
    }, spreadsheetId, {
      fields: 'updatedSpreadsheet(sheets(properties(sheetId),data(startRow,rowData(values(userEnteredValue,formattedValue))))'
        + ')'
    });
    timings.writeMs = Date.now() - phaseStarted;
    outcome = 'saved';

    if (action === 'delete') {
      timings.totalMs = Date.now() - started;
      return { deletedId: String(rowNumber), timings };
    }
    const saved = inventoryRowFromResponse_(response.updatedSpreadsheet, rowNumber);
    if (!saved) {
      // The write succeeded. Avoid prompting a retry if Google omits the row from its response.
      timings.totalMs = Date.now() - started;
      return { refreshNeeded: true, timings };
    }
    timings.totalMs = Date.now() - started;
    return { item: saved.item, timings };
  } finally {
    lock?.releaseLock();
    console.info(JSON.stringify({
      event: 'inventory-save-timing', strategy: 'single-row',
      action: ['add', 'edit', 'delete'].includes(action) ? action : 'invalid',
      outcome, ...timings, totalMs: Date.now() - started
    }));
  }
}

function auditRequests_(spreadsheet, email, action, before, after) {
  const columns = ['Timestamp (Jakarta)', 'Account', 'Action', 'No Barang', 'Ket', 'Changed Fields', 'Event ID',
    ...HEADERS.flatMap(header => ['Before ' + header, 'After ' + header])];
  const changed = HEADERS.filter((_, index) => before[index] !== after[index]);
  const item = action === 'delete' ? before : after;
  const entry = [
    Utilities.formatDate(new Date(), 'Asia/Jakarta', 'yyyy-MM-dd HH:mm:ss'),
    email, action, item[1], item[3], changed.join(', '), Utilities.getUuid(),
    ...HEADERS.flatMap((_, index) => before[index] === after[index] ? ['', ''] : [before[index], after[index]])
  ];
  const log = spreadsheet.getSheetByName(AUDIT_TAB);
  const requests = [];
  let sheetId = log?.getSheetId();
  if (!log) {
    const usedIds = new Set(spreadsheet.getSheets().map(sheet => sheet.getSheetId()));
    sheetId = 1;
    while (usedIds.has(sheetId)) sheetId++;
    requests.push({ addSheet: { properties: { sheetId, title: AUDIT_TAB, gridProperties: { frozenRowCount: 1 } } } });
  }
  const empty = !log || log.getLastRow() === 0;
  if (!empty) {
    const header = log.getRange(1, 1, 1, columns.length).getDisplayValues()[0];
    if (!columns.every((column, index) => header[index] === column)) {
      throw new Error('Header Audit Log tidak sesuai. Perubahan belum disimpan.');
    }
  }
  const rows = empty ? [columns, entry] : [entry];
  requests.push({ appendCells: {
    sheetId,
    rows: rows.map(row => ({ values: row.map(value => ({ userEnteredValue: { stringValue: value } })) })),
    fields: 'userEnteredValue'
  } });
  return requests;
}

function inventoryId_() {
  const id = PropertiesService.getScriptProperties().getProperty('INVENTORY_SHEET_ID');
  if (!id) throw new Error('ID spreadsheet inventaris belum dikonfigurasi.');
  return id;
}

function requireInventoryEditor_() {
  const file = Drive.Files.get(inventoryId_(), { fields: 'capabilities(canEdit)', supportsAllDrives: true });
  if (file.capabilities?.canEdit !== true) {
    throw new Error('Akun Google ini tidak memiliki izin edit inventaris.');
  }
}

function inventoryTab_() {
  const tab = SpreadsheetApp.openById(inventoryId_()).getSheetByName(INVENTORY_TAB);
  if (!tab || tab.getSheetId() !== INVENTORY_TAB_ID) throw new Error('Tab inventaris tidak ditemukan.');
  return tab;
}

function inventoryRange_(first, last) {
  return "'" + INVENTORY_TAB + "'!A" + first + ':F' + last;
}

function readInventory_() {
  const tab = inventoryTab_();
  const last = Math.max(2, tab.getLastRow());
  const data = Sheets.Spreadsheets.get(inventoryId_(), {
    ranges: [inventoryRange_(2, last)],
    fields: 'sheets(data(rowData(values(userEnteredValue,formattedValue)))' + ')'
  }).sheets[0].data[0].rowData || [];
  if (!HEADERS.every((header, index) => data[0]?.values?.[index]?.formattedValue === header)) {
    throw new Error('Header inventaris tidak sesuai.');
  }
  return data.slice(1).flatMap((row, index) => {
    const parsed = inventoryRow_(row, index + 3);
    return parsed ? [parsed.item] : [];
  });
}

function readInventoryRow_(spreadsheetId, rowNumber) {
  const response = Sheets.Spreadsheets.get(spreadsheetId, {
    ranges: [inventoryRange_(rowNumber, rowNumber)],
    fields: 'sheets(properties(sheetId),data(startRow,rowData(values(userEnteredValue,formattedValue))))'
  });
  return inventoryRowFromResponse_(response, rowNumber);
}

function inventoryRowFromResponse_(response, rowNumber) {
  const sheet = response?.sheets?.find(candidate => (candidate.properties?.sheetId ?? 0) === INVENTORY_TAB_ID);
  const grid = sheet?.data?.find(data => (data.startRow ?? 0) === rowNumber - 1);
  return inventoryRow_(grid?.rowData?.[0], rowNumber);
}

function inventoryRow_(row, rowNumber) {
  const values = HEADERS.map((_, index) => row?.values?.[index]?.formattedValue ?? '');
  if (!values.some(value => value.trim())) return undefined;
  const cells = HEADERS.map((_, index) => {
    const entered = row?.values?.[index]?.userEnteredValue;
    return entered ? { userEnteredValue: entered } : {};
  });
  const version = Utilities.base64EncodeWebSafe(Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256, JSON.stringify([rowNumber, values, cells])));
  return { item: { id: String(rowNumber), values, version }, cells };
}
