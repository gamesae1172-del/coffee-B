import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response } from 'express';

dotenv.config();

type MenuCategory = 'Coffee' | 'Non-Coffee' | 'Snack';
type MenuStatus = 'Aktif' | 'Habis';
type DiscountType = 'Nominal' | 'Persentase';
type PromoStatus = 'Aktif' | 'Nonaktif';
type AccountId = 'owner' | 'kasir1' | 'kasir2';

interface CashierPermissions {
  kelolaMenuPromo: boolean;
  lihatLaporan: boolean;
  aksesPengaturan: boolean;
  diskonManual: boolean;
  editStruk: boolean;
}

interface AccountProfile {
  id: AccountId;
  label: string;
  nama: string;
  pin: string;
  aktif: boolean;
  permissions: CashierPermissions;
}

type AccountsConfig = Record<AccountId, AccountProfile>;

type MemberStatus = 'Aktif' | 'Nonaktif';
type ExpenseFundSource = 'Kas Laci (Cash)' | 'Dana Owner / Transfer / QRIS';
type ExpenseStatus = 'Aktif' | 'Dihapus';

interface MenuItem {
  ID_Menu: string;
  Nama_Menu: string;
  Kategori: MenuCategory;
  Harga: number;
  Harga_Jual?: number;
  HPP?: number;
  Harga_Member?: number;
  Status_Aktif: MenuStatus;
}

interface MemberItem {
  ID_Member: string;
  Nama_Guru: string;
  Akumulasi_Cup: number;
  Total_Reward_Diklaim: number;
  Status: MemberStatus;
  Total_Transaksi?: number;
  Total_Cup_Terbeli?: number;
  Total_Belanja?: number;
  Total_Diskon_Member?: number;
  Terakhir_Beli?: string;
}

interface ExpenseRecord {
  ID_Pengeluaran: string;
  Tanggal_Waktu: string;
  Tanggal?: string;
  Pencatat_Shift: string;
  Kategori: string;
  Keterangan: string;
  Nominal: number;
  Sumber_Dana: ExpenseFundSource;
  Status: ExpenseStatus;
  syncPending?: boolean;
}

interface PromoItem {
  ID_Promo: string;
  Kode_Promo: string;
  Nama_Promo: string;
  Tipe_Diskon: DiscountType;
  Nilai_Diskon: number;
  Min_Belanja: number;
  Status_Aktif: PromoStatus;
}

interface TransactionRecord {
  No_Invoice: string;
  Tanggal: string;
  Jam: string;
  Shift: string;
  Nama_Kasir: string;
  Tipe_Pesanan: string;
  Meja_Area: string;
  Detail_Item: string;
  Total_Qty: number;
  Subtotal: number;
  Nama_Promo: string;
  Nilai_Diskon: number;
  Total_Akhir: number;
  Metode_Bayar: string;
  Uang_Bayar: number;
  Kembalian: number;
  Tipe_Pelanggan?: 'Umum' | 'Member';
  ID_Member?: string;
  Nama_Member?: string;
  Jumlah_Cup_Member?: number;
  Akumulasi_Cup_Setelah?: number;
  Total_Potongan_Member?: number;
  Total_HPP?: number;
  Catatan_Reward?: string;
  syncPending?: boolean;
}

interface StoreSettings {
  Nama_Toko: string;
  Logo_URL: string;
  Owner_PIN: string;
  Alamat_Toko: string;
  Kontak_Toko: string;
  Header_Struk: string;
  Footer_Struk: string;
  Footer_Baris_2: string;
  Tampilkan_Logo: boolean;
  Tampilkan_Kasir: boolean;
  Tampilkan_Pelanggan: boolean;
  Lebar_Kertas: '58mm' | '80mm';
  Auto_Print_Bluetooth: boolean;
  Modal_Awal_Laci: number;
  accounts: AccountsConfig;
}

interface PendingMasterSync {
  dirtyMenuIds: string[];
  deletedMenuIds: string[];
  dirtyPromoIds: string[];
  deletedPromoIds: string[];
  dirtyMemberIds: string[];
  deletedMemberIds: string[];
  dirtyExpenseIds: string[];
  deletedExpenseIds: string[];
  settingsDirty: boolean;
  forceReplaceAll: boolean;
}

interface ServerState {
  version: number;
  initialized: boolean;
  gasUrl: string;
  menu: MenuItem[];
  promo: PromoItem[];
  transaksi: TransactionRecord[];
  members: MemberItem[];
  pengeluaran: ExpenseRecord[];
  pengaturan: StoreSettings;
  lastSync: string;
  pendingMasterSync: PendingMasterSync;
}

function createEmptyPendingMasterSync(): PendingMasterSync {
  return {
    dirtyMenuIds: [],
    deletedMenuIds: [],
    dirtyPromoIds: [],
    deletedPromoIds: [],
    dirtyMemberIds: [],
    deletedMemberIds: [],
    dirtyExpenseIds: [],
    deletedExpenseIds: [],
    settingsDirty: false,
    forceReplaceAll: false,
  };
}

function normalizePendingMasterSync(raw: unknown): PendingMasterSync {
  const empty = createEmptyPendingMasterSync();
  if (!raw || typeof raw !== 'object') return empty;
  const r = raw as Partial<PendingMasterSync>;
  const strList = (v: unknown) =>
    Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean) : [];
  return {
    dirtyMenuIds: strList(r.dirtyMenuIds),
    deletedMenuIds: strList(r.deletedMenuIds),
    dirtyPromoIds: strList(r.dirtyPromoIds),
    deletedPromoIds: strList(r.deletedPromoIds),
    dirtyMemberIds: strList(r.dirtyMemberIds),
    deletedMemberIds: strList(r.deletedMemberIds),
    dirtyExpenseIds: strList(r.dirtyExpenseIds),
    deletedExpenseIds: strList(r.deletedExpenseIds),
    settingsDirty: Boolean(r.settingsDirty),
    forceReplaceAll: Boolean(r.forceReplaceAll),
  };
}

function hasPendingMasterSync(p: PendingMasterSync): boolean {
  return (
    p.forceReplaceAll ||
    p.settingsDirty ||
    p.dirtyMenuIds.length > 0 ||
    p.deletedMenuIds.length > 0 ||
    p.dirtyPromoIds.length > 0 ||
    p.deletedPromoIds.length > 0 ||
    p.dirtyMemberIds.length > 0 ||
    p.deletedMemberIds.length > 0 ||
    p.dirtyExpenseIds.length > 0 ||
    p.deletedExpenseIds.length > 0
  );
}

function countPendingMasterSync(p: PendingMasterSync): number {
  return (
    p.dirtyMenuIds.length +
    p.deletedMenuIds.length +
    p.dirtyPromoIds.length +
    p.deletedPromoIds.length +
    p.dirtyMemberIds.length +
    p.deletedMemberIds.length +
    p.dirtyExpenseIds.length +
    p.deletedExpenseIds.length +
    (p.settingsDirty ? 1 : 0) +
    (p.forceReplaceAll ? 1 : 0)
  );
}

const DEFAULT_ACCOUNTS: AccountsConfig = {
  owner: {
    id: 'owner',
    label: 'Akun Owner',
    nama: 'Owner Coffee B',
    pin: '1234',
    aktif: true,
    permissions: {
      kelolaMenuPromo: true,
      lihatLaporan: true,
      aksesPengaturan: true,
      diskonManual: true,
      editStruk: true,
    },
  },
  kasir1: {
    id: 'kasir1',
    label: 'Akun Kasir 1',
    nama: 'Kasir 1',
    pin: '1111',
    aktif: true,
    permissions: {
      kelolaMenuPromo: false,
      lihatLaporan: false,
      aksesPengaturan: false,
      diskonManual: true,
      editStruk: true,
    },
  },
  kasir2: {
    id: 'kasir2',
    label: 'Akun Kasir 2',
    nama: 'Kasir 2',
    pin: '2222',
    aktif: true,
    permissions: {
      kelolaMenuPromo: false,
      lihatLaporan: false,
      aksesPengaturan: false,
      diskonManual: true,
      editStruk: true,
    },
  },
};

const DEFAULT_MENU: MenuItem[] = [
  { ID_Menu: 'MNU-001', Nama_Menu: 'Kopi Tubruk', Kategori: 'Coffee', Harga: 10000, Harga_Jual: 10000, HPP: 0, Harga_Member: 0, Status_Aktif: 'Aktif' },
  { ID_Menu: 'MNU-002', Nama_Menu: 'Milk Coffee', Kategori: 'Coffee', Harga: 12000, Harga_Jual: 12000, HPP: 0, Harga_Member: 0, Status_Aktif: 'Aktif' },
  { ID_Menu: 'MNU-003', Nama_Menu: 'Brown Sugar Coffee B', Kategori: 'Coffee', Harga: 15000, Harga_Jual: 15000, HPP: 0, Harga_Member: 0, Status_Aktif: 'Aktif' },
  { ID_Menu: 'MNU-004', Nama_Menu: 'Huzelnut Coffee B', Kategori: 'Coffee', Harga: 20000, Harga_Jual: 20000, HPP: 0, Harga_Member: 0, Status_Aktif: 'Aktif' },
  { ID_Menu: 'MNU-005', Nama_Menu: 'Butterschot Coffee B', Kategori: 'Coffee', Harga: 22000, Harga_Jual: 22000, HPP: 0, Harga_Member: 0, Status_Aktif: 'Aktif' },
  { ID_Menu: 'MNU-006', Nama_Menu: 'Choklat Huzelnut Coffee B', Kategori: 'Coffee', Harga: 15000, Harga_Jual: 15000, HPP: 0, Harga_Member: 0, Status_Aktif: 'Aktif' },
  { ID_Menu: 'MNU-007', Nama_Menu: 'Choklat Coffee B', Kategori: 'Non-Coffee', Harga: 12000, Harga_Jual: 12000, HPP: 0, Harga_Member: 0, Status_Aktif: 'Aktif' },
  { ID_Menu: 'MNU-008', Nama_Menu: 'Matcha Coffee B', Kategori: 'Non-Coffee', Harga: 15000, Harga_Jual: 15000, HPP: 0, Harga_Member: 0, Status_Aktif: 'Aktif' },
];

const DEFAULT_SETTINGS: StoreSettings = {
  Nama_Toko: 'COFFEE B',
  Logo_URL: '',
  Owner_PIN: '1234',
  Alamat_Toko: 'Coffee B · Jam Operasional 08.00 - 22.00 WIB',
  Kontak_Toko: '',
  Header_Struk: '',
  Footer_Struk: 'Terima kasih telah berkunjung ke Coffee B!',
  Footer_Baris_2: '',
  Tampilkan_Logo: true,
  Tampilkan_Kasir: true,
  Tampilkan_Pelanggan: true,
  Lebar_Kertas: '58mm',
  Auto_Print_Bluetooth: false,
  Modal_Awal_Laci: 0,
  accounts: DEFAULT_ACCOUNTS,
};

function parseBooleanValue(val: unknown, fallback: boolean): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    const lower = val.trim().toLowerCase();
    if (lower === 'true') return true;
    if (lower === 'false') return false;
  }
  return fallback;
}

function normalizeAccountsConfig(
  rawAccounts: unknown,
  fallbackOwnerPin: string
): AccountsConfig {
  let parsed: Partial<Record<AccountId, Partial<AccountProfile>>> = {};
  if (typeof rawAccounts === 'string') {
    try {
      parsed = JSON.parse(rawAccounts) as Partial<Record<AccountId, Partial<AccountProfile>>>;
    } catch {
      parsed = {};
    }
  } else if (rawAccounts && typeof rawAccounts === 'object') {
    parsed = rawAccounts as Partial<Record<AccountId, Partial<AccountProfile>>>;
  }

  const normalizeOne = (id: AccountId): AccountProfile => {
    const base = DEFAULT_ACCOUNTS[id];
    const incoming = parsed[id] || {};
    const perms = (incoming.permissions || {}) as Partial<CashierPermissions>;
    const rawPin = String(incoming.pin || '').trim();
    return {
      id,
      label: base.label,
      nama: String(incoming.nama || base.nama).trim() || base.nama,
      pin:
        id === 'owner'
          ? rawPin || fallbackOwnerPin || base.pin
          : rawPin || base.pin,
      aktif: id === 'owner' ? true : parseBooleanValue(incoming.aktif, base.aktif),
      permissions:
        id === 'owner'
          ? { ...base.permissions }
          : {
              kelolaMenuPromo: parseBooleanValue(perms.kelolaMenuPromo, base.permissions.kelolaMenuPromo),
              lihatLaporan: parseBooleanValue(perms.lihatLaporan, base.permissions.lihatLaporan),
              aksesPengaturan: parseBooleanValue(perms.aksesPengaturan, base.permissions.aksesPengaturan),
              diskonManual: parseBooleanValue(perms.diskonManual, base.permissions.diskonManual),
              editStruk: parseBooleanValue(perms.editStruk, base.permissions.editStruk),
            },
    };
  };

  return {
    owner: normalizeOne('owner'),
    kasir1: normalizeOne('kasir1'),
    kasir2: normalizeOne('kasir2'),
  };
}

function normalizeSettings(raw: Record<string, unknown>, base?: StoreSettings): StoreSettings {
  const ref = base || DEFAULT_SETTINGS;
  const ownerPin = String(raw.Owner_PIN ?? ref.Owner_PIN ?? '1234').trim() || '1234';
  const accountsSource = raw.accounts ?? raw.Akun_Config ?? ref.accounts;
  const accounts = normalizeAccountsConfig(accountsSource, ownerPin);
  // Keep Owner_PIN and accounts.owner.pin synchronized
  const syncedOwnerPin = String(raw.Owner_PIN !== undefined ? ownerPin : accounts.owner.pin || ownerPin).trim() || '1234';
  accounts.owner.pin = syncedOwnerPin;

  return {
    Nama_Toko:
      raw.Nama_Toko !== undefined
        ? String(raw.Nama_Toko).trim() || DEFAULT_SETTINGS.Nama_Toko
        : ref.Nama_Toko,
    Logo_URL:
      raw.Logo_URL !== undefined ? String(raw.Logo_URL).trim() : ref.Logo_URL,
    Owner_PIN: syncedOwnerPin,
    Alamat_Toko:
      raw.Alamat_Toko !== undefined
        ? String(raw.Alamat_Toko).trim()
        : ref.Alamat_Toko,
    Kontak_Toko:
      raw.Kontak_Toko !== undefined
        ? String(raw.Kontak_Toko).trim()
        : ref.Kontak_Toko,
    Header_Struk:
      raw.Header_Struk !== undefined
        ? String(raw.Header_Struk).trim()
        : ref.Header_Struk,
    Footer_Struk:
      raw.Footer_Struk !== undefined
        ? String(raw.Footer_Struk).trim()
        : ref.Footer_Struk,
    Footer_Baris_2:
      raw.Footer_Baris_2 !== undefined
        ? String(raw.Footer_Baris_2).trim()
        : ref.Footer_Baris_2,
    Tampilkan_Logo: parseBooleanValue(raw.Tampilkan_Logo, ref.Tampilkan_Logo),
    Tampilkan_Kasir: parseBooleanValue(raw.Tampilkan_Kasir, ref.Tampilkan_Kasir),
    Tampilkan_Pelanggan: parseBooleanValue(raw.Tampilkan_Pelanggan, ref.Tampilkan_Pelanggan),
    Lebar_Kertas: raw.Lebar_Kertas === '80mm' ? '80mm' : ref.Lebar_Kertas === '80mm' && raw.Lebar_Kertas === undefined ? '80mm' : '58mm',
    Auto_Print_Bluetooth: parseBooleanValue(raw.Auto_Print_Bluetooth, ref.Auto_Print_Bluetooth),
    Modal_Awal_Laci:
      raw.Modal_Awal_Laci !== undefined
        ? Math.max(0, Math.round(Number(raw.Modal_Awal_Laci) || 0))
        : ref.Modal_Awal_Laci ?? 0,
    accounts,
  };
}

function serializeSettingsForSheets(s: StoreSettings): Record<string, string> {
  return {
    Nama_Toko: s.Nama_Toko,
    Logo_URL: s.Logo_URL,
    Owner_PIN: s.Owner_PIN,
    Alamat_Toko: s.Alamat_Toko,
    Kontak_Toko: s.Kontak_Toko,
    Header_Struk: s.Header_Struk,
    Footer_Struk: s.Footer_Struk,
    Footer_Baris_2: s.Footer_Baris_2,
    Tampilkan_Logo: String(s.Tampilkan_Logo),
    Tampilkan_Kasir: String(s.Tampilkan_Kasir),
    Tampilkan_Pelanggan: String(s.Tampilkan_Pelanggan),
    Lebar_Kertas: s.Lebar_Kertas,
    Auto_Print_Bluetooth: String(s.Auto_Print_Bluetooth),
    Modal_Awal_Laci: String(Math.max(0, Math.round(Number(s.Modal_Awal_Laci) || 0))),
    Akun_Config: JSON.stringify(s.accounts),
  };
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const STATE_FILE = path.resolve(DATA_DIR, 'coffeeb-state.json');

function ensureSafeStatePath(targetPath: string): string {
  const resolved = path.resolve(targetPath);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error('Invalid state path.');
  }
  return resolved;
}

function loadInitialState(): ServerState {
  try {
    const safePath = ensureSafeStatePath(STATE_FILE);
    if (fs.existsSync(safePath)) {
      const raw = fs.readFileSync(safePath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<ServerState>;
      return {
        version: typeof parsed.version === 'number' ? parsed.version : 1,
        initialized: typeof parsed.initialized === 'boolean' ? parsed.initialized : true,
        gasUrl: typeof parsed.gasUrl === 'string' ? parsed.gasUrl : '',
        menu: Array.isArray(parsed.menu) ? parsed.menu : DEFAULT_MENU,
        promo: Array.isArray(parsed.promo) ? parsed.promo : [],
        transaksi: Array.isArray(parsed.transaksi) ? parsed.transaksi : [],
        members: Array.isArray(parsed.members)
          ? parsed.members.map((m) => normalizeMemberItem(m))
          : [],
        pengeluaran: Array.isArray(parsed.pengeluaran) ? parsed.pengeluaran : [],
        pengaturan: normalizeSettings(
          (parsed.pengaturan as unknown as Record<string, unknown>) || {},
          DEFAULT_SETTINGS
        ),
        lastSync: typeof parsed.lastSync === 'string' ? parsed.lastSync : '',
        pendingMasterSync: normalizePendingMasterSync(parsed.pendingMasterSync),
      };
    }
  } catch {
    // Fallback to clean defaults
  }
  return {
    version: 1,
    initialized: false,
    gasUrl: '',
    menu: [...DEFAULT_MENU],
    promo: [],
    transaksi: [],
    members: [],
    pengeluaran: [],
    pengaturan: normalizeSettings({}, DEFAULT_SETTINGS),
    lastSync: '',
    pendingMasterSync: createEmptyPendingMasterSync(),
  };
}

const SERVER_BOOT_ID = crypto.randomUUID();
let state: ServerState = loadInitialState();
let lastMutationAt = 0;
let mutationSeq = 0;
let lastSheetsPullAt = 0;
let activeMutationCount = 0;
let isSyncingSheets = false;

function recordLocalMutation(): void {
  lastMutationAt = Date.now();
  mutationSeq += 1;
}

function persistState(): void {
  try {
    const safePath = ensureSafeStatePath(STATE_FILE);
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(safePath, JSON.stringify(state), 'utf8');
  } catch {
    // Non-fatal persistence fallback
  }
}

const sseClients = new Set<Response>();

export interface PublicServerState {
  serverBootId: string;
  version: number;
  initialized: boolean;
  gasUrl: string;
  menu: MenuItem[];
  promo: PromoItem[];
  transaksi: TransactionRecord[];
  members: MemberItem[];
  pengeluaran: ExpenseRecord[];
  pengaturan: StoreSettings;
  lastSync: string;
  pendingMasterSyncCount: number;
}

function getPublicState(): PublicServerState {
  return {
    serverBootId: SERVER_BOOT_ID,
    version: state.version,
    initialized: state.initialized,
    gasUrl: state.gasUrl,
    menu: state.menu,
    promo: state.promo,
    transaksi: state.transaksi,
    members: state.members,
    pengeluaran: state.pengeluaran,
    pengaturan: state.pengaturan,
    lastSync: state.lastSync,
    pendingMasterSyncCount: countPendingMasterSync(state.pendingMasterSync),
  };
}

function broadcastState(): void {
  const payload = `event: state\ndata: ${JSON.stringify(getPublicState())}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(payload);
    } catch {
      sseClients.delete(client);
    }
  }
}

function bumpVersionAndBroadcast(): void {
  state.initialized = true;
  state.version += 1;
  persistState();
  broadcastState();
}

function markMenuDirty(id: string): void {
  const cleanId = id.trim();
  if (!cleanId) return;
  state.pendingMasterSync.deletedMenuIds = state.pendingMasterSync.deletedMenuIds.filter(
    (x) => x !== cleanId
  );
  if (!state.pendingMasterSync.dirtyMenuIds.includes(cleanId)) {
    state.pendingMasterSync.dirtyMenuIds.push(cleanId);
  }
}

function markMenuDeleted(id: string): void {
  const cleanId = id.trim();
  if (!cleanId) return;
  state.pendingMasterSync.dirtyMenuIds = state.pendingMasterSync.dirtyMenuIds.filter(
    (x) => x !== cleanId
  );
  if (!state.pendingMasterSync.deletedMenuIds.includes(cleanId)) {
    state.pendingMasterSync.deletedMenuIds.push(cleanId);
  }
}

function markPromoDirty(id: string): void {
  const cleanId = id.trim();
  if (!cleanId) return;
  state.pendingMasterSync.deletedPromoIds = state.pendingMasterSync.deletedPromoIds.filter(
    (x) => x !== cleanId
  );
  if (!state.pendingMasterSync.dirtyPromoIds.includes(cleanId)) {
    state.pendingMasterSync.dirtyPromoIds.push(cleanId);
  }
}

function markPromoDeleted(id: string): void {
  const cleanId = id.trim();
  if (!cleanId) return;
  state.pendingMasterSync.dirtyPromoIds = state.pendingMasterSync.dirtyPromoIds.filter(
    (x) => x !== cleanId
  );
  if (!state.pendingMasterSync.deletedPromoIds.includes(cleanId)) {
    state.pendingMasterSync.deletedPromoIds.push(cleanId);
  }
}

function markMemberDirty(id: string): void {
  const cleanId = id.trim();
  if (!cleanId) return;
  state.pendingMasterSync.deletedMemberIds = state.pendingMasterSync.deletedMemberIds.filter(
    (x) => x !== cleanId
  );
  if (!state.pendingMasterSync.dirtyMemberIds.includes(cleanId)) {
    state.pendingMasterSync.dirtyMemberIds.push(cleanId);
  }
}

function markMemberDeleted(id: string): void {
  const cleanId = id.trim();
  if (!cleanId) return;
  state.pendingMasterSync.dirtyMemberIds = state.pendingMasterSync.dirtyMemberIds.filter(
    (x) => x !== cleanId
  );
  if (!state.pendingMasterSync.deletedMemberIds.includes(cleanId)) {
    state.pendingMasterSync.deletedMemberIds.push(cleanId);
  }
}

function markExpenseDirty(id: string): void {
  const cleanId = id.trim();
  if (!cleanId) return;
  state.pendingMasterSync.deletedExpenseIds = state.pendingMasterSync.deletedExpenseIds.filter(
    (x) => x !== cleanId
  );
  if (!state.pendingMasterSync.dirtyExpenseIds.includes(cleanId)) {
    state.pendingMasterSync.dirtyExpenseIds.push(cleanId);
  }
}

function markExpenseDeleted(id: string): void {
  const cleanId = id.trim();
  if (!cleanId) return;
  state.pendingMasterSync.dirtyExpenseIds = state.pendingMasterSync.dirtyExpenseIds.filter(
    (x) => x !== cleanId
  );
  if (!state.pendingMasterSync.deletedExpenseIds.includes(cleanId)) {
    state.pendingMasterSync.deletedExpenseIds.push(cleanId);
  }
}

function validateGasUrl(rawUrl: string): string {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed) return '';
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Format URL Google Apps Script tidak valid.');
  }
  if (parsed.protocol !== 'https:') {
    throw new Error('URL Google Apps Script wajib menggunakan HTTPS.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('URL tidak boleh mengandung kredensial.');
  }
  const host = parsed.hostname.toLowerCase();
  if (host !== 'script.google.com' && host !== 'script.googleusercontent.com') {
    throw new Error('URL harus berasal dari domain script.google.com.');
  }
  if (!parsed.pathname.includes('/macros/')) {
    throw new Error(
      'URL harus berupa Web App URL (/macros/s/.../exec) dari menu Deploy > Web app, bukan URL editor Apps Script.'
    );
  }
  return parsed.toString();
}

async function safeParseGasResponse<T>(res: globalThis.Response, contextLabel: string): Promise<T> {
  const rawText = await res.text();
  if (!res.ok) {
    if (rawText.includes('The page could not be found') || res.status === 404) {
      throw new Error(
        'URL Web App Google Apps Script tidak ditemukan (404). Pastikan URL diakhiri /exec dan deploy diset ke Anyone.'
      );
    }
    throw new Error(`HTTP ${res.status}: ${contextLabel}.`);
  }
  try {
    return JSON.parse(rawText) as T;
  } catch {
    if (rawText.includes('The page could not be found') || rawText.includes('The page cannot be found')) {
      throw new Error(
        'URL Web App Google Apps Script tidak ditemukan. Pastikan menyalin Web App URL (/exec), bukan URL editor.'
      );
    }
    if (
      rawText.includes('accounts.google.com') ||
      rawText.includes('<!DOCTYPE') ||
      rawText.includes('<html')
    ) {
      throw new Error(
        'Google Apps Script mengembalikan halaman login/HTML, bukan JSON. Pastikan Deploy > Web app diset: Execute as "Me" dan Who has access "Anyone".'
      );
    }
    throw new Error(`Respon Google Apps Script bukan JSON valid (${rawText.slice(0, 80)}).`);
  }
}

function timingSafeMatch(expected: string, actual: string): boolean {
  const bufA = Buffer.from(expected.trim(), 'utf8');
  const bufB = Buffer.from(actual.trim(), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function verifyOwnerPin(providedPin: string): boolean {
  const expected = String(state.pengaturan.accounts.owner.pin || state.pengaturan.Owner_PIN || '1234');
  return timingSafeMatch(expected, String(providedPin || ''));
}

function verifyAccountCredentials(accountId: AccountId, pin: string): AccountProfile | null {
  const account = state.pengaturan.accounts[accountId];
  if (!account || !account.aktif) return null;
  if (!timingSafeMatch(account.pin, pin)) return null;
  return account;
}

function authorizeAction(
  req: Request,
  requiredPermission?: keyof CashierPermissions,
  ownerOnly: boolean = false
): { ok: boolean; isOwner: boolean; message?: string } {
  const ownerPinHeader = String(req.header('x-owner-pin') || '');
  if (ownerPinHeader && verifyOwnerPin(ownerPinHeader)) {
    return { ok: true, isOwner: true };
  }

  const accountIdRaw = String(req.header('x-account-id') || '') as AccountId;
  const accountPinRaw = String(req.header('x-account-pin') || '');
  if (accountIdRaw === 'owner' && verifyOwnerPin(accountPinRaw)) {
    return { ok: true, isOwner: true };
  }

  if (ownerOnly) {
    return { ok: false, isOwner: false, message: 'Aksi ini hanya dapat dilakukan oleh Akun Owner.' };
  }

  if (accountIdRaw === 'kasir1' || accountIdRaw === 'kasir2') {
    const profile = verifyAccountCredentials(accountIdRaw, accountPinRaw);
    if (!profile) {
      return { ok: false, isOwner: false, message: 'Akun kasir nonaktif atau PIN salah.' };
    }
    if (requiredPermission && !profile.permissions[requiredPermission]) {
      return {
        ok: false,
        isOwner: false,
        message: 'Akun ini tidak memiliki hak akses. Hubungi Akun Owner.',
      };
    }
    return { ok: true, isOwner: false };
  }

  return { ok: false, isOwner: false, message: 'PIN Owner atau hak akses tidak valid.' };
}

async function gasGetAll(url: string): Promise<{
  menu: MenuItem[];
  promo: PromoItem[];
  transaksi: TransactionRecord[];
  pengaturan: Record<string, unknown>;
  members?: MemberItem[];
  pengeluaran?: ExpenseRecord[];
}> {
  const validated = validateGasUrl(url);
  if (!validated) {
    throw new Error('URL Google Apps Script belum diisi.');
  }
  const sep = validated.includes('?') ? '&' : '?';
  const endpoint = `${validated}${sep}action=getAll&_t=${Date.now()}`;
  const res = await fetch(endpoint, {
    method: 'GET',
    redirect: 'follow',
    cache: 'no-store',
  });
  const json = await safeParseGasResponse<{
    status?: string;
    message?: string;
    data?: {
      menu?: MenuItem[];
      promo?: PromoItem[];
      transaksi?: TransactionRecord[];
      pengaturan?: Record<string, unknown>;
      members?: MemberItem[];
      pengeluaran?: ExpenseRecord[];
    };
  }>(res, 'Gagal membaca Google Sheets');
  if (json.status === 'error' || !json.data) {
    throw new Error(json.message || 'Respon Google Apps Script tidak valid.');
  }
  return {
    menu: Array.isArray(json.data.menu) ? json.data.menu : [],
    promo: Array.isArray(json.data.promo) ? json.data.promo : [],
    transaksi: Array.isArray(json.data.transaksi) ? json.data.transaksi : [],
    pengaturan: json.data.pengaturan || {},
    members: Array.isArray(json.data.members) ? json.data.members : undefined,
    pengeluaran: Array.isArray(json.data.pengeluaran) ? json.data.pengeluaran : undefined,
  };
}

async function gasPost(url: string, payload: Record<string, unknown>): Promise<Record<string, unknown>> {
  const validated = validateGasUrl(url);
  if (!validated) {
    throw new Error('URL Google Apps Script belum diisi.');
  }
  const res = await fetch(validated, {
    method: 'POST',
    redirect: 'follow',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify(payload),
  });
  const json = await safeParseGasResponse<Record<string, unknown>>(
    res,
    'Gagal mengirim ke Google Sheets'
  );
  if (json.status === 'error') {
    throw new Error(String(json.message || 'Gagal menyimpan ke Google Sheets.'));
  }
  return json;
}

function computeContentFingerprint(s: {
  menu: MenuItem[];
  promo: PromoItem[];
  transaksi: TransactionRecord[];
  members: MemberItem[];
  pengeluaran: ExpenseRecord[];
  pengaturan: StoreSettings;
}): string {
  return JSON.stringify({
    menu: s.menu,
    promo: s.promo,
    transaksi: s.transaksi,
    members: s.members,
    pengeluaran: s.pengeluaran,
    pengaturan: s.pengaturan,
  });
}

async function pushPendingMasterToSheets(targetUrl: string): Promise<boolean> {
  const pending = state.pendingMasterSync;
  if (!hasPendingMasterSync(pending)) return true;

  if (pending.forceReplaceAll) {
    const pendingTxs = state.transaksi
      .filter((t) => t.syncPending)
      .map((t) => {
        const cleanTx = { ...t };
        delete cleanTx.syncPending;
        return cleanTx;
      });
    try {
      await gasPost(targetUrl, {
        action: 'syncPushAll',
        menu: state.menu,
        promo: state.promo,
        members: state.members,
        pengeluaran: state.pengeluaran,
        settings: serializeSettingsForSheets(state.pengaturan),
        transactions: pendingTxs,
      });
      if (pendingTxs.length > 0) {
        const syncedSet = new Set(pendingTxs.map((t) => t.No_Invoice));
        state.transaksi = state.transaksi.map((t) =>
          syncedSet.has(t.No_Invoice) ? { ...t, syncPending: false } : t
        );
      }
      state.pengeluaran = state.pengeluaran.map((e) => ({ ...e, syncPending: false }));
      state.pendingMasterSync = createEmptyPendingMasterSync();
      return true;
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg.includes('Action tidak dikenali')) {
        return false;
      }
      // Older Code.gs deployment without syncPushAll: expand forceReplaceAll into granular ops
      try {
        const remote = await gasGetAll(targetUrl);
        const localMenuIds = new Set(state.menu.map((m) => m.ID_Menu.trim()));
        for (const rm of remote.menu) {
          const rid = rm.ID_Menu.trim();
          if (rid && !localMenuIds.has(rid)) markMenuDeleted(rid);
        }
        for (const lm of state.menu) {
          markMenuDirty(lm.ID_Menu);
        }
        const localPromoIds = new Set(state.promo.map((p) => p.ID_Promo.trim()));
        for (const rp of remote.promo) {
          const rid = rp.ID_Promo.trim();
          if (rid && !localPromoIds.has(rid)) markPromoDeleted(rid);
        }
        for (const lp of state.promo) {
          markPromoDirty(lp.ID_Promo);
        }
        for (const lm of state.members) {
          markMemberDirty(lm.ID_Member);
        }
        for (const le of state.pengeluaran) {
          markExpenseDirty(le.ID_Pengeluaran);
        }
        state.pendingMasterSync.settingsDirty = true;
      } catch {
        return false;
      }
    }
  }

  for (const id of [...state.pendingMasterSync.deletedMenuIds]) {
    try {
      await gasPost(targetUrl, { action: 'deleteMenu', id });
      state.pendingMasterSync.deletedMenuIds = state.pendingMasterSync.deletedMenuIds.filter(
        (x) => x !== id
      );
    } catch {
      return false;
    }
  }

  for (const id of [...state.pendingMasterSync.dirtyMenuIds]) {
    const item = state.menu.find((m) => m.ID_Menu.trim() === id);
    if (!item) {
      state.pendingMasterSync.dirtyMenuIds = state.pendingMasterSync.dirtyMenuIds.filter(
        (x) => x !== id
      );
      continue;
    }
    try {
      await gasPost(targetUrl, { action: 'saveMenu', item });
      state.pendingMasterSync.dirtyMenuIds = state.pendingMasterSync.dirtyMenuIds.filter(
        (x) => x !== id
      );
    } catch {
      return false;
    }
  }

  for (const id of [...state.pendingMasterSync.deletedPromoIds]) {
    try {
      await gasPost(targetUrl, { action: 'deletePromo', id });
      state.pendingMasterSync.deletedPromoIds = state.pendingMasterSync.deletedPromoIds.filter(
        (x) => x !== id
      );
    } catch {
      return false;
    }
  }

  for (const id of [...state.pendingMasterSync.dirtyPromoIds]) {
    const item = state.promo.find((p) => p.ID_Promo.trim() === id);
    if (!item) {
      state.pendingMasterSync.dirtyPromoIds = state.pendingMasterSync.dirtyPromoIds.filter(
        (x) => x !== id
      );
      continue;
    }
    try {
      await gasPost(targetUrl, { action: 'savePromo', item });
      state.pendingMasterSync.dirtyPromoIds = state.pendingMasterSync.dirtyPromoIds.filter(
        (x) => x !== id
      );
    } catch {
      return false;
    }
  }

  for (const id of [...state.pendingMasterSync.deletedMemberIds]) {
    try {
      await gasPost(targetUrl, { action: 'deleteMember', id });
      state.pendingMasterSync.deletedMemberIds = state.pendingMasterSync.deletedMemberIds.filter(
        (x) => x !== id
      );
    } catch {
      return false;
    }
  }

  for (const id of [...state.pendingMasterSync.dirtyMemberIds]) {
    const item = state.members.find((m) => m.ID_Member.trim() === id);
    if (!item) {
      state.pendingMasterSync.dirtyMemberIds = state.pendingMasterSync.dirtyMemberIds.filter(
        (x) => x !== id
      );
      continue;
    }
    try {
      await gasPost(targetUrl, { action: 'saveMember', item });
      state.pendingMasterSync.dirtyMemberIds = state.pendingMasterSync.dirtyMemberIds.filter(
        (x) => x !== id
      );
    } catch {
      return false;
    }
  }

  for (const id of [...state.pendingMasterSync.deletedExpenseIds]) {
    try {
      await gasPost(targetUrl, { action: 'deleteExpense', id });
      state.pendingMasterSync.deletedExpenseIds = state.pendingMasterSync.deletedExpenseIds.filter(
        (x) => x !== id
      );
    } catch {
      return false;
    }
  }

  for (const id of [...state.pendingMasterSync.dirtyExpenseIds]) {
    const expense = state.pengeluaran.find((e) => e.ID_Pengeluaran.trim() === id);
    if (!expense) {
      state.pendingMasterSync.dirtyExpenseIds = state.pendingMasterSync.dirtyExpenseIds.filter(
        (x) => x !== id
      );
      continue;
    }
    try {
      const cleanExp = { ...expense };
      delete cleanExp.syncPending;
      await gasPost(targetUrl, { action: 'saveExpense', expense: cleanExp });
      state.pendingMasterSync.dirtyExpenseIds = state.pendingMasterSync.dirtyExpenseIds.filter(
        (x) => x !== id
      );
      state.pengeluaran = state.pengeluaran.map((e) =>
        e.ID_Pengeluaran.trim() === id ? { ...e, syncPending: false } : e
      );
    } catch {
      return false;
    }
  }

  if (state.pendingMasterSync.settingsDirty) {
    try {
      await gasPost(targetUrl, {
        action: 'saveSettings',
        settings: serializeSettingsForSheets(state.pengaturan),
      });
      state.pendingMasterSync.settingsDirty = false;
    } catch {
      return false;
    }
  }

  state.pendingMasterSync.forceReplaceAll = false;
  return !hasPendingMasterSync(state.pendingMasterSync);
}

async function syncWithGoogleSheets(options?: {
  urlOverride?: string;
  broadcastIfChanged?: boolean;
  forcePullFromSheets?: boolean;
}): Promise<{ syncedPendingCount: number; changed: boolean; masterPushed: boolean }> {
  if (isSyncingSheets) {
    return { syncedPendingCount: 0, changed: false, masterPushed: false };
  }
  const targetUrl = validateGasUrl(options?.urlOverride ?? state.gasUrl);
  if (!targetUrl) {
    throw new Error('URL Google Apps Script belum diatur.');
  }

  isSyncingSheets = true;
  try {
    let syncedPendingCount = 0;
    const pendingTxs = state.transaksi.filter((t) => t.syncPending);
    const syncedInvoices = new Set<string>();
    for (const tx of pendingTxs) {
      try {
        const cleanTx = { ...tx };
        delete cleanTx.syncPending;
        await gasPost(targetUrl, { action: 'addTransaction', transaction: cleanTx });
        syncedInvoices.add(tx.No_Invoice);
        syncedPendingCount += 1;
      } catch {
        break;
      }
    }

    if (syncedInvoices.size > 0) {
      state.transaksi = state.transaksi.map((t) =>
        syncedInvoices.has(t.No_Invoice) ? { ...t, syncPending: false } : t
      );
    }

    const pendingExps = state.pengeluaran.filter((e) => e.syncPending);
    const syncedExpenseIds = new Set<string>();
    for (const exp of pendingExps) {
      try {
        const cleanExp = { ...exp };
        delete cleanExp.syncPending;
        await gasPost(targetUrl, { action: 'addExpense', expense: cleanExp });
        syncedExpenseIds.add(exp.ID_Pengeluaran);
        syncedPendingCount += 1;
      } catch {
        break;
      }
    }

    if (syncedExpenseIds.size > 0) {
      state.pengeluaran = state.pengeluaran.map((e) =>
        syncedExpenseIds.has(e.ID_Pengeluaran) ? { ...e, syncPending: false } : e
      );
    }

    let masterPushed = false;
    if (options?.forcePullFromSheets) {
      state.pendingMasterSync = createEmptyPendingMasterSync();
    } else if (hasPendingMasterSync(state.pendingMasterSync)) {
      const pushedOk = await pushPendingMasterToSheets(targetUrl);
      masterPushed = pushedOk;
      if (!pushedOk) {
        // Never overwrite unpushed Owner edits with stale Google Sheets data
        const urlChanged = state.gasUrl !== targetUrl;
        state.gasUrl = targetUrl;
        state.initialized = true;
        if (urlChanged || syncedInvoices.size > 0 || syncedExpenseIds.size > 0) {
          bumpVersionAndBroadcast();
        } else {
          persistState();
        }
        return { syncedPendingCount, changed: urlChanged, masterPushed: false };
      }
    }

    const seqAtPullStart = mutationSeq;
    const remote = await gasGetAll(targetUrl);

    // CRITICAL: If any mutation occurred while gasGetAll was in flight, NEVER overwrite state with stale remote data!
    if (
      !options?.forcePullFromSheets &&
      (mutationSeq !== seqAtPullStart ||
        activeMutationCount > 0 ||
        hasPendingMasterSync(state.pendingMasterSync))
    ) {
      return { syncedPendingCount, changed: false, masterPushed };
    }

    lastSheetsPullAt = Date.now();
    const nextSettings = normalizeSettings(remote.pengaturan || {}, state.pengaturan);

    // Preserve local HPP/Harga_Member if remote comes from older Code.gs without those columns,
    // and never wipe non-empty local menu catalog if remote.menu is unexpectedly empty unless forced.
    const localMenuMap = new Map(state.menu.map((m) => [m.ID_Menu.trim(), m]));
    const mergedMenu =
      remote.menu.length === 0 && state.menu.length > 0 && !options?.forcePullFromSheets
        ? state.menu
        : remote.menu.map((rm) => {
            const id = String(rm.ID_Menu || '').trim();
            const localMatch = localMenuMap.get(id);
            const rawRec = rm as unknown as Record<string, unknown>;
            const hasHppCol = rawRec.HPP !== undefined;
            const hasMemberCol = rawRec.Harga_Member !== undefined;
            const rawPrice = Math.max(0, Math.round(Number(rm.Harga_Jual ?? rm.Harga ?? 0)));
            const price = rawPrice > 0 ? rawPrice : (localMatch?.Harga_Jual ?? localMatch?.Harga ?? 0);
            return {
              ...rm,
              ID_Menu: id || localMatch?.ID_Menu || `MNU-${Date.now().toString(36).toUpperCase()}`,
              Harga: price,
              Harga_Jual: price,
              HPP: hasHppCol ? Math.max(0, Math.round(Number(rm.HPP || 0))) : (localMatch?.HPP ?? 0),
              Harga_Member: hasMemberCol
                ? Math.max(0, Math.round(Number(rm.Harga_Member || 0)))
                : (localMatch?.Harga_Member ?? 0),
            };
          });

    const stillPendingTx = state.transaksi.filter((t) => t.syncPending);
    const mergedTx = [
      ...stillPendingTx,
      ...remote.transaksi.map((t) => ({ ...t, syncPending: false })),
    ].filter((t, idx, arr) => arr.findIndex((x) => x.No_Invoice === t.No_Invoice) === idx);

    const localMemberById = new Map(
      state.members.map((m) => [m.ID_Member.trim().toLowerCase(), m])
    );
    const localMemberByName = new Map(
      state.members.map((m) => [m.Nama_Guru.trim().toLowerCase(), m])
    );
    const mergedMembers = Array.isArray(remote.members)
      ? remote.members.map((rm) => {
          const norm = normalizeMemberItem(rm);
          const rawRec = rm as unknown as Record<string, unknown>;
          const idLower = norm.ID_Member.trim().toLowerCase();
          const nameLower = norm.Nama_Guru.trim().toLowerCase();
          const localMatch =
            localMemberById.get(idLower) ||
            localMemberByName.get(nameLower);
          const hasExtendedCols = rawRec.Total_Transaksi !== undefined;
          let totalTx = hasExtendedCols
            ? norm.Total_Transaksi ?? 0
            : localMatch?.Total_Transaksi ?? 0;
          let totalCupTerbeli = hasExtendedCols
            ? norm.Total_Cup_Terbeli ?? 0
            : localMatch?.Total_Cup_Terbeli ?? 0;
          let totalBelanja = hasExtendedCols
            ? norm.Total_Belanja ?? 0
            : localMatch?.Total_Belanja ?? 0;
          let totalDiskonMember = hasExtendedCols
            ? norm.Total_Diskon_Member ?? 0
            : localMatch?.Total_Diskon_Member ?? 0;
          let terakhirBeli =
            rawRec.Terakhir_Beli !== undefined
              ? norm.Terakhir_Beli ?? ''
              : localMatch?.Terakhir_Beli ?? '';

          // Reconcile historical member transactions if newly upgraded sheet had 0 cups/stats
          const memberTxs = mergedTx.filter((tx) => {
            if (tx.Tipe_Pelanggan !== 'Member') return false;
            const txId = String(tx.ID_Member || '').trim().toLowerCase();
            const txName = String(tx.Nama_Member || '').trim().toLowerCase();
            return (
              (txId !== '' && txId === idLower) ||
              (txName !== '' && txName !== '-' && txName === nameLower)
            );
          });
          if (memberTxs.length > 0 && totalCupTerbeli === 0 && (norm.Akumulasi_Cup || 0) === 0) {
            totalCupTerbeli = memberTxs.reduce(
              (s, tx) => s + Math.max(0, Number(tx.Jumlah_Cup_Member) || 0),
              0
            );
          }
          if (memberTxs.length > 0 && totalTx === 0) {
            totalTx = memberTxs.length;
            totalBelanja = memberTxs.reduce((s, tx) => s + Math.max(0, Number(tx.Total_Akhir) || 0), 0);
            totalDiskonMember = memberTxs.reduce(
              (s, tx) => s + Math.max(0, Number(tx.Total_Potongan_Member) || 0),
              0
            );
            const sorted = [...memberTxs].sort((a, b) =>
              `${b.Tanggal} ${b.Jam}`.localeCompare(`${a.Tanggal} ${a.Jam}`)
            );
            if (!terakhirBeli && sorted[0]) {
              terakhirBeli = `${sorted[0].Tanggal} ${sorted[0].Jam}`.trim();
            }
          }

          const claimedRewards = Math.max(0, norm.Total_Reward_Diklaim || 0);
          const unifiedTotalCups = Math.max(
            totalCupTerbeli,
            (norm.Akumulasi_Cup || 0) + claimedRewards * 10
          );
          const unifiedStamp = Math.max(
            norm.Akumulasi_Cup || 0,
            Math.max(0, unifiedTotalCups - claimedRewards * 10)
          );

          return {
            ...norm,
            Akumulasi_Cup: unifiedStamp,
            Total_Transaksi: totalTx,
            Total_Cup_Terbeli: unifiedTotalCups,
            Total_Belanja: totalBelanja,
            Total_Diskon_Member: totalDiskonMember,
            Terakhir_Beli: terakhirBeli,
          };
        })
      : state.members;

    const stillPendingExp = state.pengeluaran.filter((e) => e.syncPending);
    const mergedExpenses = Array.isArray(remote.pengeluaran)
      ? [
          ...stillPendingExp,
          ...remote.pengeluaran.map((e) => ({
            ...e,
            Tanggal: e.Tanggal || String(e.Tanggal_Waktu || '').slice(0, 10),
            syncPending: false,
          })),
        ].filter(
          (e, idx, arr) => arr.findIndex((x) => x.ID_Pengeluaran === e.ID_Pengeluaran) === idx
        )
      : state.pengeluaran;

    const prevFingerprint = computeContentFingerprint(state);
    const nextFingerprint = computeContentFingerprint({
      menu: mergedMenu,
      promo: remote.promo,
      transaksi: mergedTx,
      members: mergedMembers,
      pengeluaran: mergedExpenses,
      pengaturan: nextSettings,
    });

    const changed =
      prevFingerprint !== nextFingerprint ||
      state.gasUrl !== targetUrl ||
      masterPushed ||
      !state.initialized;

    state.gasUrl = targetUrl;
    state.initialized = true;
    state.menu = mergedMenu;
    state.promo = remote.promo;
    state.transaksi = mergedTx;
    state.members = mergedMembers;
    state.pengeluaran = mergedExpenses;
    state.pengaturan = nextSettings;
    state.lastSync = new Date().toISOString();

    if (changed) {
      bumpVersionAndBroadcast();
    } else {
      persistState();
    }

    return { syncedPendingCount, changed, masterPushed };
  } finally {
    isSyncingSheets = false;
  }
}

function getWIBNowString(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(new Date());
  const map: Record<string, string> = {};
  for (const p of parts) {
    map[p.type] = p.value;
  }
  const h = String(Number(map.hour === '24' ? '00' : map.hour)).padStart(2, '0');
  return `${map.year}-${map.month}-${map.day} ${h}:${map.minute}`;
}

function normalizeMenuItem(raw: Partial<MenuItem>): MenuItem {
  const category: MenuCategory =
    raw.Kategori === 'Non-Coffee' || raw.Kategori === 'Snack' ? raw.Kategori : 'Coffee';
  const status: MenuStatus = raw.Status_Aktif === 'Habis' ? 'Habis' : 'Aktif';
  const id = String(raw.ID_Menu || '').trim() || `MNU-${Date.now().toString(36).toUpperCase()}`;
  const name = String(raw.Nama_Menu || '').trim();
  const price = Math.max(0, Math.round(Number(raw.Harga_Jual ?? raw.Harga ?? 0)));
  const hpp = Math.max(0, Math.round(Number(raw.HPP || 0)));
  const hargaMember = Math.max(0, Math.round(Number(raw.Harga_Member || 0)));
  if (!name || price <= 0) {
    throw new Error('Nama menu dan harga jual (> 0) wajib diisi.');
  }
  return {
    ID_Menu: id,
    Nama_Menu: name,
    Kategori: category,
    Harga: price,
    Harga_Jual: price,
    HPP: hpp,
    Harga_Member: hargaMember,
    Status_Aktif: status,
  };
}

function normalizePromoItem(raw: Partial<PromoItem>): PromoItem {
  const id = String(raw.ID_Promo || '').trim() || `PRM-${Date.now().toString(36).toUpperCase()}`;
  const code = String(raw.Kode_Promo || '').trim().toUpperCase();
  const name = String(raw.Nama_Promo || '').trim();
  const type: DiscountType = raw.Tipe_Diskon === 'Persentase' ? 'Persentase' : 'Nominal';
  const val = Math.max(0, Math.round(Number(raw.Nilai_Diskon || 0)));
  const minSpend = Math.max(0, Math.round(Number(raw.Min_Belanja || 0)));
  const status: PromoStatus = raw.Status_Aktif === 'Nonaktif' ? 'Nonaktif' : 'Aktif';
  if (!code || !name || val <= 0) {
    throw new Error('Kode promo, nama promo, dan nilai diskon (> 0) wajib diisi.');
  }
  if (type === 'Persentase' && val > 100) {
    throw new Error('Diskon persentase maksimal 100%.');
  }
  return {
    ID_Promo: id,
    Kode_Promo: code,
    Nama_Promo: name,
    Tipe_Diskon: type,
    Nilai_Diskon: val,
    Min_Belanja: minSpend,
    Status_Aktif: status,
  };
}

function normalizeMemberItem(raw: Partial<MemberItem>): MemberItem {
  const id = String(raw.ID_Member || '').trim() || `MBR-${Date.now().toString(36).toUpperCase()}`;
  const nama = String(raw.Nama_Guru || '').trim();
  if (!nama) {
    throw new Error('Nama Guru wajib diisi.');
  }
  const cups = Math.max(0, Math.round(Number(raw.Akumulasi_Cup || 0)));
  const rewards = Math.max(0, Math.round(Number(raw.Total_Reward_Diklaim || 0)));
  const status: MemberStatus = raw.Status === 'Nonaktif' ? 'Nonaktif' : 'Aktif';
  return {
    ID_Member: id,
    Nama_Guru: nama,
    Akumulasi_Cup: cups,
    Total_Reward_Diklaim: rewards,
    Status: status,
    Total_Transaksi: Math.max(0, Math.round(Number(raw.Total_Transaksi || 0))),
    Total_Cup_Terbeli: Math.max(0, Math.round(Number(raw.Total_Cup_Terbeli || 0))),
    Total_Belanja: Math.max(0, Math.round(Number(raw.Total_Belanja || 0))),
    Total_Diskon_Member: Math.max(0, Math.round(Number(raw.Total_Diskon_Member || 0))),
    Terakhir_Beli: String(raw.Terakhir_Beli || '').trim(),
  };
}

function normalizeExpenseRecord(raw: Partial<ExpenseRecord>, defaultRecorder?: string): ExpenseRecord {
  const id =
    String(raw.ID_Pengeluaran || '').trim() || `EXP-${Date.now().toString(36).toUpperCase()}`;
  const dt = String(raw.Tanggal_Waktu || '').trim() || getWIBNowString();
  const kategori = String(raw.Kategori || '').trim();
  const keterangan = String(raw.Keterangan || '').trim();
  const nominal = Math.max(0, Math.round(Number(raw.Nominal || 0)));
  const sumberRaw = String(raw.Sumber_Dana || '').trim();
  if (!kategori) {
    throw new Error('Kategori pengeluaran wajib diisi.');
  }
  if (!keterangan) {
    throw new Error('Keterangan / detail barang wajib diisi.');
  }
  if (nominal <= 0) {
    throw new Error('Nominal uang keluar harus lebih dari Rp 0.');
  }
  if (sumberRaw !== 'Kas Laci (Cash)' && sumberRaw !== 'Dana Owner / Transfer / QRIS') {
    throw new Error('Sumber Dana wajib dipilih (Kas Laci (Cash) atau Dana Owner / Transfer / QRIS).');
  }
  return {
    ID_Pengeluaran: id,
    Tanggal_Waktu: dt,
    Tanggal: dt.slice(0, 10),
    Pencatat_Shift: String(raw.Pencatat_Shift || defaultRecorder || 'Kasir').trim(),
    Kategori: kategori,
    Keterangan: keterangan,
    Nominal: nominal,
    Sumber_Dana: sumberRaw,
    Status: raw.Status === 'Dihapus' ? 'Dihapus' : 'Aktif',
    syncPending: Boolean(raw.syncPending),
  };
}

function normalizeTransaction(raw: Partial<TransactionRecord>): TransactionRecord {
  const invoice = String(raw.No_Invoice || '').trim();
  if (!invoice) {
    throw new Error('Nomor invoice transaksi wajib ada.');
  }
  const tipePelanggan = raw.Tipe_Pelanggan === 'Member' ? 'Member' : 'Umum';
  return {
    No_Invoice: invoice,
    Tanggal: String(raw.Tanggal || ''),
    Jam: String(raw.Jam || ''),
    Shift: String(raw.Shift || ''),
    Nama_Kasir: String(raw.Nama_Kasir || ''),
    Tipe_Pesanan: String(raw.Tipe_Pesanan || 'Dine-In'),
    Meja_Area: String(raw.Meja_Area || '-'),
    Detail_Item: String(raw.Detail_Item || ''),
    Total_Qty: Number(raw.Total_Qty || 0),
    Subtotal: Number(raw.Subtotal || 0),
    Nama_Promo: String(raw.Nama_Promo || '-'),
    Nilai_Diskon: Number(raw.Nilai_Diskon || 0),
    Total_Akhir: Number(raw.Total_Akhir || 0),
    Metode_Bayar: String(raw.Metode_Bayar || 'Tunai'),
    Uang_Bayar: Number(raw.Uang_Bayar || 0),
    Kembalian: Number(raw.Kembalian || 0),
    Tipe_Pelanggan: tipePelanggan,
    ID_Member: raw.ID_Member ? String(raw.ID_Member).trim() : undefined,
    Nama_Member: tipePelanggan === 'Member' ? String(raw.Nama_Member || '-') : '-',
    Jumlah_Cup_Member: Math.max(0, Math.round(Number(raw.Jumlah_Cup_Member || 0))),
    Akumulasi_Cup_Setelah:
      raw.Akumulasi_Cup_Setelah !== undefined
        ? Math.max(0, Math.round(Number(raw.Akumulasi_Cup_Setelah || 0)))
        : undefined,
    Total_Potongan_Member: Math.max(0, Math.round(Number(raw.Total_Potongan_Member || 0))),
    Total_HPP: Math.max(0, Math.round(Number(raw.Total_HPP || 0))),
    Catatan_Reward: String(raw.Catatan_Reward || ''),
    syncPending: Boolean(raw.syncPending),
  };
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/sync/stream', (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    sseClients.add(res);
    res.write(`event: state\ndata: ${JSON.stringify(getPublicState())}\n\n`);

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
        sseClients.delete(res);
      }
    }, 20000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  });

  app.get('/api/pos/state', async (req: Request, res: Response) => {
    const forceRefresh = req.query.refresh === '1' || req.query.refresh === 'true';
    const now = Date.now();
    if (
      forceRefresh &&
      state.gasUrl &&
      !hasPendingMasterSync(state.pendingMasterSync) &&
      !isSyncingSheets &&
      activeMutationCount === 0 &&
      now - lastMutationAt >= 15000 &&
      now - lastSheetsPullAt >= 5000
    ) {
      await syncWithGoogleSheets({ broadcastIfChanged: true }).catch(() => {});
    }
    res.json({ status: 'ok', data: getPublicState() });
  });

  app.post('/api/pos/login', async (req: Request, res: Response) => {
    const body = (req.body || {}) as { accountId?: string; pin?: string };
    const accountId = body.accountId as AccountId;
    if (accountId !== 'owner' && accountId !== 'kasir1' && accountId !== 'kasir2') {
      res.status(400).json({ status: 'error', message: 'Akun tidak valid. Hanya tersedia 3 akun.' });
      return;
    }

    const enteredPin = String(body.pin || '');
    const cachedTarget = state.pengaturan.accounts[accountId];
    const shouldRefreshFromSheets =
      Boolean(state.gasUrl) &&
      !hasPendingMasterSync(state.pendingMasterSync) &&
      !isSyncingSheets &&
      activeMutationCount === 0 &&
      (!timingSafeMatch(cachedTarget.pin, enteredPin) ||
        !cachedTarget.aktif ||
        Date.now() - lastSheetsPullAt > 4000);

    if (shouldRefreshFromSheets) {
      await syncWithGoogleSheets({ broadcastIfChanged: true }).catch(() => {});
    }

    const target = state.pengaturan.accounts[accountId];
    if (!target.aktif) {
      res.status(403).json({
        status: 'error',
        initialized: state.initialized,
        message: `${target.label} sedang dinonaktifkan oleh Owner.`,
      });
      return;
    }
    if (!timingSafeMatch(target.pin, enteredPin)) {
      res.status(401).json({
        status: 'error',
        initialized: state.initialized,
        message: `PIN ${target.label} salah.`,
      });
      return;
    }
    res.json({ status: 'ok', account: target, data: getPublicState() });
  });

  // Connect & sync from Google Sheets (safe for fresh devices / HP login gate / ?gas= link)
  app.post('/api/pos/connect-sheets', async (req: Request, res: Response) => {
    try {
      const rawUrl = String((req.body as { gasUrl?: string })?.gasUrl || '');
      const validated = validateGasUrl(rawUrl);
      if (!validated) {
        res.status(400).json({ status: 'error', message: 'URL Google Apps Script belum diisi.' });
        return;
      }

      if (hasPendingMasterSync(state.pendingMasterSync)) {
        if (state.gasUrl && state.gasUrl !== validated) {
          res.status(409).json({
            status: 'error',
            message: 'Masih ada perubahan Owner yang belum dikirim ke Google Sheets. Masuk sebagai Owner untuk menyinkronkan terlebih dahulu.',
          });
          return;
        }
        await syncWithGoogleSheets({
          urlOverride: validated,
          broadcastIfChanged: true,
        });
        res.json({ status: 'ok', data: getPublicState() });
        return;
      }

      if (state.initialized && state.gasUrl && state.gasUrl !== validated) {
        res.status(403).json({
          status: 'error',
          message: 'Perangkat server ini sudah terhubung ke URL Google Sheets lain. Gunakan Akun Owner untuk mengganti URL di Pengaturan.',
        });
        return;
      }

      await syncWithGoogleSheets({
        urlOverride: validated,
        broadcastIfChanged: true,
        forcePullFromSheets: true,
      });
      res.json({ status: 'ok', data: getPublicState() });
    } catch (err) {
      res.status(502).json({
        status: 'error',
        message: err instanceof Error ? err.message : 'Gagal menghubungkan ke Google Sheets.',
      });
    }
  });

  // Auto-recover authoritative state from Google Sheets ONLY on an uninitialized fresh server
  app.post('/api/pos/bootstrap-sheets', async (req: Request, res: Response) => {
    if (state.initialized || state.gasUrl) {
      res.json({ status: 'ok', bootstrapped: false, data: getPublicState() });
      return;
    }
    try {
      const rawUrl = String((req.body as { gasUrl?: string })?.gasUrl || '');
      const validated = validateGasUrl(rawUrl);
      if (!validated) {
        res.status(400).json({ status: 'error', message: 'URL Google Apps Script kosong.' });
        return;
      }
      await syncWithGoogleSheets({
        urlOverride: validated,
        broadcastIfChanged: true,
        forcePullFromSheets: true,
      });
      res.json({ status: 'ok', bootstrapped: true, data: getPublicState() });
    } catch (err) {
      res.status(502).json({
        status: 'error',
        message: err instanceof Error ? err.message : 'Gagal bootstrap dari Google Sheets.',
      });
    }
  });

  app.post('/api/pos/verify-pin', (req: Request, res: Response) => {
    const pin = String((req.body as { pin?: string })?.pin || '');
    if (!verifyOwnerPin(pin)) {
      res.status(401).json({ status: 'error', message: 'PIN Owner salah. Default PIN adalah 1234.' });
      return;
    }
    res.json({ status: 'ok' });
  });

  app.post('/api/pos/sync', async (_req: Request, res: Response) => {
    if (!state.gasUrl) {
      res.json({
        status: 'ok',
        data: getPublicState(),
        syncedPendingCount: 0,
        sheetsConnected: false,
      });
      return;
    }
    try {
      const result = await syncWithGoogleSheets({ broadcastIfChanged: true });
      res.json({
        status: 'ok',
        data: getPublicState(),
        syncedPendingCount: result.syncedPendingCount,
        sheetsConnected: true,
      });
    } catch (err) {
      res.status(502).json({
        status: 'error',
        message: err instanceof Error ? err.message : 'Gagal menyinkronkan ke Google Sheets.',
      });
    }
  });

  app.post('/api/pos/transaction', async (req: Request, res: Response) => {
    try {
      const body = req.body as { transaction?: Partial<TransactionRecord> };
      const tx = normalizeTransaction(body?.transaction || {});

      const exists = state.transaksi.some((t) => t.No_Invoice === tx.No_Invoice);
      let updatedMember: MemberItem | null = null;
      let memberMatchWarning = '';

      if (!exists) {
        // Atomically update isolated member accumulation on new transaction (case-insensitive & trimmed match)
        if (tx.Tipe_Pelanggan === 'Member') {
          const targetIdLower = String(tx.ID_Member || '').trim().toLowerCase();
          const targetNameLower = String(tx.Nama_Member || '').trim().toLowerCase();
          const targetIdx = state.members.findIndex((m) => {
            const mIdLower = m.ID_Member.trim().toLowerCase();
            const mNameLower = m.Nama_Guru.trim().toLowerCase();
            return (
              (targetIdLower !== '' && mIdLower === targetIdLower) ||
              (targetNameLower !== '' && targetNameLower !== '-' && mNameLower === targetNameLower)
            );
          });

          if (targetIdx >= 0) {
            const current = state.members[targetIdx];
            const paidCups = Math.max(0, Math.round(Number(tx.Jumlah_Cup_Member || 0)));
            const prevClaimed = Math.max(0, current.Total_Reward_Diklaim || 0);
            const prevTotalCups = Math.max(
              current.Total_Cup_Terbeli || 0,
              (current.Akumulasi_Cup || 0) + prevClaimed * 10
            );
            const prevStampBalance = Math.max(
              current.Akumulasi_Cup || 0,
              Math.max(0, prevTotalCups - prevClaimed * 10)
            );
            const combinedCups = prevStampBalance + paidCups;
            const autoRewards = Math.floor(combinedCups / 10);
            const nextCups = combinedCups % 10;
            const nextRewards = prevClaimed + autoRewards;
            const nextTxCount = (current.Total_Transaksi || 0) + 1;
            const nextTotalCups = prevTotalCups + paidCups;
            const nextTotalBelanja =
              (current.Total_Belanja || 0) + Math.max(0, Math.round(Number(tx.Total_Akhir || 0)));
            const nextTotalDiskon =
              (current.Total_Diskon_Member || 0) +
              Math.max(0, Math.round(Number(tx.Total_Potongan_Member || 0)));
            const lastBuy = `${tx.Tanggal} ${tx.Jam}`.trim();

            if (autoRewards > 0 && (!tx.Catatan_Reward || tx.Catatan_Reward.trim() === '')) {
              tx.Catatan_Reward = `Free ${autoRewards} Cup (Otomatis 10 Cup)`;
            }

            updatedMember = {
              ...current,
              Akumulasi_Cup: nextCups,
              Total_Reward_Diklaim: nextRewards,
              Total_Transaksi: nextTxCount,
              Total_Cup_Terbeli: nextTotalCups,
              Total_Belanja: nextTotalBelanja,
              Total_Diskon_Member: nextTotalDiskon,
              Terakhir_Beli: lastBuy || current.Terakhir_Beli || '',
            };
            tx.ID_Member = current.ID_Member;
            tx.Nama_Member = current.Nama_Guru;
            tx.Akumulasi_Cup_Setelah = nextCups;
            state.members = state.members.map((m, i) => (i === targetIdx ? updatedMember! : m));
            markMemberDirty(current.ID_Member);
          } else {
            memberMatchWarning = `Member guru "${tx.Nama_Member || tx.ID_Member || '-'}" tidak ditemukan di database member.`;
          }
        }

        state.transaksi = [{ ...tx, syncPending: Boolean(state.gasUrl) }, ...state.transaksi];
        recordLocalMutation();
        bumpVersionAndBroadcast();
      } else if (tx.Tipe_Pelanggan === 'Member') {
        const targetIdLower = String(tx.ID_Member || '').trim().toLowerCase();
        const targetNameLower = String(tx.Nama_Member || '').trim().toLowerCase();
        const existingMember = state.members.find((m) => {
          const mIdLower = m.ID_Member.trim().toLowerCase();
          const mNameLower = m.Nama_Guru.trim().toLowerCase();
          return (
            (targetIdLower !== '' && mIdLower === targetIdLower) ||
            (targetNameLower !== '' && targetNameLower !== '-' && mNameLower === targetNameLower)
          );
        });
        if (
          existingMember &&
          state.pendingMasterSync.dirtyMemberIds.includes(existingMember.ID_Member.trim())
        ) {
          updatedMember = existingMember;
        }
      }

      let synced = !state.gasUrl && !memberMatchWarning;
      let syncError = memberMatchWarning;
      if (state.gasUrl) {
        activeMutationCount += 1;
        try {
          const cleanTx = { ...tx };
          delete cleanTx.syncPending;
          const gasTxRes = await gasPost(state.gasUrl, {
            action: 'addTransaction',
            transaction: cleanTx,
          });
          state.transaksi = state.transaksi.map((t) =>
            t.No_Invoice === tx.No_Invoice ? { ...t, syncPending: false } : t
          );

          if (updatedMember) {
            const remoteMem = (gasTxRes?.member || null) as Record<string, unknown> | null;
            const alreadySyncedByTx =
              remoteMem &&
              Number(remoteMem.Akumulasi_Cup) === updatedMember.Akumulasi_Cup &&
              Number(remoteMem.Total_Transaksi ?? -1) === (updatedMember.Total_Transaksi ?? 0) &&
              Number(remoteMem.Total_Belanja ?? -1) === (updatedMember.Total_Belanja ?? 0);

            if (!alreadySyncedByTx) {
              const gasMemRes = await gasPost(state.gasUrl, {
                action: 'saveMember',
                item: updatedMember,
              });
              const savedMem = (gasMemRes?.item || null) as Record<string, unknown> | null;
              if (
                savedMem &&
                Number(savedMem.Akumulasi_Cup) !== updatedMember.Akumulasi_Cup
              ) {
                throw new Error(
                  'Data member di Google Sheets tidak cocok setelah penyimpanan.'
                );
              }
            }
            state.pendingMasterSync.dirtyMemberIds =
              state.pendingMasterSync.dirtyMemberIds.filter(
                (x) => x !== updatedMember!.ID_Member.trim()
              );
          }

          state.lastSync = new Date().toISOString();
          synced = !memberMatchWarning;
          bumpVersionAndBroadcast();
        } catch (err) {
          synced = false;
          syncError =
            err instanceof Error
              ? err.message
              : 'Gagal memperbarui transaksi / data member di Google Sheets.';
          persistState();
        } finally {
          activeMutationCount = Math.max(0, activeMutationCount - 1);
        }
      }

      res.json({
        status: 'ok',
        synced,
        syncError: syncError || undefined,
        transaction: tx,
        member: updatedMember,
        data: getPublicState(),
      });
    } catch (err) {
      res.status(400).json({
        status: 'error',
        message: err instanceof Error ? err.message : 'Transaksi tidak valid.',
      });
    }
  });

  // Add-only Expense endpoint (Kasir or Owner can record new expense, never edit/delete)
  app.post('/api/pos/expense', async (req: Request, res: Response) => {
    const authCheck = authorizeAction(req);
    if (!authCheck.ok) {
      res.status(401).json({ status: 'error', message: authCheck.message });
      return;
    }

    try {
      const body = req.body as { expense?: Partial<ExpenseRecord> };
      const rawExp = body?.expense || {};
      const defaultRecorder = authCheck.isOwner ? 'Owner' : 'Kasir';
      const exp = normalizeExpenseRecord(
        {
          ...rawExp,
          Status: 'Aktif',
        },
        defaultRecorder
      );

      if (state.pengeluaran.some((e) => e.ID_Pengeluaran === exp.ID_Pengeluaran)) {
        res.status(409).json({
          status: 'error',
          message: 'Kasir hanya dapat menambah uang keluar baru (tidak dapat mengubah data lama).',
        });
        return;
      }

      const stored: ExpenseRecord = {
        ...exp,
        syncPending: Boolean(state.gasUrl),
      };
      state.pengeluaran = [stored, ...state.pengeluaran];
      recordLocalMutation();
      bumpVersionAndBroadcast();

      let synced = false;
      let syncError = '';
      if (state.gasUrl) {
        activeMutationCount += 1;
        try {
          const cleanExp = { ...stored };
          delete cleanExp.syncPending;
          await gasPost(state.gasUrl, { action: 'addExpense', expense: cleanExp });
          state.pengeluaran = state.pengeluaran.map((e) =>
            e.ID_Pengeluaran === exp.ID_Pengeluaran ? { ...e, syncPending: false } : e
          );
          state.lastSync = new Date().toISOString();
          synced = true;
          bumpVersionAndBroadcast();
        } catch (err) {
          synced = false;
          syncError = err instanceof Error ? err.message : 'Gagal mengirim uang keluar ke Google Sheets.';
        } finally {
          activeMutationCount = Math.max(0, activeMutationCount - 1);
        }
      }

      res.json({
        status: 'ok',
        synced,
        syncError: syncError || undefined,
        expense: stored,
        data: getPublicState(),
      });
    } catch (err) {
      res.status(400).json({
        status: 'error',
        message: err instanceof Error ? err.message : 'Catatan uang keluar tidak valid.',
      });
    }
  });

  app.post('/api/pos/action', async (req: Request, res: Response) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const action = String(body.action || '');

    const isMenuPromoAction =
      action === 'saveMenu' ||
      action === 'toggleMenuStatus' ||
      action === 'deleteMenu' ||
      action === 'savePromo' ||
      action === 'togglePromoStatus' ||
      action === 'deletePromo' ||
      action === 'syncOwnerUpdates';

    const isSettingsAction =
      action === 'saveSettings' ||
      action === 'setGasUrl' ||
      action === 'testAndSync' ||
      action === 'forcePullFromSheets';

    const isOwnerOnlyAction =
      action === 'saveAccounts' ||
      action === 'hydrateState' ||
      action === 'saveMember' ||
      action === 'deleteMember' ||
      action === 'saveExpense' ||
      action === 'deleteExpense';

    const authCheck = authorizeAction(
      req,
      isMenuPromoAction ? 'kelolaMenuPromo' : isSettingsAction ? 'aksesPengaturan' : undefined,
      isOwnerOnlyAction
    );

    if (!authCheck.ok) {
      res.status(401).json({ status: 'error', message: authCheck.message });
      return;
    }

    recordLocalMutation();
    activeMutationCount += 1;

    try {
      if (action === 'saveMenu') {
        const item = normalizeMenuItem((body.item as Partial<MenuItem>) || {});
        const targetId = item.ID_Menu.trim();
        const idx = state.menu.findIndex((m) => m.ID_Menu.trim() === targetId);
        if (idx >= 0) {
          state.menu = state.menu.map((m, i) => (i === idx ? item : m));
        } else {
          state.menu = [...state.menu, item];
        }
        markMenuDirty(targetId);
        bumpVersionAndBroadcast();

        let synced = false;
        let syncError = '';
        if (state.gasUrl) {
          try {
            const gasRes = await gasPost(state.gasUrl, { action: 'saveMenu', item });
            const savedItem = (gasRes?.item || null) as Record<string, unknown> | null;
            const savedPrice = savedItem
              ? Math.round(Number(savedItem.Harga_Jual ?? savedItem.Harga ?? -1))
              : item.Harga;
            const savedName = savedItem
              ? String(savedItem.Nama_Menu ?? item.Nama_Menu).trim()
              : item.Nama_Menu.trim();
            const savedHpp =
              savedItem && savedItem.HPP !== undefined
                ? Math.round(Number(savedItem.HPP || 0))
                : undefined;
            const savedMemberPrice =
              savedItem && savedItem.Harga_Member !== undefined
                ? Math.round(Number(savedItem.Harga_Member || 0))
                : undefined;

            const basicPersisted =
              savedName === item.Nama_Menu.trim() && savedPrice === item.Harga;
            const extendedSupported =
              (item.HPP || 0) === 0 && (item.Harga_Member || 0) === 0
                ? true
                : savedHpp === (item.HPP || 0) &&
                  savedMemberPrice === (item.Harga_Member || 0);

            if (basicPersisted && extendedSupported) {
              state.pendingMasterSync.dirtyMenuIds =
                state.pendingMasterSync.dirtyMenuIds.filter((x) => x !== targetId);
              state.lastSync = new Date().toISOString();
              synced = true;
              bumpVersionAndBroadcast();
            } else {
              // Fallback: try full syncPushAll in case row ID/columns needed full sync,
              // otherwise keep item dirty so stale Google Sheets pull never reverts local edit.
              try {
                await gasPost(state.gasUrl, {
                  action: 'syncPushAll',
                  menu: state.menu,
                });
                state.pendingMasterSync.dirtyMenuIds =
                  state.pendingMasterSync.dirtyMenuIds.filter((x) => x !== targetId);
                state.lastSync = new Date().toISOString();
                synced = true;
                bumpVersionAndBroadcast();
              } catch {
                synced = basicPersisted;
                if (!basicPersisted) {
                  syncError =
                    'Google Sheets belum memperbarui harga/nama menu. Perbarui & Deploy ulang Code.gs Web App Anda.';
                } else if (!extendedSupported) {
                  // Basic name & price persisted on older Code.gs; keep dirtyMenuIds only if needed,
                  // or keep HPP/Harga_Member safely preserved via localMenuMap during pulls.
                  state.pendingMasterSync.dirtyMenuIds =
                    state.pendingMasterSync.dirtyMenuIds.filter((x) => x !== targetId);
                  state.lastSync = new Date().toISOString();
                  bumpVersionAndBroadcast();
                }
              }
            }
          } catch (err) {
            synced = false;
            syncError =
              err instanceof Error ? err.message : 'Gagal mengirim menu ke Google Sheets.';
          }
        }
        res.json({
          status: 'ok',
          synced,
          syncError: syncError || undefined,
          item,
          data: getPublicState(),
        });
        return;
      }

      if (action === 'toggleMenuStatus') {
        const id = String(body.id || '').trim();
        const nextStatus: MenuStatus = body.status === 'Habis' ? 'Habis' : 'Aktif';
        state.menu = state.menu.map((m) =>
          m.ID_Menu.trim() === id ? { ...m, Status_Aktif: nextStatus } : m
        );
        markMenuDirty(id);
        bumpVersionAndBroadcast();

        let synced = false;
        let syncError = '';
        if (state.gasUrl) {
          try {
            await gasPost(state.gasUrl, { action: 'toggleMenuStatus', id, status: nextStatus });
            state.pendingMasterSync.dirtyMenuIds = state.pendingMasterSync.dirtyMenuIds.filter(
              (x) => x !== id
            );
            state.lastSync = new Date().toISOString();
            synced = true;
            bumpVersionAndBroadcast();
          } catch (err) {
            synced = false;
            syncError = err instanceof Error ? err.message : 'Gagal mengubah status menu di Google Sheets.';
          }
        }
        res.json({ status: 'ok', synced, syncError: syncError || undefined, data: getPublicState() });
        return;
      }

      if (action === 'deleteMenu') {
        const id = String(body.id || '').trim();
        state.menu = state.menu.filter((m) => m.ID_Menu.trim() !== id);
        markMenuDeleted(id);
        bumpVersionAndBroadcast();

        let synced = false;
        let syncError = '';
        if (state.gasUrl) {
          try {
            await gasPost(state.gasUrl, { action: 'deleteMenu', id });
            state.pendingMasterSync.deletedMenuIds = state.pendingMasterSync.deletedMenuIds.filter(
              (x) => x !== id
            );
            state.lastSync = new Date().toISOString();
            synced = true;
            bumpVersionAndBroadcast();
          } catch (err) {
            synced = false;
            syncError = err instanceof Error ? err.message : 'Gagal menghapus menu di Google Sheets.';
          }
        }
        res.json({ status: 'ok', synced, syncError: syncError || undefined, data: getPublicState() });
        return;
      }

      if (action === 'savePromo') {
        const item = normalizePromoItem((body.item as Partial<PromoItem>) || {});
        const targetId = item.ID_Promo.trim();
        const idx = state.promo.findIndex((p) => p.ID_Promo.trim() === targetId);
        if (idx >= 0) {
          state.promo = state.promo.map((p, i) => (i === idx ? item : p));
        } else {
          state.promo = [...state.promo, item];
        }
        markPromoDirty(targetId);
        bumpVersionAndBroadcast();

        let synced = false;
        let syncError = '';
        if (state.gasUrl) {
          try {
            await gasPost(state.gasUrl, { action: 'savePromo', item });
            state.pendingMasterSync.dirtyPromoIds = state.pendingMasterSync.dirtyPromoIds.filter(
              (x) => x !== targetId
            );
            state.lastSync = new Date().toISOString();
            synced = true;
            bumpVersionAndBroadcast();
          } catch (err) {
            synced = false;
            syncError = err instanceof Error ? err.message : 'Gagal mengirim promo ke Google Sheets.';
          }
        }
        res.json({ status: 'ok', synced, syncError: syncError || undefined, item, data: getPublicState() });
        return;
      }

      if (action === 'togglePromoStatus') {
        const id = String(body.id || '').trim();
        const nextStatus: PromoStatus = body.status === 'Nonaktif' ? 'Nonaktif' : 'Aktif';
        state.promo = state.promo.map((p) =>
          p.ID_Promo.trim() === id ? { ...p, Status_Aktif: nextStatus } : p
        );
        markPromoDirty(id);
        bumpVersionAndBroadcast();

        let synced = false;
        let syncError = '';
        if (state.gasUrl) {
          try {
            await gasPost(state.gasUrl, { action: 'togglePromoStatus', id, status: nextStatus });
            state.pendingMasterSync.dirtyPromoIds = state.pendingMasterSync.dirtyPromoIds.filter(
              (x) => x !== id
            );
            state.lastSync = new Date().toISOString();
            synced = true;
            bumpVersionAndBroadcast();
          } catch (err) {
            synced = false;
            syncError = err instanceof Error ? err.message : 'Gagal mengubah status promo di Google Sheets.';
          }
        }
        res.json({ status: 'ok', synced, syncError: syncError || undefined, data: getPublicState() });
        return;
      }

      if (action === 'deletePromo') {
        const id = String(body.id || '').trim();
        state.promo = state.promo.filter((p) => p.ID_Promo.trim() !== id);
        markPromoDeleted(id);
        bumpVersionAndBroadcast();

        let synced = false;
        let syncError = '';
        if (state.gasUrl) {
          try {
            await gasPost(state.gasUrl, { action: 'deletePromo', id });
            state.pendingMasterSync.deletedPromoIds = state.pendingMasterSync.deletedPromoIds.filter(
              (x) => x !== id
            );
            state.lastSync = new Date().toISOString();
            synced = true;
            bumpVersionAndBroadcast();
          } catch (err) {
            synced = false;
            syncError = err instanceof Error ? err.message : 'Gagal menghapus promo di Google Sheets.';
          }
        }
        res.json({ status: 'ok', synced, syncError: syncError || undefined, data: getPublicState() });
        return;
      }

      if (action === 'saveSettings') {
        const rawSettings = { ...((body.settings as Record<string, unknown>) || {}) };
        if (!authCheck.isOwner) {
          delete rawSettings.accounts;
          delete rawSettings.Owner_PIN;
        }
        const nextSettings = normalizeSettings(rawSettings, state.pengaturan);
        state.pengaturan = nextSettings;
        state.pendingMasterSync.settingsDirty = true;
        bumpVersionAndBroadcast();

        let synced = false;
        let syncError = '';
        if (state.gasUrl) {
          try {
            await gasPost(state.gasUrl, {
              action: 'saveSettings',
              settings: serializeSettingsForSheets(nextSettings),
            });
            state.pendingMasterSync.settingsDirty = false;
            state.lastSync = new Date().toISOString();
            synced = true;
            bumpVersionAndBroadcast();
          } catch (err) {
            synced = false;
            syncError = err instanceof Error ? err.message : 'Gagal mengirim pengaturan ke Google Sheets.';
          }
        }
        res.json({ status: 'ok', synced, syncError: syncError || undefined, data: getPublicState() });
        return;
      }

      if (action === 'saveAccounts') {
        const nextAccounts = normalizeAccountsConfig(body.accounts, state.pengaturan.Owner_PIN);
        const nextSettings: StoreSettings = {
          ...state.pengaturan,
          Owner_PIN: nextAccounts.owner.pin,
          accounts: nextAccounts,
        };
        state.pengaturan = nextSettings;
        state.pendingMasterSync.settingsDirty = true;
        bumpVersionAndBroadcast();

        let synced = false;
        let syncError = '';
        if (state.gasUrl) {
          try {
            await gasPost(state.gasUrl, {
              action: 'saveSettings',
              settings: serializeSettingsForSheets(nextSettings),
            });
            state.pendingMasterSync.settingsDirty = false;
            state.lastSync = new Date().toISOString();
            synced = true;
            bumpVersionAndBroadcast();
          } catch (err) {
            synced = false;
            syncError = err instanceof Error ? err.message : 'Gagal mengirim PIN/hak akses ke Google Sheets.';
          }
        }
        res.json({ status: 'ok', synced, syncError: syncError || undefined, data: getPublicState() });
        return;
      }

      if (action === 'setGasUrl') {
        const validated = validateGasUrl(String(body.gasUrl || ''));
        state.gasUrl = validated;
        bumpVersionAndBroadcast();
        res.json({ status: 'ok', synced: true, data: getPublicState() });
        return;
      }

      if (action === 'saveMember') {
        const rawItem = (body.item as Partial<MemberItem>) || {};
        const rawIdLower = String(rawItem.ID_Member || '').trim().toLowerCase();
        const idx = rawIdLower
          ? state.members.findIndex((m) => m.ID_Member.trim().toLowerCase() === rawIdLower)
          : -1;
        const existing = idx >= 0 ? state.members[idx] : undefined;
        const item = normalizeMemberItem({
          ...existing,
          ...rawItem,
          Total_Transaksi: rawItem.Total_Transaksi ?? existing?.Total_Transaksi ?? 0,
          Total_Cup_Terbeli: rawItem.Total_Cup_Terbeli ?? existing?.Total_Cup_Terbeli ?? 0,
          Total_Belanja: rawItem.Total_Belanja ?? existing?.Total_Belanja ?? 0,
          Total_Diskon_Member: rawItem.Total_Diskon_Member ?? existing?.Total_Diskon_Member ?? 0,
          Terakhir_Beli: rawItem.Terakhir_Beli ?? existing?.Terakhir_Beli ?? '',
        });
        const duplicate = state.members.find(
          (m) =>
            m.ID_Member.trim().toLowerCase() !== item.ID_Member.trim().toLowerCase() &&
            m.Nama_Guru.trim().toLowerCase() === item.Nama_Guru.trim().toLowerCase()
        );
        if (duplicate) {
          throw new Error(`Nama guru "${item.Nama_Guru}" sudah terdaftar.`);
        }
        if (idx >= 0) {
          state.members = state.members.map((m, i) => (i === idx ? item : m));
        } else {
          state.members = [...state.members, item];
        }
        markMemberDirty(item.ID_Member);
        bumpVersionAndBroadcast();

        let synced = false;
        let syncError = '';
        if (state.gasUrl) {
          try {
            await gasPost(state.gasUrl, { action: 'saveMember', item });
            state.pendingMasterSync.dirtyMemberIds = state.pendingMasterSync.dirtyMemberIds.filter(
              (x) => x !== item.ID_Member.trim()
            );
            state.lastSync = new Date().toISOString();
            synced = true;
            bumpVersionAndBroadcast();
          } catch (err) {
            synced = false;
            syncError = err instanceof Error ? err.message : 'Gagal menyimpan member ke Google Sheets.';
          }
        }
        res.json({ status: 'ok', synced, syncError: syncError || undefined, item, data: getPublicState() });
        return;
      }

      if (action === 'deleteMember') {
        const id = String(body.id || '').trim();
        state.members = state.members.filter((m) => m.ID_Member.trim() !== id);
        markMemberDeleted(id);
        bumpVersionAndBroadcast();

        let synced = false;
        let syncError = '';
        if (state.gasUrl) {
          try {
            await gasPost(state.gasUrl, { action: 'deleteMember', id });
            state.pendingMasterSync.deletedMemberIds = state.pendingMasterSync.deletedMemberIds.filter(
              (x) => x !== id
            );
            state.lastSync = new Date().toISOString();
            synced = true;
            bumpVersionAndBroadcast();
          } catch (err) {
            synced = false;
            syncError = err instanceof Error ? err.message : 'Gagal menghapus member di Google Sheets.';
          }
        }
        res.json({ status: 'ok', synced, syncError: syncError || undefined, data: getPublicState() });
        return;
      }

      if (action === 'saveExpense') {
        const expense = normalizeExpenseRecord(
          (body.expense as Partial<ExpenseRecord>) || {},
          'Owner'
        );
        const idx = state.pengeluaran.findIndex(
          (e) => e.ID_Pengeluaran === expense.ID_Pengeluaran
        );
        const stored: ExpenseRecord = { ...expense, syncPending: false };
        if (idx >= 0) {
          state.pengeluaran = state.pengeluaran.map((e, i) => (i === idx ? stored : e));
        } else {
          state.pengeluaran = [stored, ...state.pengeluaran];
        }
        markExpenseDirty(stored.ID_Pengeluaran);
        bumpVersionAndBroadcast();

        let synced = false;
        let syncError = '';
        if (state.gasUrl) {
          try {
            const cleanExp = { ...stored };
            delete cleanExp.syncPending;
            await gasPost(state.gasUrl, { action: 'saveExpense', expense: cleanExp });
            state.pendingMasterSync.dirtyExpenseIds = state.pendingMasterSync.dirtyExpenseIds.filter(
              (x) => x !== stored.ID_Pengeluaran.trim()
            );
            state.lastSync = new Date().toISOString();
            synced = true;
            bumpVersionAndBroadcast();
          } catch (err) {
            synced = false;
            syncError = err instanceof Error ? err.message : 'Gagal menyimpan pengeluaran ke Google Sheets.';
          }
        }
        res.json({ status: 'ok', synced, syncError: syncError || undefined, expense: stored, data: getPublicState() });
        return;
      }

      if (action === 'deleteExpense') {
        const id = String(body.id || '').trim();
        state.pengeluaran = state.pengeluaran.filter((e) => e.ID_Pengeluaran.trim() !== id);
        markExpenseDeleted(id);
        bumpVersionAndBroadcast();

        let synced = false;
        let syncError = '';
        if (state.gasUrl) {
          try {
            await gasPost(state.gasUrl, { action: 'deleteExpense', id });
            state.pendingMasterSync.deletedExpenseIds = state.pendingMasterSync.deletedExpenseIds.filter(
              (x) => x !== id
            );
            state.lastSync = new Date().toISOString();
            synced = true;
            bumpVersionAndBroadcast();
          } catch (err) {
            synced = false;
            syncError = err instanceof Error ? err.message : 'Gagal menghapus pengeluaran di Google Sheets.';
          }
        }
        res.json({ status: 'ok', synced, syncError: syncError || undefined, data: getPublicState() });
        return;
      }

      if (action === 'hydrateState') {
        if (state.initialized && !body.forceHydrate) {
          res.json({ status: 'ok', hydrated: false, data: getPublicState() });
          return;
        }
        const snap = (body.snapshot || {}) as {
          gasUrl?: string;
          menu?: Partial<MenuItem>[];
          promo?: Partial<PromoItem>[];
          transaksi?: Partial<TransactionRecord>[];
          members?: Partial<MemberItem>[];
          pengeluaran?: Partial<ExpenseRecord>[];
          pengaturan?: Record<string, unknown>;
          hasPendingLocalEdits?: boolean;
        };
        if (Array.isArray(snap.menu)) {
          state.menu = snap.menu.map((m) => normalizeMenuItem(m));
        }
        if (Array.isArray(snap.promo)) {
          state.promo = snap.promo.map((p) => normalizePromoItem(p));
        }
        if (Array.isArray(snap.members)) {
          state.members = snap.members.map((m) => normalizeMemberItem(m));
        }
        if (Array.isArray(snap.pengeluaran)) {
          const existingExpIds = new Set(state.pengeluaran.map((e) => e.ID_Pengeluaran));
          const mergedExp = [...state.pengeluaran];
          for (const rawExp of snap.pengeluaran) {
            try {
              const norm = normalizeExpenseRecord(rawExp);
              if (!existingExpIds.has(norm.ID_Pengeluaran)) {
                mergedExp.push(norm);
              }
            } catch {
              // Skip invalid
            }
          }
          state.pengeluaran = mergedExp;
        }
        if (Array.isArray(snap.transaksi)) {
          const existingInvoices = new Set(state.transaksi.map((t) => t.No_Invoice));
          const merged = [...state.transaksi];
          for (const rawTx of snap.transaksi) {
            try {
              const norm = normalizeTransaction(rawTx);
              if (!existingInvoices.has(norm.No_Invoice)) {
                merged.push(norm);
              }
            } catch {
              // Skip invalid
            }
          }
          state.transaksi = merged;
        }
        if (snap.pengaturan) {
          state.pengaturan = normalizeSettings(snap.pengaturan, state.pengaturan);
        }
        if (snap.gasUrl) {
          state.gasUrl = validateGasUrl(snap.gasUrl);
        }
        if (snap.hasPendingLocalEdits) {
          state.pendingMasterSync.forceReplaceAll = true;
        }
        bumpVersionAndBroadcast();
        res.json({ status: 'ok', hydrated: true, data: getPublicState() });
        return;
      }

      if (action === 'syncOwnerUpdates') {
        state.pendingMasterSync.forceReplaceAll = true;
        if (state.gasUrl) {
          const result = await syncWithGoogleSheets({
            broadcastIfChanged: true,
          });
          if (hasPendingMasterSync(state.pendingMasterSync)) {
            res.status(502).json({
              status: 'error',
              message: 'Sebagian data gagal dikirim ke Google Sheets. Periksa koneksi lalu coba lagi.',
            });
            return;
          }
          res.json({
            status: 'ok',
            synced: true,
            syncedPendingCount: result.syncedPendingCount,
            data: getPublicState(),
          });
          return;
        }
        state.lastSync = new Date().toISOString();
        bumpVersionAndBroadcast();
        res.json({
          status: 'ok',
          synced: false,
          syncedPendingCount: 0,
          data: getPublicState(),
        });
        return;
      }

      if (action === 'forcePullFromSheets') {
        const validated = validateGasUrl(String(body.gasUrl ?? state.gasUrl));
        if (!validated) {
          res.status(400).json({ status: 'error', message: 'URL Google Apps Script kosong.' });
          return;
        }
        const result = await syncWithGoogleSheets({
          urlOverride: validated,
          broadcastIfChanged: true,
          forcePullFromSheets: true,
        });
        res.json({
          status: 'ok',
          syncedPendingCount: result.syncedPendingCount,
          data: getPublicState(),
        });
        return;
      }

      if (action === 'testAndSync') {
        const validated = validateGasUrl(String(body.gasUrl ?? state.gasUrl));
        if (!validated) {
          state.gasUrl = '';
          bumpVersionAndBroadcast();
          res.status(400).json({ status: 'error', message: 'URL Google Apps Script kosong.' });
          return;
        }
        if (body.pushLocalEdits === true) {
          state.pendingMasterSync.forceReplaceAll = true;
        }
        const result = await syncWithGoogleSheets({
          urlOverride: validated,
          broadcastIfChanged: true,
        });
        if (hasPendingMasterSync(state.pendingMasterSync)) {
          res.status(502).json({
            status: 'error',
            message: 'Gagal mengirim perubahan Owner ke Google Sheets. Pastikan deploy Web App Apps Script = Anyone.',
          });
          return;
        }
        res.json({
          status: 'ok',
          syncedPendingCount: result.syncedPendingCount,
          data: getPublicState(),
        });
        return;
      }

      res.status(400).json({ status: 'error', message: `Action tidak dikenali: ${action}` });
    } catch (err) {
      res.status(400).json({
        status: 'error',
        message: err instanceof Error ? err.message : 'Gagal memproses aksi.',
      });
    } finally {
      activeMutationCount = Math.max(0, activeMutationCount - 1);
    }
  });

  setInterval(() => {
    if (!state.gasUrl || sseClients.size === 0) return;
    if (activeMutationCount > 0 || isSyncingSheets) return;
    const now = Date.now();
    if (now - lastMutationAt < 15000) return;

    if (hasPendingMasterSync(state.pendingMasterSync)) {
      isSyncingSheets = true;
      pushPendingMasterToSheets(state.gasUrl)
        .then((ok) => {
          if (ok) {
            state.lastSync = new Date().toISOString();
            bumpVersionAndBroadcast();
          } else {
            persistState();
          }
        })
        .catch(() => {
          // Silent retry while keeping Owner edits intact
        })
        .finally(() => {
          isSyncingSheets = false;
        });
      return;
    }

    if (now - lastSheetsPullAt < 12000) return;
    syncWithGoogleSheets({ broadcastIfChanged: true }).catch(() => {
      // Silent background retry
    });
  }, 5000);

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const hmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      plugins: hmrDisabled
        ? [
            {
              name: 'disable-hmr-client-ws',
              enforce: 'post' as const,
              transform(code: string, id: string) {
                if (
                  id.includes('vite/dist/client/client.mjs') &&
                  code.includes('const createWebSocketModuleRunnerTransport = (options) => {')
                ) {
                  return {
                    code: code.replace(
                      'const createWebSocketModuleRunnerTransport = (options) => {',
                      'const createWebSocketModuleRunnerTransport = () => ({ async connect() {}, async disconnect() {}, send() {} }); const _unusedCreateWebSocketModuleRunnerTransport = (options) => {',
                    ),
                    map: null,
                  };
                }
                return null;
              },
            },
          ]
        : [],
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: !hmrDisabled,
        ws: hmrDisabled ? false : { server: httpServer },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`Coffee B POS server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Coffee B server:', err);
  process.exit(1);
});
