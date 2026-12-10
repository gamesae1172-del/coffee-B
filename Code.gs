/**
 * Coffee B — Point of Sale Backend API (Google Apps Script)
 * 
 * Cara Setup:
 * 1. Buka Google Sheets baru -> Extensions -> Apps Script.
 * 2. Hapus kode bawaan dan tempel seluruh kode ini ke file Code.gs.
 * 3. Jalankan fungsi `setupSheet` sekali dari toolbar Apps Script (klik Run -> berikan izin akses).
 * 4. Klik Deploy -> New deployment -> pilih Type: Web app.
 * 5. Execute as: "Me" | Who has access: "Anyone".
 * 6. Salin Web App URL yang muncul dan tempel di halaman Pengaturan aplikasi Coffee B POS.
 */

const SHEET_NAMES = {
  MENU: 'Menu',
  PROMO: 'Promo',
  TRANSAKSI: 'Transaksi',
  PENGATURAN: 'Pengaturan',
};

const HEADERS = {
  MENU: ['ID_Menu', 'Nama_Menu', 'Kategori', 'Harga', 'Status_Aktif'],
  PROMO: ['ID_Promo', 'Kode_Promo', 'Nama_Promo', 'Tipe_Diskon', 'Nilai_Diskon', 'Min_Belanja', 'Status_Aktif'],
  TRANSAKSI: [
    'No_Invoice',
    'Tanggal',
    'Jam',
    'Shift',
    'Nama_Kasir',
    'Tipe_Pesanan',
    'Meja_Area',
    'Detail_Item',
    'Total_Qty',
    'Subtotal',
    'Nama_Promo',
    'Nilai_Diskon',
    'Total_Akhir',
    'Metode_Bayar',
    'Uang_Bayar',
    'Kembalian',
  ],
  PENGATURAN: ['Parameter', 'Nilai'],
};

const DEFAULT_MENU_ITEMS = [
  ['MNU-001', 'Kopi Tubruk', 'Coffee', 10000, 'Aktif'],
  ['MNU-002', 'Milk Coffee', 'Coffee', 12000, 'Aktif'],
  ['MNU-003', 'Brown Sugar Coffee B', 'Coffee', 15000, 'Aktif'],
  ['MNU-004', 'Huzelnut Coffee B', 'Coffee', 20000, 'Aktif'],
  ['MNU-005', 'Butterschot Coffee B', 'Coffee', 22000, 'Aktif'],
  ['MNU-006', 'Choklat Huzelnut Coffee B', 'Coffee', 15000, 'Aktif'],
  ['MNU-007', 'Choklat Coffee B', 'Non-Coffee', 12000, 'Aktif'],
  ['MNU-008', 'Matcha Coffee B', 'Non-Coffee', 15000, 'Aktif'],
];

const DEFAULT_SETTINGS = [
  ['Logo_URL', ''],
  ['Owner_PIN', '1234'],
  ['Alamat_Toko', 'Coffee B · Jam Operasional 08.00 - 22.00 WIB'],
  ['Footer_Struk', 'Terima kasih telah berkunjung ke Coffee B!'],
];

function setupSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  const menuSheet = getOrCreateSheet_(ss, SHEET_NAMES.MENU, HEADERS.MENU);
  if (menuSheet.getLastRow() <= 1) {
    menuSheet.getRange(2, 1, DEFAULT_MENU_ITEMS.length, HEADERS.MENU.length).setValues(DEFAULT_MENU_ITEMS);
  }

  getOrCreateSheet_(ss, SHEET_NAMES.PROMO, HEADERS.PROMO);
  getOrCreateSheet_(ss, SHEET_NAMES.TRANSAKSI, HEADERS.TRANSAKSI);

  const settingsSheet = getOrCreateSheet_(ss, SHEET_NAMES.PENGATURAN, HEADERS.PENGATURAN);
  if (settingsSheet.getLastRow() <= 1) {
    settingsSheet.getRange(2, 1, DEFAULT_SETTINGS.length, HEADERS.PENGATURAN.length).setValues(DEFAULT_SETTINGS);
  }

  return {
    status: 'ok',
    message: 'Setup 4 tab Coffee B berhasil dijalankan.',
  };
}

function getOrCreateSheet_(ss, name, headers) {
  let sheet = ss.getSheetByName(name);
  if (!sheet) {
    sheet = ss.insertSheet(name);
  }
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
    const headerRange = sheet.getRange(1, 1, 1, headers.length);
    headerRange.setBackground('#2C1E16');
    headerRange.setFontColor('#F7F1E5');
    headerRange.setFontWeight('bold');
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function ensureAllSheets_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const required = [SHEET_NAMES.MENU, SHEET_NAMES.PROMO, SHEET_NAMES.TRANSAKSI, SHEET_NAMES.PENGATURAN];
  const missing = required.some((name) => !ss.getSheetByName(name));
  if (missing) {
    setupSheet();
  }
}

function doGet(e) {
  try {
    ensureAllSheets_();
    const action = (e && e.parameter && e.parameter.action) || 'getAll';

    if (action === 'ping') {
      return jsonResponse_({
        status: 'ok',
        message: 'Terhubung ke Google Sheets Coffee B.',
        timestamp: new Date().toISOString(),
      });
    }

    if (action === 'setup') {
      setupSheet();
    }

    return jsonResponse_({
      status: 'ok',
      data: getAllData_(),
    });
  } catch (err) {
    return jsonResponse_({
      status: 'error',
      message: err && err.message ? err.message : String(err),
    });
  }
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(15000);
    ensureAllSheets_();

    const rawBody = e && e.postData && e.postData.contents ? e.postData.contents : '{}';
    const payload = JSON.parse(rawBody);
    const action = payload.action;

    if (action === 'setup') {
      setupSheet();
      SpreadsheetApp.flush();
      return jsonResponse_({ status: 'ok', data: getAllData_() });
    }

    if (action === 'saveMenu') {
      const saved = upsertMenu_(payload.item || {});
      SpreadsheetApp.flush();
      return jsonResponse_({ status: 'ok', item: saved });
    }

    if (action === 'toggleMenuStatus') {
      const updated = toggleMenuStatus_(payload.id, payload.status);
      SpreadsheetApp.flush();
      return jsonResponse_({ status: 'ok', item: updated });
    }

    if (action === 'deleteMenu') {
      deleteById_(SHEET_NAMES.MENU, payload.id);
      SpreadsheetApp.flush();
      return jsonResponse_({ status: 'ok', id: payload.id });
    }

    if (action === 'savePromo') {
      const saved = upsertPromo_(payload.item || {});
      SpreadsheetApp.flush();
      return jsonResponse_({ status: 'ok', item: saved });
    }

    if (action === 'togglePromoStatus') {
      const updated = togglePromoStatus_(payload.id, payload.status);
      SpreadsheetApp.flush();
      return jsonResponse_({ status: 'ok', item: updated });
    }

    if (action === 'deletePromo') {
      deleteById_(SHEET_NAMES.PROMO, payload.id);
      SpreadsheetApp.flush();
      return jsonResponse_({ status: 'ok', id: payload.id });
    }

    if (action === 'addTransaction') {
      const tx = appendTransaction_(payload.transaction || {});
      SpreadsheetApp.flush();
      return jsonResponse_({ status: 'ok', transaction: tx });
    }

    if (action === 'saveSettings') {
      saveSettings_(payload.settings || {});
      SpreadsheetApp.flush();
      return jsonResponse_({ status: 'ok', settings: getSettingsMap_() });
    }

    if (action === 'syncPushAll') {
      syncPushAll_(payload);
      SpreadsheetApp.flush();
      return jsonResponse_({ status: 'ok', data: getAllData_() });
    }

    return jsonResponse_({ status: 'error', message: 'Action tidak dikenali: ' + action });
  } catch (err) {
    return jsonResponse_({
      status: 'error',
      message: err && err.message ? err.message : String(err),
    });
  } finally {
    try {
      lock.releaseLock();
    } catch (_) {}
  }
}

function getAllData_() {
  return {
    menu: readMenu_(),
    promo: readPromo_(),
    transaksi: readTransaksi_(),
    pengaturan: getSettingsMap_(),
  };
}

function readMenu_() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.MENU);
  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];
  return values.slice(1).filter((r) => r[0] || r[1]).map((r) => ({
    ID_Menu: String(r[0] || '').trim(),
    Nama_Menu: String(r[1] || ''),
    Kategori: String(r[2] || 'Coffee'),
    Harga: Number(r[3] || 0),
    Status_Aktif: String(r[4] || 'Aktif') === 'Habis' ? 'Habis' : 'Aktif',
  }));
}

function readPromo_() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.PROMO);
  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];
  return values.slice(1).filter((r) => r[0] || r[1]).map((r) => ({
    ID_Promo: String(r[0] || '').trim(),
    Kode_Promo: String(r[1] || ''),
    Nama_Promo: String(r[2] || ''),
    Tipe_Diskon: String(r[3] || 'Nominal'),
    Nilai_Diskon: Number(r[4] || 0),
    Min_Belanja: Number(r[5] || 0),
    Status_Aktif: String(r[6] || 'Aktif') === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
  }));
}

function readTransaksi_() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.TRANSAKSI);
  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];
  const tz = Session.getScriptTimeZone() || 'Asia/Jakarta';

  return values.slice(1).filter((r) => r[0]).map((r) => {
    const rawTanggal = r[1];
    const rawJam = r[2];
    const tanggal =
      rawTanggal instanceof Date
        ? Utilities.formatDate(rawTanggal, tz, 'yyyy-MM-dd')
        : String(rawTanggal || '').replace(/^'/, '');
    const jam =
      rawJam instanceof Date
        ? Utilities.formatDate(rawJam, tz, 'HH:mm')
        : String(rawJam || '').replace(/^'/, '');

    return {
      No_Invoice: String(r[0] || ''),
      Tanggal: tanggal,
      Jam: jam,
      Shift: String(r[3] || ''),
      Nama_Kasir: String(r[4] || ''),
      Tipe_Pesanan: String(r[5] || 'Dine-In'),
      Meja_Area: String(r[6] || ''),
      Detail_Item: String(r[7] || ''),
      Total_Qty: Number(r[8] || 0),
      Subtotal: Number(r[9] || 0),
      Nama_Promo: String(r[10] || '-'),
      Nilai_Diskon: Number(r[11] || 0),
      Total_Akhir: Number(r[12] || 0),
      Metode_Bayar: String(r[13] || 'Tunai'),
      Uang_Bayar: Number(r[14] || 0),
      Kembalian: Number(r[15] || 0),
    };
  });
}

function getSettingsMap_() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.PENGATURAN);
  const values = sheet.getDataRange().getValues();
  const map = {};
  for (let i = 1; i < values.length; i++) {
    const key = String(values[i][0] || '').trim();
    if (key) {
      map[key] = String(values[i][1] || '');
    }
  }
  return map;
}

function upsertMenu_(item) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.MENU);
  const values = sheet.getDataRange().getValues();
  const id = item.ID_Menu ? String(item.ID_Menu).trim() : 'MNU-' + Utilities.getUuid().slice(0, 6).toUpperCase();
  const row = [
    id,
    String(item.Nama_Menu || ''),
    String(item.Kategori || 'Coffee'),
    Number(item.Harga || 0),
    item.Status_Aktif === 'Habis' ? 'Habis' : 'Aktif',
  ];

  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0] || '').trim() === id) {
      const targetRange = sheet.getRange(i + 1, 1, 1, row.length);
      sheet.getRange(i + 1, 1, 1, 3).setNumberFormat('@');
      targetRange.setValues([row]);
      return {
        ID_Menu: row[0],
        Nama_Menu: row[1],
        Kategori: row[2],
        Harga: row[3],
        Status_Aktif: row[4],
      };
    }
  }

  const nextRow = sheet.getLastRow() + 1;
  sheet.getRange(nextRow, 1, 1, 3).setNumberFormat('@');
  sheet.getRange(nextRow, 1, 1, row.length).setValues([row]);
  return {
    ID_Menu: row[0],
    Nama_Menu: row[1],
    Kategori: row[2],
    Harga: row[3],
    Status_Aktif: row[4],
  };
}

function toggleMenuStatus_(id, status) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.MENU);
  const values = sheet.getDataRange().getValues();
  const targetId = String(id || '').trim();
  const nextStatus = status === 'Habis' ? 'Habis' : 'Aktif';
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0] || '').trim() === targetId) {
      sheet.getRange(i + 1, 5).setValue(nextStatus);
      return {
        ID_Menu: String(values[i][0]).trim(),
        Nama_Menu: String(values[i][1]),
        Kategori: String(values[i][2]),
        Harga: Number(values[i][3]),
        Status_Aktif: nextStatus,
      };
    }
  }
  throw new Error('Menu tidak ditemukan: ' + id);
}

function upsertPromo_(item) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.PROMO);
  const values = sheet.getDataRange().getValues();
  const id = item.ID_Promo ? String(item.ID_Promo).trim() : 'PRM-' + Utilities.getUuid().slice(0, 6).toUpperCase();
  const row = [
    id,
    String(item.Kode_Promo || '').toUpperCase(),
    String(item.Nama_Promo || ''),
    item.Tipe_Diskon === 'Persentase' ? 'Persentase' : 'Nominal',
    Number(item.Nilai_Diskon || 0),
    Number(item.Min_Belanja || 0),
    item.Status_Aktif === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
  ];

  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0] || '').trim() === id) {
      const targetRange = sheet.getRange(i + 1, 1, 1, row.length);
      sheet.getRange(i + 1, 1, 1, 3).setNumberFormat('@');
      targetRange.setValues([row]);
      return {
        ID_Promo: row[0],
        Kode_Promo: row[1],
        Nama_Promo: row[2],
        Tipe_Diskon: row[3],
        Nilai_Diskon: row[4],
        Min_Belanja: row[5],
        Status_Aktif: row[6],
      };
    }
  }

  const nextRow = sheet.getLastRow() + 1;
  sheet.getRange(nextRow, 1, 1, 3).setNumberFormat('@');
  sheet.getRange(nextRow, 1, 1, row.length).setValues([row]);
  return {
    ID_Promo: row[0],
    Kode_Promo: row[1],
    Nama_Promo: row[2],
    Tipe_Diskon: row[3],
    Nilai_Diskon: row[4],
    Min_Belanja: row[5],
    Status_Aktif: row[6],
  };
}

function togglePromoStatus_(id, status) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.PROMO);
  const values = sheet.getDataRange().getValues();
  const targetId = String(id || '').trim();
  const nextStatus = status === 'Nonaktif' ? 'Nonaktif' : 'Aktif';
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0] || '').trim() === targetId) {
      sheet.getRange(i + 1, 7).setValue(nextStatus);
      return {
        ID_Promo: String(values[i][0]).trim(),
        Kode_Promo: String(values[i][1]),
        Nama_Promo: String(values[i][2]),
        Tipe_Diskon: String(values[i][3]),
        Nilai_Diskon: Number(values[i][4]),
        Min_Belanja: Number(values[i][5]),
        Status_Aktif: nextStatus,
      };
    }
  }
  throw new Error('Promo tidak ditemukan: ' + id);
}

function deleteById_(sheetName, id) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  const values = sheet.getDataRange().getValues();
  const targetId = String(id || '').trim();
  for (let i = values.length - 1; i >= 1; i--) {
    if (String(values[i][0] || '').trim() === targetId) {
      sheet.deleteRow(i + 1);
      return true;
    }
  }
  return false;
}

function appendTransaction_(tx) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.TRANSAKSI);
  const values = sheet.getDataRange().getValues();
  const invoice = String(tx.No_Invoice || '');

  // Idempotent guard: prevent duplicate invoice if offline sync retries
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0]) === invoice) {
      return tx;
    }
  }

  const nextRow = sheet.getLastRow() + 1;
  const row = [
    invoice,
    String(tx.Tanggal || ''),
    String(tx.Jam || ''),
    String(tx.Shift || ''),
    String(tx.Nama_Kasir || ''),
    String(tx.Tipe_Pesanan || ''),
    String(tx.Meja_Area || ''),
    String(tx.Detail_Item || ''),
    Number(tx.Total_Qty || 0),
    Number(tx.Subtotal || 0),
    String(tx.Nama_Promo || '-'),
    Number(tx.Nilai_Diskon || 0),
    Number(tx.Total_Akhir || 0),
    String(tx.Metode_Bayar || 'Tunai'),
    Number(tx.Uang_Bayar || 0),
    Number(tx.Kembalian || 0),
  ];

  const range = sheet.getRange(nextRow, 1, 1, row.length);
  sheet.getRange(nextRow, 2, 1, 2).setNumberFormat('@');
  range.setValues([row]);
  return tx;
}

function saveSettings_(settings) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.PENGATURAN);
  const values = sheet.getDataRange().getValues();
  const rowMap = {};
  for (let i = 1; i < values.length; i++) {
    const key = String(values[i][0] || '').trim();
    if (key) rowMap[key] = i + 1;
  }

  Object.keys(settings).forEach((key) => {
    const val = settings[key] === undefined || settings[key] === null ? '' : String(settings[key]);
    if (rowMap[key]) {
      const cell = sheet.getRange(rowMap[key], 2);
      cell.setNumberFormat('@');
      cell.setValue(val);
    } else {
      const nextRow = sheet.getLastRow() + 1;
      sheet.getRange(nextRow, 1, 1, 2).setNumberFormat('@');
      sheet.getRange(nextRow, 1, 1, 2).setValues([[key, val]]);
    }
  });
}

function syncPushAll_(payload) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  if (Array.isArray(payload.menu)) {
    const menuSheet = getOrCreateSheet_(ss, SHEET_NAMES.MENU, HEADERS.MENU);
    const lastRow = menuSheet.getLastRow();
    if (lastRow > 1) {
      menuSheet.getRange(2, 1, lastRow - 1, HEADERS.MENU.length).clearContent();
    }
    if (payload.menu.length > 0) {
      const rows = payload.menu.map((item) => [
        item.ID_Menu ? String(item.ID_Menu).trim() : 'MNU-' + Utilities.getUuid().slice(0, 6).toUpperCase(),
        String(item.Nama_Menu || ''),
        String(item.Kategori || 'Coffee'),
        Number(item.Harga || 0),
        item.Status_Aktif === 'Habis' ? 'Habis' : 'Aktif',
      ]);
      menuSheet.getRange(2, 1, rows.length, 3).setNumberFormat('@');
      menuSheet.getRange(2, 1, rows.length, HEADERS.MENU.length).setValues(rows);
    }
  }

  if (Array.isArray(payload.promo)) {
    const promoSheet = getOrCreateSheet_(ss, SHEET_NAMES.PROMO, HEADERS.PROMO);
    const lastRow = promoSheet.getLastRow();
    if (lastRow > 1) {
      promoSheet.getRange(2, 1, lastRow - 1, HEADERS.PROMO.length).clearContent();
    }
    if (payload.promo.length > 0) {
      const rows = payload.promo.map((item) => [
        item.ID_Promo ? String(item.ID_Promo).trim() : 'PRM-' + Utilities.getUuid().slice(0, 6).toUpperCase(),
        String(item.Kode_Promo || '').toUpperCase(),
        String(item.Nama_Promo || ''),
        item.Tipe_Diskon === 'Persentase' ? 'Persentase' : 'Nominal',
        Number(item.Nilai_Diskon || 0),
        Number(item.Min_Belanja || 0),
        item.Status_Aktif === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
      ]);
      promoSheet.getRange(2, 1, rows.length, 3).setNumberFormat('@');
      promoSheet.getRange(2, 1, rows.length, HEADERS.PROMO.length).setValues(rows);
    }
  }

  if (payload.settings && typeof payload.settings === 'object') {
    saveSettings_(payload.settings);
  }

  if (Array.isArray(payload.transactions)) {
    payload.transactions.forEach((tx) => {
      if (tx && tx.No_Invoice) {
        appendTransaction_(tx);
      }
    });
  }
}

function jsonResponse_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
