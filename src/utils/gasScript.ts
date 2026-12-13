export const GAS_CODE_GS = `/**
 * Coffee B — Point of Sale Backend API (Google Apps Script)
 * 
 * Cara Setup:
 * 1. Buka Google Sheets baru -> Extensions -> Apps Script.
 * 2. Hapus kode bawaan dan tempel seluruh kode ini ke file Code.gs.
 * 3. Jalankan fungsi \`setupSheet\` sekali dari toolbar Apps Script (klik Run -> berikan izin akses).
 * 4. Klik Deploy -> New deployment -> pilih Type: Web app.
 * 5. Execute as: "Me" | Who has access: "Anyone".
 * 6. Salin Web App URL yang muncul dan tempel di halaman Pengaturan aplikasi Coffee B POS.
 */

const SHEET_NAMES = {
  MENU: 'Menu',
  PROMO: 'Promo',
  TRANSAKSI: 'Transaksi',
  PENGATURAN: 'Pengaturan',
  MEMBERS: 'Members',
  PENGELUARAN: 'Pengeluaran',
};

const HEADERS = {
  MENU: ['ID_Menu', 'Nama_Menu', 'Kategori', 'Harga_Jual', 'Status_Aktif', 'HPP', 'Harga_Member'],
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
    'Tipe_Pelanggan',
    'Nama_Member',
    'Jumlah_Cup_Member',
    'Total_Potongan_Member',
    'Total_HPP',
    'Catatan_Reward',
  ],
  PENGATURAN: ['Parameter', 'Nilai'],
  MEMBERS: ['ID_Member', 'Nama_Guru', 'Akumulasi_Cup', 'Total_Reward_Diklaim', 'Status'],
  PENGELUARAN: [
    'ID_Pengeluaran',
    'Tanggal_Waktu',
    'Pencatat_Shift',
    'Kategori',
    'Keterangan',
    'Nominal',
    'Sumber_Dana',
    'Status',
  ],
};

const DEFAULT_MENU_ITEMS = [
  ['MNU-001', 'Kopi Tubruk', 'Coffee', 10000, 'Aktif', 0, 0],
  ['MNU-002', 'Milk Coffee', 'Coffee', 12000, 'Aktif', 0, 0],
  ['MNU-003', 'Brown Sugar Coffee B', 'Coffee', 15000, 'Aktif', 0, 0],
  ['MNU-004', 'Huzelnut Coffee B', 'Coffee', 20000, 'Aktif', 0, 0],
  ['MNU-005', 'Butterschot Coffee B', 'Coffee', 22000, 'Aktif', 0, 0],
  ['MNU-006', 'Choklat Huzelnut Coffee B', 'Coffee', 15000, 'Aktif', 0, 0],
  ['MNU-007', 'Choklat Coffee B', 'Non-Coffee', 12000, 'Aktif', 0, 0],
  ['MNU-008', 'Matcha Coffee B', 'Non-Coffee', 15000, 'Aktif', 0, 0],
];

const DEFAULT_SETTINGS = [
  ['Logo_URL', ''],
  ['Owner_PIN', '1234'],
  ['Alamat_Toko', 'Coffee B · Jam Operasional 08.00 - 22.00 WIB'],
  ['Footer_Struk', 'Terima kasih telah berkunjung ke Coffee B!'],
  ['Modal_Awal_Laci', '0'],
];

function setupSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  const menuSheet = getOrCreateSheet_(ss, SHEET_NAMES.MENU, HEADERS.MENU);
  if (menuSheet.getLastRow() <= 1) {
    menuSheet.getRange(2, 1, DEFAULT_MENU_ITEMS.length, HEADERS.MENU.length).setValues(DEFAULT_MENU_ITEMS);
  }

  getOrCreateSheet_(ss, SHEET_NAMES.PROMO, HEADERS.PROMO);
  getOrCreateSheet_(ss, SHEET_NAMES.TRANSAKSI, HEADERS.TRANSAKSI);
  getOrCreateSheet_(ss, SHEET_NAMES.MEMBERS, HEADERS.MEMBERS);
  getOrCreateSheet_(ss, SHEET_NAMES.PENGELUARAN, HEADERS.PENGELUARAN);

  const settingsSheet = getOrCreateSheet_(ss, SHEET_NAMES.PENGATURAN, HEADERS.PENGATURAN);
  if (settingsSheet.getLastRow() <= 1) {
    settingsSheet.getRange(2, 1, DEFAULT_SETTINGS.length, HEADERS.PENGATURAN.length).setValues(DEFAULT_SETTINGS);
  }

  return {
    status: 'ok',
    message: 'Setup 6 tab Coffee B berhasil dijalankan.',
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
  } else {
    ensureSheetColumns_(sheet, headers);
  }
  return sheet;
}

function ensureSheetColumns_(sheet, headers) {
  const lastCol = sheet.getLastColumn();
  if (lastCol < headers.length) {
    const startCol = lastCol + 1;
    const missingHeaders = headers.slice(lastCol);
    const range = sheet.getRange(1, startCol, 1, missingHeaders.length);
    range.setValues([missingHeaders]);
    range.setBackground('#2C1E16');
    range.setFontColor('#F7F1E5');
    range.setFontWeight('bold');
  }
  if (sheet.getName() === SHEET_NAMES.MENU && lastCol >= 4) {
    const col4Header = String(sheet.getRange(1, 4).getValue() || '').trim();
    if (col4Header === 'Harga') {
      sheet.getRange(1, 4).setValue('Harga_Jual');
    }
  }
}

function parseSheetNum_(val) {
  if (typeof val === 'number') {
    return isNaN(val) ? 0 : val;
  }
  const s = String(val || '').trim();
  if (!s) return 0;
  // Handle formatted IDR strings like "Rp 15.000" or "15,000"
  const digits = s.replace(/[^\d-]/g, '');
  if (!digits) return 0;
  const n = Number(digits);
  return isNaN(n) ? 0 : n;
}

function getMenuColumnMap_(sheet) {
  const lastCol = Math.max(sheet.getLastColumn(), HEADERS.MENU.length);
  const headerRow = sheet.getRange(1, 1, 1, lastCol).getValues()[0] || [];
  const findCol = (names, fallbackIdx) => {
    for (let i = 0; i < headerRow.length; i++) {
      const h = String(headerRow[i] || '').trim().toLowerCase();
      for (let j = 0; j < names.length; j++) {
        if (h === names[j].toLowerCase()) return i;
      }
    }
    return fallbackIdx;
  };
  return {
    id: findCol(['ID_Menu', 'ID'], 0),
    nama: findCol(['Nama_Menu', 'Nama'], 1),
    kategori: findCol(['Kategori'], 2),
    harga: findCol(['Harga_Jual', 'Harga'], 3),
    status: findCol(['Status_Aktif', 'Status'], 4),
    hpp: findCol(['HPP'], 5),
    hargaMember: findCol(['Harga_Member'], 6),
    width: Math.max(
      lastCol,
      HEADERS.MENU.length
    ),
  };
}

function ensureAllSheets_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const specs = [
    [SHEET_NAMES.MENU, HEADERS.MENU],
    [SHEET_NAMES.PROMO, HEADERS.PROMO],
    [SHEET_NAMES.TRANSAKSI, HEADERS.TRANSAKSI],
    [SHEET_NAMES.PENGATURAN, HEADERS.PENGATURAN],
    [SHEET_NAMES.MEMBERS, HEADERS.MEMBERS],
    [SHEET_NAMES.PENGELUARAN, HEADERS.PENGELUARAN],
  ];
  for (let i = 0; i < specs.length; i++) {
    getOrCreateSheet_(ss, specs[i][0], specs[i][1]);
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

    if (action === 'saveMember') {
      const saved = upsertMember_(payload.item || {});
      SpreadsheetApp.flush();
      return jsonResponse_({ status: 'ok', item: saved });
    }

    if (action === 'deleteMember') {
      deleteById_(SHEET_NAMES.MEMBERS, payload.id);
      SpreadsheetApp.flush();
      return jsonResponse_({ status: 'ok', id: payload.id });
    }

    if (action === 'addExpense') {
      const saved = appendExpense_(payload.expense || {});
      SpreadsheetApp.flush();
      return jsonResponse_({ status: 'ok', expense: saved });
    }

    if (action === 'saveExpense') {
      const saved = upsertExpense_(payload.expense || {});
      SpreadsheetApp.flush();
      return jsonResponse_({ status: 'ok', expense: saved });
    }

    if (action === 'deleteExpense') {
      deleteById_(SHEET_NAMES.PENGELUARAN, payload.id);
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
    members: readMembers_(),
    pengeluaran: readExpenses_(),
  };
}

function readMenu_() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.MENU);
  ensureSheetColumns_(sheet, HEADERS.MENU);
  const col = getMenuColumnMap_(sheet);
  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];
  const result = [];
  const seenIds = {};
  for (let i = 1; i < values.length; i++) {
    const r = values[i];
    const rawId = String(r[col.id] || '').trim();
    const rawName = String(r[col.nama] || '').trim();
    if (!rawId && !rawName) continue;
    let id = rawId;
    if (!id) {
      id = 'MNU-ROW-' + (i + 1);
      sheet.getRange(i + 1, col.id + 1).setNumberFormat('@').setValue(id);
    }
    if (seenIds[id]) continue;
    seenIds[id] = true;
    const hargaJual = Math.max(0, parseSheetNum_(r[col.harga]));
    result.push({
      ID_Menu: id,
      Nama_Menu: rawName,
      Kategori: String(r[col.kategori] || 'Coffee').trim() || 'Coffee',
      Harga: hargaJual,
      Harga_Jual: hargaJual,
      Status_Aktif: String(r[col.status] || 'Aktif').trim() === 'Habis' ? 'Habis' : 'Aktif',
      HPP: Math.max(0, parseSheetNum_(r[col.hpp])),
      Harga_Member: Math.max(0, parseSheetNum_(r[col.hargaMember])),
    });
  }
  return result;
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

function readMembers_() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.MEMBERS);
  if (!sheet) return [];
  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];
  return values.slice(1).filter((r) => r[0] || r[1]).map((r) => ({
    ID_Member: String(r[0] || '').trim(),
    Nama_Guru: String(r[1] || '').trim(),
    Akumulasi_Cup: Math.max(0, Number(r[2] || 0)),
    Total_Reward_Diklaim: Math.max(0, Number(r[3] || 0)),
    Status: String(r[4] || 'Aktif') === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
  }));
}

function readExpenses_() {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.PENGELUARAN);
  if (!sheet) return [];
  const values = sheet.getDataRange().getValues();
  if (values.length <= 1) return [];
  const tz = Session.getScriptTimeZone() || 'Asia/Jakarta';

  return values.slice(1).filter((r) => r[0] && String(r[7] || 'Aktif') !== 'Dihapus').map((r) => {
    const rawDt = r[1];
    const tanggalWaktu =
      rawDt instanceof Date
        ? Utilities.formatDate(rawDt, tz, 'yyyy-MM-dd HH:mm')
        : String(rawDt || '').replace(/^'/, '');
    const sumberRaw = String(r[6] || '');
    const sumberDana =
      sumberRaw.indexOf('Owner') >= 0 || sumberRaw.indexOf('Transfer') >= 0 || sumberRaw.indexOf('QRIS') >= 0
        ? 'Dana Owner / Transfer / QRIS'
        : 'Kas Laci (Cash)';

    return {
      ID_Pengeluaran: String(r[0] || '').trim(),
      Tanggal_Waktu: tanggalWaktu,
      Tanggal: tanggalWaktu.slice(0, 10),
      Pencatat_Shift: String(r[2] || ''),
      Kategori: String(r[3] || 'Operasional / Lainnya'),
      Keterangan: String(r[4] || ''),
      Nominal: Math.max(0, Number(r[5] || 0)),
      Sumber_Dana: sumberDana,
      Status: String(r[7] || 'Aktif') === 'Dihapus' ? 'Dihapus' : 'Aktif',
    };
  });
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
      Tipe_Pelanggan: String(r[16] || 'Umum') === 'Member' ? 'Member' : 'Umum',
      Nama_Member: String(r[17] || '-'),
      Jumlah_Cup_Member: Number(r[18] || 0),
      Total_Potongan_Member: Number(r[19] || 0),
      Total_HPP: Number(r[20] || 0),
      Catatan_Reward: String(r[21] || ''),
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
  ensureSheetColumns_(sheet, HEADERS.MENU);
  const col = getMenuColumnMap_(sheet);
  const values = sheet.getDataRange().getValues();
  const id = item.ID_Menu ? String(item.ID_Menu).trim() : 'MNU-' + Utilities.getUuid().slice(0, 6).toUpperCase();
  const nama = String(item.Nama_Menu || '').trim();
  const kategori = String(item.Kategori || 'Coffee').trim() || 'Coffee';
  const hargaJual = Math.max(0, Math.round(parseSheetNum_(item.Harga_Jual !== undefined ? item.Harga_Jual : item.Harga)));
  const statusAktif = item.Status_Aktif === 'Habis' ? 'Habis' : 'Aktif';
  const hpp = Math.max(0, Math.round(parseSheetNum_(item.HPP)));
  const hargaMember = Math.max(0, Math.round(parseSheetNum_(item.Harga_Member)));

  const writeMenuRow = (rowNum, existingRow) => {
    const rowLen = Math.max(col.width, existingRow ? existingRow.length : HEADERS.MENU.length);
    const out = existingRow ? existingRow.slice() : [];
    while (out.length < rowLen) out.push('');
    out[col.id] = id;
    out[col.nama] = nama;
    out[col.kategori] = kategori;
    out[col.harga] = hargaJual;
    out[col.status] = statusAktif;
    out[col.hpp] = hpp;
    out[col.hargaMember] = hargaMember;

    sheet.getRange(rowNum, col.id + 1).setNumberFormat('@');
    sheet.getRange(rowNum, col.nama + 1).setNumberFormat('@');
    sheet.getRange(rowNum, col.kategori + 1).setNumberFormat('@');
    sheet.getRange(rowNum, col.status + 1).setNumberFormat('@');
    sheet.getRange(rowNum, col.harga + 1).setNumberFormat('0');
    sheet.getRange(rowNum, col.hpp + 1).setNumberFormat('0');
    sheet.getRange(rowNum, col.hargaMember + 1).setNumberFormat('0');
    sheet.getRange(rowNum, 1, 1, rowLen).setValues([out]);
  };

  let matchedRowNum = -1;
  for (let i = 1; i < values.length; i++) {
    const rowId = String(values[i][col.id] || '').trim();
    const rowName = String(values[i][col.nama] || '').trim();
    if (rowId === id || (!rowId && nama && rowName.toLowerCase() === nama.toLowerCase())) {
      matchedRowNum = i + 1;
      writeMenuRow(matchedRowNum, values[i]);
      break;
    }
  }

  if (matchedRowNum < 0) {
    const nextRow = sheet.getLastRow() + 1;
    writeMenuRow(nextRow, null);
  }

  return {
    ID_Menu: id,
    Nama_Menu: nama,
    Kategori: kategori,
    Harga: hargaJual,
    Harga_Jual: hargaJual,
    Status_Aktif: statusAktif,
    HPP: hpp,
    Harga_Member: hargaMember,
  };
}

function toggleMenuStatus_(id, status) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.MENU);
  ensureSheetColumns_(sheet, HEADERS.MENU);
  const col = getMenuColumnMap_(sheet);
  const values = sheet.getDataRange().getValues();
  const targetId = String(id || '').trim();
  const nextStatus = status === 'Habis' ? 'Habis' : 'Aktif';
  for (let i = 1; i < values.length; i++) {
    if (String(values[i][col.id] || '').trim() === targetId) {
      sheet.getRange(i + 1, col.status + 1).setNumberFormat('@').setValue(nextStatus);
      const hargaJual = Math.max(0, parseSheetNum_(values[i][col.harga]));
      return {
        ID_Menu: String(values[i][col.id]).trim(),
        Nama_Menu: String(values[i][col.nama] || ''),
        Kategori: String(values[i][col.kategori] || 'Coffee'),
        Harga: hargaJual,
        Harga_Jual: hargaJual,
        Status_Aktif: nextStatus,
        HPP: Math.max(0, parseSheetNum_(values[i][col.hpp])),
        Harga_Member: Math.max(0, parseSheetNum_(values[i][col.hargaMember])),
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

function upsertMember_(item) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.MEMBERS);
  ensureSheetColumns_(sheet, HEADERS.MEMBERS);
  const values = sheet.getDataRange().getValues();
  const id = item.ID_Member ? String(item.ID_Member).trim() : 'MBR-' + Utilities.getUuid().slice(0, 6).toUpperCase();
  const row = [
    id,
    String(item.Nama_Guru || '').trim(),
    Math.max(0, Number(item.Akumulasi_Cup || 0)),
    Math.max(0, Number(item.Total_Reward_Diklaim || 0)),
    item.Status === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
  ];

  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0] || '').trim() === id) {
      sheet.getRange(i + 1, 1, 1, 2).setNumberFormat('@');
      sheet.getRange(i + 1, 1, 1, row.length).setValues([row]);
      return {
        ID_Member: row[0],
        Nama_Guru: row[1],
        Akumulasi_Cup: row[2],
        Total_Reward_Diklaim: row[3],
        Status: row[4],
      };
    }
  }

  const nextRow = sheet.getLastRow() + 1;
  sheet.getRange(nextRow, 1, 1, 2).setNumberFormat('@');
  sheet.getRange(nextRow, 1, 1, row.length).setValues([row]);
  return {
    ID_Member: row[0],
    Nama_Guru: row[1],
    Akumulasi_Cup: row[2],
    Total_Reward_Diklaim: row[3],
    Status: row[4],
  };
}

function appendExpense_(exp) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.PENGELUARAN);
  ensureSheetColumns_(sheet, HEADERS.PENGELUARAN);
  const values = sheet.getDataRange().getValues();
  const id = exp.ID_Pengeluaran ? String(exp.ID_Pengeluaran).trim() : 'EXP-' + Utilities.getUuid().slice(0, 6).toUpperCase();

  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0] || '').trim() === id) {
      return exp;
    }
  }

  const row = [
    id,
    String(exp.Tanggal_Waktu || ''),
    String(exp.Pencatat_Shift || 'Kasir'),
    String(exp.Kategori || 'Operasional / Lainnya'),
    String(exp.Keterangan || ''),
    Math.max(0, Number(exp.Nominal || 0)),
    String(exp.Sumber_Dana || 'Kas Laci (Cash)'),
    exp.Status === 'Dihapus' ? 'Dihapus' : 'Aktif',
  ];

  const nextRow = sheet.getLastRow() + 1;
  sheet.getRange(nextRow, 1, 1, 2).setNumberFormat('@');
  sheet.getRange(nextRow, 1, 1, row.length).setValues([row]);
  return exp;
}

function upsertExpense_(exp) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(SHEET_NAMES.PENGELUARAN);
  ensureSheetColumns_(sheet, HEADERS.PENGELUARAN);
  const values = sheet.getDataRange().getValues();
  const id = exp.ID_Pengeluaran ? String(exp.ID_Pengeluaran).trim() : 'EXP-' + Utilities.getUuid().slice(0, 6).toUpperCase();
  const row = [
    id,
    String(exp.Tanggal_Waktu || ''),
    String(exp.Pencatat_Shift || 'Owner'),
    String(exp.Kategori || 'Operasional / Lainnya'),
    String(exp.Keterangan || ''),
    Math.max(0, Number(exp.Nominal || 0)),
    String(exp.Sumber_Dana || 'Kas Laci (Cash)'),
    exp.Status === 'Dihapus' ? 'Dihapus' : 'Aktif',
  ];

  for (let i = 1; i < values.length; i++) {
    if (String(values[i][0] || '').trim() === id) {
      sheet.getRange(i + 1, 1, 1, 2).setNumberFormat('@');
      sheet.getRange(i + 1, 1, 1, row.length).setValues([row]);
      return exp;
    }
  }

  const nextRow = sheet.getLastRow() + 1;
  sheet.getRange(nextRow, 1, 1, 2).setNumberFormat('@');
  sheet.getRange(nextRow, 1, 1, row.length).setValues([row]);
  return exp;
}

function deleteById_(sheetName, id) {
  const sheet = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(sheetName);
  if (!sheet) return false;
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
  ensureSheetColumns_(sheet, HEADERS.TRANSAKSI);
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
    String(tx.Tipe_Pelanggan || 'Umum'),
    String(tx.Nama_Member || '-'),
    Number(tx.Jumlah_Cup_Member || 0),
    Number(tx.Total_Potongan_Member || 0),
    Number(tx.Total_HPP || 0),
    String(tx.Catatan_Reward || ''),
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
    const lastCol = Math.max(menuSheet.getLastColumn(), HEADERS.MENU.length);
    menuSheet.getRange(1, 1, 1, HEADERS.MENU.length).setValues([HEADERS.MENU]);
    if (lastRow > 1) {
      menuSheet.getRange(2, 1, lastRow - 1, lastCol).clearContent();
    }
    if (payload.menu.length > 0) {
      const rows = payload.menu.map((item) => [
        item.ID_Menu ? String(item.ID_Menu).trim() : 'MNU-' + Utilities.getUuid().slice(0, 6).toUpperCase(),
        String(item.Nama_Menu || ''),
        String(item.Kategori || 'Coffee'),
        Math.max(0, Math.round(parseSheetNum_(item.Harga_Jual !== undefined ? item.Harga_Jual : item.Harga))),
        item.Status_Aktif === 'Habis' ? 'Habis' : 'Aktif',
        Math.max(0, Math.round(parseSheetNum_(item.HPP))),
        Math.max(0, Math.round(parseSheetNum_(item.Harga_Member))),
      ]);
      menuSheet.getRange(2, 1, rows.length, 3).setNumberFormat('@');
      menuSheet.getRange(2, 4, rows.length, 1).setNumberFormat('0');
      menuSheet.getRange(2, 5, rows.length, 1).setNumberFormat('@');
      menuSheet.getRange(2, 6, rows.length, 2).setNumberFormat('0');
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

  if (Array.isArray(payload.members)) {
    const membersSheet = getOrCreateSheet_(ss, SHEET_NAMES.MEMBERS, HEADERS.MEMBERS);
    const lastRow = membersSheet.getLastRow();
    if (lastRow > 1) {
      membersSheet.getRange(2, 1, lastRow - 1, HEADERS.MEMBERS.length).clearContent();
    }
    if (payload.members.length > 0) {
      const rows = payload.members.map((m) => [
        m.ID_Member ? String(m.ID_Member).trim() : 'MBR-' + Utilities.getUuid().slice(0, 6).toUpperCase(),
        String(m.Nama_Guru || '').trim(),
        Math.max(0, Number(m.Akumulasi_Cup || 0)),
        Math.max(0, Number(m.Total_Reward_Diklaim || 0)),
        m.Status === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
      ]);
      membersSheet.getRange(2, 1, rows.length, 2).setNumberFormat('@');
      membersSheet.getRange(2, 1, rows.length, HEADERS.MEMBERS.length).setValues(rows);
    }
  }

  if (Array.isArray(payload.pengeluaran)) {
    const expSheet = getOrCreateSheet_(ss, SHEET_NAMES.PENGELUARAN, HEADERS.PENGELUARAN);
    const lastRow = expSheet.getLastRow();
    if (lastRow > 1) {
      expSheet.getRange(2, 1, lastRow - 1, HEADERS.PENGELUARAN.length).clearContent();
    }
    const activeExp = payload.pengeluaran.filter((e) => e && e.Status !== 'Dihapus');
    if (activeExp.length > 0) {
      const rows = activeExp.map((e) => [
        e.ID_Pengeluaran ? String(e.ID_Pengeluaran).trim() : 'EXP-' + Utilities.getUuid().slice(0, 6).toUpperCase(),
        String(e.Tanggal_Waktu || ''),
        String(e.Pencatat_Shift || 'Owner'),
        String(e.Kategori || 'Operasional / Lainnya'),
        String(e.Keterangan || ''),
        Math.max(0, Number(e.Nominal || 0)),
        String(e.Sumber_Dana || 'Kas Laci (Cash)'),
        'Aktif',
      ]);
      expSheet.getRange(2, 1, rows.length, 2).setNumberFormat('@');
      expSheet.getRange(2, 1, rows.length, HEADERS.PENGELUARAN.length).setValues(rows);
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
`;
