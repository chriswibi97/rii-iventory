const INVENTORY_TAB = 'DB LACI YAMAHA';
const INVENTORY_TAB_ID = 0;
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
  const snapshot = readInventory_();
  return { rows: snapshot.rows, version: snapshot.version };
}

function updateSheetInventory(change) {
  requireInventoryEditor_();
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const snapshot = readInventory_();
    if (!change || change.version !== snapshot.version) {
      throw new Error('Inventaris telah berubah. Muat ulang halaman sebelum menyimpan lagi.');
    }
    const row = snapshot.rows.find(item => item.id === change.id);
    if (change.action !== 'add' && !row) throw new Error('Barang tidak ditemukan.');
    const tab = snapshot.tab;
    const rowNumber = row ? Number(row.id) : tab.getLastRow() + 1;
    const values = change.values;
    let cells;
    if (change.action === 'delete') {
      cells = HEADERS.map(() => ({}));
    } else {
      if (!['add', 'edit'].includes(change.action) || !Array.isArray(values) ||
        values.length !== HEADERS.length || values.some(value => typeof value !== 'string' || value.length > 50000) ||
        !values.some(value => value.trim()) || (change.action === 'add' && !values[3].trim())) {
        throw new Error('Data barang tidak valid.');
      }
      cells = values.map((value, index) => {
        // Keep the original cell type and formula when its displayed value did not change.
        if (row && value === row.values[index]) return snapshot.cells[rowNumber - 2]?.[index] || {};
        if (!value) return {};
        const rupiah = index === 5 && /^(?:Rp\s*)?\d+(?:\.\d{3})*$/i.test(value.trim());
        const amount = rupiah ? Number(value.replace(/[^0-9]/g, '')) : NaN;
        return { userEnteredValue: Number.isSafeInteger(amount) ? { numberValue: amount } : { stringValue: value } };
      });
    }
    const requests = [];
    if (rowNumber > tab.getMaxRows()) {
      requests.push({ appendDimension: { sheetId: INVENTORY_TAB_ID, dimension: 'ROWS', length: rowNumber - tab.getMaxRows() } });
    }
    requests.push({
      updateCells: {
        range: { sheetId: INVENTORY_TAB_ID, startRowIndex: rowNumber - 1, endRowIndex: rowNumber, startColumnIndex: 0, endColumnIndex: HEADERS.length },
        rows: [{ values: cells }],
        fields: 'userEnteredValue'
      }
    });
    Sheets.Spreadsheets.batchUpdate({ requests }, inventoryId_());
    const saved = readInventory_();
    return { rows: saved.rows, version: saved.version, savedId: String(rowNumber) };
  } finally {
    lock.releaseLock();
  }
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

function readInventory_() {
  const tab = SpreadsheetApp.openById(inventoryId_()).getSheetByName(INVENTORY_TAB);
  if (!tab || tab.getSheetId() !== INVENTORY_TAB_ID) throw new Error('Tab inventaris tidak ditemukan.');
  const last = Math.max(2, tab.getLastRow());
  const data = Sheets.Spreadsheets.get(inventoryId_(), {
    ranges: ["'" + INVENTORY_TAB + "'!A2:F" + last],
    fields: 'sheets(data(rowData(values(userEnteredValue,formattedValue)))'
      + ')'
  }).sheets[0].data[0].rowData || [];
  const displayed = data.map(row => HEADERS.map((_, index) => row.values?.[index]?.formattedValue ?? ''));
  if (!HEADERS.every((header, index) => displayed[0]?.[index] === header)) throw new Error('Header inventaris tidak sesuai.');
  const rows = displayed.slice(1).flatMap((values, index) =>
    values.some(value => value.trim()) ? [{ id: String(index + 3), values }] : []);
  const cells = data.map(row => Array.from(row.values || [], cell =>
    cell.userEnteredValue ? { userEnteredValue: cell.userEnteredValue } : {}));
  const version = Utilities.base64EncodeWebSafe(Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256, JSON.stringify({ displayed, cells })));
  return { rows, cells, version, tab };
}
