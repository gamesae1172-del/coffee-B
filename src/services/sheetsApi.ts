import {
  AccountId,
  AccountProfile,
  AccountsConfig,
  AuthAccountSession,
  CashierPermissions,
  DEFAULT_ACCOUNTS_CONFIG,
  DEFAULT_MENU_DATA,
  DEFAULT_STORE_SETTINGS,
  ExpenseRecord,
  MemberItem,
  MenuItem,
  MenuStatus,
  PromoItem,
  PromoStatus,
  StoreSettings,
  TransactionRecord,
} from '../types/pos';

export const STORAGE_KEYS = {
  GAS_URL: 'coffeeb_gas_url',
  MENU: 'coffeeb_menu',
  PROMO: 'coffeeb_promo',
  TRANSAKSI: 'coffeeb_transaksi',
  MEMBERS: 'coffeeb_members',
  PENGELUARAN: 'coffeeb_pengeluaran',
  PENDING_TX: 'coffeeb_pending_tx',
  PENDING_EXPENSES: 'coffeeb_pending_expenses',
  PENDING_MUTATIONS: 'coffeeb_pending_mutations',
  SETTINGS: 'coffeeb_settings',
  LAST_SYNC: 'coffeeb_last_sync',
  HAS_LOCAL_EDITS: 'coffeeb_has_local_edits',
  DEVICE_PRINTER_PREFS: 'coffeeb_device_printer_prefs',
};

const SYNC_CHANNEL_NAME = 'coffeeb_pos_sync';

export interface ServerSnapshot {
  serverBootId?: string;
  version: number;
  initialized?: boolean;
  gasUrl: string;
  menu: MenuItem[];
  promo: PromoItem[];
  transaksi: TransactionRecord[];
  members?: MemberItem[];
  pengeluaran?: ExpenseRecord[];
  pengaturan: StoreSettings;
  lastSync: string;
  pendingMasterSyncCount?: number;
}

export interface AuthHeadersContext {
  accountSession?: AuthAccountSession | null;
  ownerPinOverride?: string;
}

class BackendUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'BackendUnavailableError';
  }
}

function parseBooleanValue(val: unknown, fallback: boolean): boolean {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    const lower = val.trim().toLowerCase();
    if (lower === 'true') return true;
    if (lower === 'false') return false;
  }
  return fallback;
}

export function normalizeAccountsConfig(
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
    const base = DEFAULT_ACCOUNTS_CONFIG[id];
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

export function normalizeStoreSettings(
  raw: Record<string, unknown>,
  base?: StoreSettings
): StoreSettings {
  const ref = base || DEFAULT_STORE_SETTINGS;
  const ownerPin = String(raw.Owner_PIN ?? ref.Owner_PIN ?? '1234').trim() || '1234';
  const accountsSource = raw.accounts ?? raw.Akun_Config ?? ref.accounts;
  const accounts = normalizeAccountsConfig(accountsSource, ownerPin);
  const syncedOwnerPin =
    String(raw.Owner_PIN !== undefined ? ownerPin : accounts.owner.pin || ownerPin).trim() || '1234';
  accounts.owner.pin = syncedOwnerPin;

  return {
    Nama_Toko:
      raw.Nama_Toko !== undefined
        ? String(raw.Nama_Toko).trim() || DEFAULT_STORE_SETTINGS.Nama_Toko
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
    Lebar_Kertas:
      raw.Lebar_Kertas === '80mm' || (raw.Lebar_Kertas === undefined && ref.Lebar_Kertas === '80mm')
        ? '80mm'
        : '58mm',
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

async function safeReadJsonResponse<T>(res: Response): Promise<T> {
  const rawText = await res.text();
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  if (!contentType.includes('application/json')) {
    throw new BackendUnavailableError(
      'Endpoint server tidak mengembalikan JSON. Menggunakan sinkronisasi Google Sheets langsung.'
    );
  }
  try {
    return JSON.parse(rawText) as T;
  } catch {
    throw new BackendUnavailableError('Respon server bukan JSON valid.');
  }
}

async function safeParseGasResponse<T>(res: Response): Promise<T> {
  const rawText = await res.text();
  if (!res.ok) {
    if (rawText.includes('The page could not be found') || res.status === 404) {
      throw new Error(
        'URL Web App Google Apps Script tidak ditemukan (404). Pastikan menyalin Web App URL (/exec), bukan URL editor.'
      );
    }
    throw new Error(`HTTP ${res.status}: Gagal menghubungi Google Sheets.`);
  }
  try {
    return JSON.parse(rawText) as T;
  } catch {
    if (rawText.includes('The page could not be found') || rawText.includes('The page cannot be found')) {
      throw new Error(
        'URL Web App Google Apps Script tidak ditemukan. Pastikan menggunakan Web App URL (/exec) dengan akses Anyone.'
      );
    }
    if (
      rawText.includes('accounts.google.com') ||
      rawText.includes('<!DOCTYPE') ||
      rawText.includes('<html')
    ) {
      throw new Error(
        'Google Apps Script mengembalikan halaman HTML, bukan JSON. Pastikan Deploy Web App: Execute as "Me" dan Who has access "Anyone".'
      );
    }
    throw new Error('Respon Google Apps Script bukan JSON valid.');
  }
}

async function directGasGetAll(url: string): Promise<{
  menu: MenuItem[];
  promo: PromoItem[];
  transaksi: TransactionRecord[];
  members?: MemberItem[];
  pengeluaran?: ExpenseRecord[];
  pengaturan: StoreSettings;
}> {
  const cleanUrl = url.trim();
  if (!cleanUrl) throw new Error('URL Google Apps Script belum diisi.');
  const sep = cleanUrl.includes('?') ? '&' : '?';
  const res = await fetch(`${cleanUrl}${sep}action=getAll&_t=${Date.now()}`, {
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
      members?: MemberItem[];
      pengeluaran?: ExpenseRecord[];
      pengaturan?: Record<string, unknown>;
    };
  }>(res);
  if (json.status === 'error' || !json.data) {
    throw new Error(json.message || 'Gagal membaca Google Sheets.');
  }
  return {
    menu: Array.isArray(json.data.menu) ? json.data.menu : [],
    promo: Array.isArray(json.data.promo) ? json.data.promo : [],
    transaksi: Array.isArray(json.data.transaksi) ? json.data.transaksi : [],
    members: Array.isArray(json.data.members) ? json.data.members : undefined,
    pengeluaran: Array.isArray(json.data.pengeluaran) ? json.data.pengeluaran : undefined,
    pengaturan: normalizeStoreSettings(json.data.pengaturan || {}, loadLocalSettings()),
  };
}

async function directGasPost(
  url: string,
  payload: Record<string, unknown>
): Promise<Record<string, unknown>> {
  const cleanUrl = url.trim();
  if (!cleanUrl) throw new Error('URL Google Apps Script belum diisi.');
  const res = await fetch(cleanUrl, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(payload),
  });
  const json = await safeParseGasResponse<Record<string, unknown>>(res);
  if (json.status === 'error') {
    throw new Error(String(json.message || 'Gagal menyimpan ke Google Sheets.'));
  }
  return json;
}

export function broadcastLocalSync(reason: string = 'update'): void {
  if (typeof window === 'undefined' || typeof BroadcastChannel === 'undefined') {
    return;
  }
  try {
    const channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
    channel.postMessage({ reason, timestamp: Date.now() });
    channel.close();
  } catch {
    // Ignore if BroadcastChannel is unavailable
  }
}

export function subscribeCrossTabSync(onUpdate: () => void): () => void {
  if (typeof window === 'undefined') return () => {};

  let channel: BroadcastChannel | null = null;
  if (typeof BroadcastChannel !== 'undefined') {
    try {
      channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
      channel.onmessage = () => onUpdate();
    } catch {
      channel = null;
    }
  }

  const handleStorage = (e: StorageEvent) => {
    if (!e.key || Object.values(STORAGE_KEYS).includes(e.key)) {
      onUpdate();
    }
  };
  window.addEventListener('storage', handleStorage);

  return () => {
    window.removeEventListener('storage', handleStorage);
    if (channel) {
      try {
        channel.close();
      } catch {
        // Ignore
      }
    }
  };
}

export function getSavedGasUrl(): string {
  return localStorage.getItem(STORAGE_KEYS.GAS_URL) || '';
}

export function saveGasUrl(url: string): void {
  const trimmed = url.trim();
  if (trimmed) {
    localStorage.setItem(STORAGE_KEYS.GAS_URL, trimmed);
  } else {
    localStorage.removeItem(STORAGE_KEYS.GAS_URL);
  }
}

export function getLastSyncTime(): string {
  return localStorage.getItem(STORAGE_KEYS.LAST_SYNC) || '';
}

export function saveLastSyncTime(iso: string): void {
  if (iso) {
    localStorage.setItem(STORAGE_KEYS.LAST_SYNC, iso);
  }
}

export function loadLocalMenu(): MenuItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.MENU);
    if (raw === null) {
      localStorage.setItem(STORAGE_KEYS.MENU, JSON.stringify(DEFAULT_MENU_DATA));
      return DEFAULT_MENU_DATA;
    }
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : DEFAULT_MENU_DATA;
  } catch {
    return DEFAULT_MENU_DATA;
  }
}

export function saveLocalMenu(menu: MenuItem[]): void {
  localStorage.setItem(STORAGE_KEYS.MENU, JSON.stringify(menu));
  broadcastLocalSync('menu');
}

export function loadLocalPromo(): PromoItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PROMO);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalPromo(promo: PromoItem[]): void {
  localStorage.setItem(STORAGE_KEYS.PROMO, JSON.stringify(promo));
  broadcastLocalSync('promo');
}

export function loadLocalTransactions(): TransactionRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.TRANSAKSI);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalTransactions(txs: TransactionRecord[]): void {
  localStorage.setItem(STORAGE_KEYS.TRANSAKSI, JSON.stringify(txs));
  broadcastLocalSync('transaksi');
}

export function loadLocalMembers(): MemberItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.MEMBERS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalMembers(members: MemberItem[]): void {
  localStorage.setItem(STORAGE_KEYS.MEMBERS, JSON.stringify(members));
  broadcastLocalSync('members');
}

export function loadLocalExpenses(): ExpenseRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PENGELUARAN);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveLocalExpenses(expenses: ExpenseRecord[]): void {
  localStorage.setItem(STORAGE_KEYS.PENGELUARAN, JSON.stringify(expenses));
  broadcastLocalSync('pengeluaran');
}

export function loadPendingTransactions(): TransactionRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PENDING_TX);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePendingTransactions(txs: TransactionRecord[]): void {
  localStorage.setItem(STORAGE_KEYS.PENDING_TX, JSON.stringify(txs));
}

interface QueuedExpense {
  expense: ExpenseRecord;
  auth: AuthHeadersContext;
}

export function loadPendingExpenses(): QueuedExpense[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PENDING_EXPENSES);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function savePendingExpenses(items: QueuedExpense[]): void {
  localStorage.setItem(STORAGE_KEYS.PENDING_EXPENSES, JSON.stringify(items));
}

interface QueuedOwnerMutation {
  auth: AuthHeadersContext;
  body: Record<string, unknown>;
}

function loadPendingMutations(): QueuedOwnerMutation[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PENDING_MUTATIONS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function savePendingMutations(items: QueuedOwnerMutation[]): void {
  localStorage.setItem(STORAGE_KEYS.PENDING_MUTATIONS, JSON.stringify(items));
}

function enqueuePendingMutation(auth: AuthHeadersContext, body: Record<string, unknown>): void {
  const existing = loadPendingMutations();
  existing.push({ auth, body });
  savePendingMutations(existing);
}

export function loadLocalSettings(): StoreSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    if (!raw) return DEFAULT_STORE_SETTINGS;
    return normalizeStoreSettings(JSON.parse(raw) as Record<string, unknown>, DEFAULT_STORE_SETTINGS);
  } catch {
    return DEFAULT_STORE_SETTINGS;
  }
}

export function saveLocalSettings(settings: StoreSettings): void {
  localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
  broadcastLocalSync('settings');
}

export interface DevicePrinterPrefs {
  paperWidth: '58mm' | '80mm';
  autoPrint: boolean;
}

export function loadDevicePrinterPrefs(): DevicePrinterPrefs | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.DEVICE_PRINTER_PREFS);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DevicePrinterPrefs>;
    return {
      paperWidth: parsed.paperWidth === '80mm' ? '80mm' : '58mm',
      autoPrint: Boolean(parsed.autoPrint),
    };
  } catch {
    return null;
  }
}

export function saveDevicePrinterPrefs(prefs: DevicePrinterPrefs): void {
  localStorage.setItem(STORAGE_KEYS.DEVICE_PRINTER_PREFS, JSON.stringify(prefs));
}

export function hasLocalMasterEdits(): boolean {
  return localStorage.getItem(STORAGE_KEYS.HAS_LOCAL_EDITS) === 'true';
}

export function setHasLocalMasterEdits(flag: boolean): void {
  if (flag) {
    localStorage.setItem(STORAGE_KEYS.HAS_LOCAL_EDITS, 'true');
  } else {
    localStorage.removeItem(STORAGE_KEYS.HAS_LOCAL_EDITS);
  }
}

export function persistSnapshotLocally(snap: ServerSnapshot): void {
  const normalizedSettings = normalizeStoreSettings(
    (snap.pengaturan as unknown as Record<string, unknown>) || {},
    DEFAULT_STORE_SETTINGS
  );
  saveGasUrl(snap.gasUrl || '');
  saveLocalMenu(Array.isArray(snap.menu) ? snap.menu : []);
  saveLocalPromo(Array.isArray(snap.promo) ? snap.promo : []);
  saveLocalTransactions(Array.isArray(snap.transaksi) ? snap.transaksi : []);
  if (Array.isArray(snap.members)) {
    saveLocalMembers(snap.members);
  }
  if (Array.isArray(snap.pengeluaran)) {
    saveLocalExpenses(snap.pengeluaran);
  }
  saveLocalSettings(normalizedSettings);
  if (snap.lastSync) {
    saveLastSyncTime(snap.lastSync);
  }
  if (snap.pendingMasterSyncCount === 0 && snap.lastSync) {
    setHasLocalMasterEdits(false);
  }
}

function buildAuthHeaders(auth: AuthHeadersContext): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (auth.ownerPinOverride) {
    headers['X-Owner-Pin'] = auth.ownerPinOverride;
  }
  if (auth.accountSession) {
    headers['X-Account-Id'] = auth.accountSession.accountId;
    headers['X-Account-Pin'] = auth.accountSession.pin;
  }
  return headers;
}

export function subscribeServerStream(
  onSnapshot: (snap: ServerSnapshot) => void,
  onStreamStatus?: (connected: boolean) => void
): () => void {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined') {
    return () => {};
  }

  let es: EventSource | null = null;
  let closed = false;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let retryCount = 0;

  const connect = () => {
    if (closed) return;
    es = new EventSource('/api/sync/stream');
    es.addEventListener('state', (evt) => {
      retryCount = 0;
      onStreamStatus?.(true);
      try {
        const raw = JSON.parse((evt as MessageEvent).data) as ServerSnapshot;
        onSnapshot({
          ...raw,
          pengaturan: normalizeStoreSettings(
            (raw.pengaturan as unknown as Record<string, unknown>) || {},
            DEFAULT_STORE_SETTINGS
          ),
        });
      } catch {
        // Ignore malformed frame
      }
    });
    es.onerror = () => {
      onStreamStatus?.(false);
      if (es) {
        es.close();
        es = null;
      }
      if (!closed && !retryTimer) {
        retryCount += 1;
        const delayMs = Math.min(30000, 2500 * retryCount);
        retryTimer = setTimeout(() => {
          retryTimer = null;
          connect();
        }, delayMs);
      }
    };
  };

  connect();

  return () => {
    closed = true;
    if (retryTimer) clearTimeout(retryTimer);
    if (es) es.close();
  };
}

export async function fetchServerState(forceRefresh: boolean = false): Promise<ServerSnapshot> {
  const url = forceRefresh ? '/api/pos/state?refresh=1' : '/api/pos/state';
  const res = await fetch(url, { cache: 'no-store' });
  const json = await safeReadJsonResponse<{
    status: string;
    data?: ServerSnapshot;
    message?: string;
  }>(res);
  if (!res.ok || json.status === 'error' || !json.data) {
    throw new Error(json.message || 'Gagal memuat data dari server.');
  }
  return {
    ...json.data,
    pengaturan: normalizeStoreSettings(
      (json.data.pengaturan as unknown as Record<string, unknown>) || {},
      DEFAULT_STORE_SETTINGS
    ),
  };
}

export async function flushOfflineQueues(): Promise<number> {
  let flushedCount = 0;

  const pendingMutations = loadPendingMutations();
  const remainingMutations: QueuedOwnerMutation[] = [];
  for (let i = 0; i < pendingMutations.length; i++) {
    const item = pendingMutations[i];
    try {
      const res = await fetch('/api/pos/action', {
        method: 'POST',
        headers: buildAuthHeaders(item.auth),
        body: JSON.stringify(item.body),
      });
      await safeReadJsonResponse(res);
      if (!res.ok && res.status >= 500) {
        remainingMutations.push(...pendingMutations.slice(i));
        break;
      }
    } catch {
      remainingMutations.push(...pendingMutations.slice(i));
      break;
    }
  }
  savePendingMutations(remainingMutations);

  const pendingTxs = loadPendingTransactions();
  const remainingTxs: TransactionRecord[] = [];
  for (const tx of pendingTxs) {
    try {
      const cleanTx = { ...tx };
      delete cleanTx.syncPending;
      delete cleanTx.itemsSnapshot;
      delete cleanTx.promoDiscountAmount;
      delete cleanTx.manualDiscountAmount;
      const res = await fetch('/api/pos/transaction', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transaction: cleanTx }),
      });
      await safeReadJsonResponse(res);
      if (!res.ok) {
        remainingTxs.push(tx);
      } else {
        flushedCount += 1;
      }
    } catch {
      remainingTxs.push(tx);
    }
  }
  savePendingTransactions(remainingTxs);

  const pendingExps = loadPendingExpenses();
  const remainingExps: QueuedExpense[] = [];
  for (const item of pendingExps) {
    try {
      const cleanExp = { ...item.expense };
      delete cleanExp.syncPending;
      const res = await fetch('/api/pos/expense', {
        method: 'POST',
        headers: buildAuthHeaders(item.auth),
        body: JSON.stringify({ expense: cleanExp }),
      });
      await safeReadJsonResponse(res);
      if (!res.ok && res.status >= 500) {
        remainingExps.push(item);
      } else {
        flushedCount += 1;
      }
    } catch {
      remainingExps.push(item);
    }
  }
  savePendingExpenses(remainingExps);

  return flushedCount;
}

export async function serverLoginAccount(
  accountId: AccountId,
  pin: string,
  localSettings: StoreSettings
): Promise<{
  ok: boolean;
  account?: AccountProfile;
  snapshot?: ServerSnapshot;
  message?: string;
}> {
  try {
    const res = await fetch('/api/pos/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId, pin }),
    });
    const json = await safeReadJsonResponse<{
      status: string;
      initialized?: boolean;
      account?: AccountProfile;
      data?: ServerSnapshot;
      message?: string;
    }>(res);
    if (res.ok && json.status === 'ok') {
      return {
        ok: true,
        account: json.account,
        snapshot: json.data
          ? {
              ...json.data,
              pengaturan: normalizeStoreSettings(
                (json.data.pengaturan as unknown as Record<string, unknown>) || {},
                DEFAULT_STORE_SETTINGS
              ),
            }
          : undefined,
      };
    }
    if (json.initialized === false && hasLocalMasterEdits()) {
      const localTarget = localSettings.accounts[accountId];
      if (localTarget && localTarget.aktif && pin.trim() === localTarget.pin.trim()) {
        return { ok: true, account: localTarget };
      }
    }
    return { ok: false, message: json.message || 'PIN akun salah.' };
  } catch {
    const savedUrl = getSavedGasUrl().trim();
    let effectiveSettings = localSettings;
    let freshSnapshot: ServerSnapshot | undefined;
    if (savedUrl && !hasLocalMasterEdits()) {
      try {
        const remote = await directGasGetAll(savedUrl);
        effectiveSettings = remote.pengaturan;
        freshSnapshot = {
          version: Date.now(),
          initialized: true,
          gasUrl: savedUrl,
          menu: remote.menu,
          promo: remote.promo,
          transaksi: remote.transaksi.map((t) => ({ ...t, syncPending: false })),
          pengaturan: remote.pengaturan,
          lastSync: new Date().toISOString(),
          pendingMasterSyncCount: 0,
        };
        persistSnapshotLocally(freshSnapshot);
      } catch {
        // Fallback to localStorage if offline
      }
    }
    const target = effectiveSettings.accounts[accountId];
    if (!target) return { ok: false, message: 'Akun tidak ditemukan.' };
    if (!target.aktif) {
      return { ok: false, message: `${target.label} sedang dinonaktifkan oleh Owner.` };
    }
    if (pin.trim() === target.pin.trim()) {
      return { ok: true, account: target, snapshot: freshSnapshot };
    }
    return { ok: false, message: `PIN ${target.label} salah.` };
  }
}

export async function serverVerifyOwnerPin(
  pin: string,
  localFallbackPin: string
): Promise<{ ok: boolean; message?: string }> {
  try {
    const res = await fetch('/api/pos/verify-pin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pin }),
    });
    const json = await safeReadJsonResponse<{ status: string; message?: string }>(res);
    if (res.ok && json.status === 'ok') {
      return { ok: true };
    }
    return { ok: false, message: json.message || 'PIN Owner salah.' };
  } catch {
    const target = (localFallbackPin || '1234').trim();
    return pin.trim() === target
      ? { ok: true }
      : { ok: false, message: 'PIN Owner salah. Default PIN adalah 1234.' };
  }
}

export async function serverSyncAll(options?: {
  gasUrl?: string;
  auth?: AuthHeadersContext;
}): Promise<{
  snapshot: ServerSnapshot;
  syncedPendingCount: number;
}> {
  let localFlushed = 0;
  try {
    localFlushed = await flushOfflineQueues();
  } catch {
    localFlushed = 0;
  }

  try {
    if (options?.gasUrl !== undefined && options?.auth) {
      const res = await fetch('/api/pos/action', {
        method: 'POST',
        headers: buildAuthHeaders(options.auth),
        body: JSON.stringify({
          action: 'testAndSync',
          gasUrl: options.gasUrl.trim(),
          pushLocalEdits: hasLocalMasterEdits(),
        }),
      });
      const json = await safeReadJsonResponse<{
        status: string;
        message?: string;
        syncedPendingCount?: number;
        data?: ServerSnapshot;
      }>(res);
      if (!res.ok || json.status === 'error' || !json.data) {
        throw new Error(json.message || 'Gagal menghubungi Web App URL.');
      }
      const normalizedData: ServerSnapshot = {
        ...json.data,
        pengaturan: normalizeStoreSettings(
          (json.data.pengaturan as unknown as Record<string, unknown>) || {},
          DEFAULT_STORE_SETTINGS
        ),
      };
      setHasLocalMasterEdits(false);
      persistSnapshotLocally(normalizedData);
      return {
        snapshot: normalizedData,
        syncedPendingCount: (json.syncedPendingCount || 0) + localFlushed,
      };
    }

    const res = await fetch('/api/pos/sync', { method: 'POST' });
    const json = await safeReadJsonResponse<{
      status: string;
      message?: string;
      syncedPendingCount?: number;
      data?: ServerSnapshot;
    }>(res);
    if (!res.ok || json.status === 'error' || !json.data) {
      throw new Error(json.message || 'Gagal menyinkronkan Google Sheets.');
    }
    const normalizedData: ServerSnapshot = {
      ...json.data,
      pengaturan: normalizeStoreSettings(
        (json.data.pengaturan as unknown as Record<string, unknown>) || {},
        DEFAULT_STORE_SETTINGS
      ),
    };
    persistSnapshotLocally(normalizedData);
    return {
      snapshot: normalizedData,
      syncedPendingCount: (json.syncedPendingCount || 0) + localFlushed,
    };
  } catch (err) {
    // Fallback to direct Google Sheets sync when backend /api/* is unavailable (e.g. static preview)
    if (err instanceof BackendUnavailableError || err instanceof TypeError) {
      const targetUrl = (options?.gasUrl ?? getSavedGasUrl()).trim();
      if (!targetUrl) {
        throw new Error('URL Web App Google Apps Script belum diisi.');
      }
      const pending = loadPendingTransactions();
      let directSynced = 0;
      const remaining: TransactionRecord[] = [];
      for (const tx of pending) {
        try {
          const cleanTx = { ...tx };
          delete cleanTx.syncPending;
          delete cleanTx.itemsSnapshot;
          delete cleanTx.promoDiscountAmount;
          delete cleanTx.manualDiscountAmount;
          await directGasPost(targetUrl, { action: 'addTransaction', transaction: cleanTx });
          directSynced += 1;
        } catch {
          remaining.push(tx);
        }
      }
      savePendingTransactions(remaining);

      if (hasLocalMasterEdits()) {
        try {
          await directGasPost(targetUrl, {
            action: 'syncPushAll',
            menu: loadLocalMenu(),
            promo: loadLocalPromo(),
            members: loadLocalMembers(),
            pengeluaran: loadLocalExpenses(),
            settings: serializeSettingsForSheets(loadLocalSettings()),
          });
          setHasLocalMasterEdits(false);
        } catch {
          // If older Code.gs without syncPushAll, push granularly
          for (const m of loadLocalMenu()) {
            await directGasPost(targetUrl, { action: 'saveMenu', item: m }).catch(() => {});
          }
          for (const p of loadLocalPromo()) {
            await directGasPost(targetUrl, { action: 'savePromo', item: p }).catch(() => {});
          }
          for (const mb of loadLocalMembers()) {
            await directGasPost(targetUrl, { action: 'saveMember', item: mb }).catch(() => {});
          }
          await directGasPost(targetUrl, {
            action: 'saveSettings',
            settings: serializeSettingsForSheets(loadLocalSettings()),
          }).catch(() => {});
        }
      }

      const remote = await directGasGetAll(targetUrl);
      const mergedTx = [
        ...remaining.map((t) => ({ ...t, syncPending: true })),
        ...remote.transaksi.map((t) => ({ ...t, syncPending: false })),
      ].filter((t, idx, arr) => arr.findIndex((x) => x.No_Invoice === t.No_Invoice) === idx);

      const snapshot: ServerSnapshot = {
        version: Date.now(),
        initialized: true,
        gasUrl: targetUrl,
        menu: remote.menu,
        promo: remote.promo,
        transaksi: mergedTx,
        members: remote.members ?? loadLocalMembers(),
        pengeluaran: remote.pengeluaran ?? loadLocalExpenses(),
        pengaturan: remote.pengaturan,
        lastSync: new Date().toISOString(),
        pendingMasterSyncCount: 0,
      };
      persistSnapshotLocally(snapshot);
      return {
        snapshot,
        syncedPendingCount: directSynced + localFlushed,
      };
    }
    throw err;
  }
}

async function sendOwnerAction(
  auth: AuthHeadersContext,
  body: Record<string, unknown>
): Promise<{ synced: boolean; syncError?: string; data?: ServerSnapshot }> {
  try {
    const res = await fetch('/api/pos/action', {
      method: 'POST',
      headers: buildAuthHeaders(auth),
      body: JSON.stringify(body),
    });
    const json = await safeReadJsonResponse<{
      status: string;
      synced?: boolean;
      syncError?: string;
      message?: string;
      data?: ServerSnapshot;
    }>(res);
    if (!res.ok || json.status === 'error') {
      throw new Error(json.message || 'Aksi ditolak server.');
    }
    if (json.data) {
      const normalizedData: ServerSnapshot = {
        ...json.data,
        pengaturan: normalizeStoreSettings(
          (json.data.pengaturan as unknown as Record<string, unknown>) || {},
          DEFAULT_STORE_SETTINGS
        ),
      };
      persistSnapshotLocally(normalizedData);
      const isSynced = json.synced !== false;
      if (!isSynced) {
        setHasLocalMasterEdits(true);
      }
      return { synced: isSynced, syncError: json.syncError, data: normalizedData };
    }
    return { synced: json.synced !== false, syncError: json.syncError };
  } catch (err) {
    if (err instanceof BackendUnavailableError) {
      const url = getSavedGasUrl();
      if (url && body.action !== 'setGasUrl') {
        try {
          const gasPayload =
            body.action === 'saveSettings' && body.settings
              ? {
                  action: 'saveSettings',
                  settings: serializeSettingsForSheets(body.settings as StoreSettings),
                }
              : body.action === 'saveAccounts'
              ? {
                  action: 'saveSettings',
                  settings: serializeSettingsForSheets(loadLocalSettings()),
                }
              : body;
          await directGasPost(url, gasPayload);
          return { synced: true };
        } catch {
          setHasLocalMasterEdits(true);
          enqueuePendingMutation(auth, body);
          return { synced: false };
        }
      }
      setHasLocalMasterEdits(true);
      return { synced: Boolean(url) };
    }
    if (err instanceof TypeError) {
      setHasLocalMasterEdits(true);
      enqueuePendingMutation(auth, body);
      return { synced: false };
    }
    throw err;
  }
}

export async function apiConnectSheetsFromUrl(gasUrl: string): Promise<ServerSnapshot> {
  const cleaned = gasUrl.trim();
  if (!cleaned) {
    throw new Error('URL Web App Google Apps Script belum diisi.');
  }
  saveGasUrl(cleaned);
  try {
    const res = await fetch('/api/pos/connect-sheets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gasUrl: cleaned }),
    });
    const json = await safeReadJsonResponse<{
      status: string;
      message?: string;
      data?: ServerSnapshot;
    }>(res);
    if (!res.ok || json.status === 'error' || !json.data) {
      throw new Error(json.message || 'Gagal menghubungkan ke Google Sheets.');
    }
    const normalizedData: ServerSnapshot = {
      ...json.data,
      pengaturan: normalizeStoreSettings(
        (json.data.pengaturan as unknown as Record<string, unknown>) || {},
        DEFAULT_STORE_SETTINGS
      ),
    };
    setHasLocalMasterEdits(false);
    persistSnapshotLocally(normalizedData);
    return normalizedData;
  } catch (err) {
    if (err instanceof BackendUnavailableError || err instanceof TypeError) {
      const remote = await directGasGetAll(cleaned);
      const snapshot: ServerSnapshot = {
        version: Date.now(),
        initialized: true,
        gasUrl: cleaned,
        menu: remote.menu,
        promo: remote.promo,
        transaksi: remote.transaksi.map((t) => ({ ...t, syncPending: false })),
        members: remote.members ?? loadLocalMembers(),
        pengeluaran: remote.pengeluaran ?? loadLocalExpenses(),
        pengaturan: remote.pengaturan,
        lastSync: new Date().toISOString(),
        pendingMasterSyncCount: 0,
      };
      setHasLocalMasterEdits(false);
      persistSnapshotLocally(snapshot);
      return snapshot;
    }
    throw err;
  }
}

export async function apiBootstrapSheets(gasUrl: string): Promise<ServerSnapshot | null> {
  const cleaned = gasUrl.trim();
  if (!cleaned) return null;
  try {
    const res = await fetch('/api/pos/bootstrap-sheets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gasUrl: cleaned }),
    });
    const json = await safeReadJsonResponse<{
      status: string;
      bootstrapped?: boolean;
      data?: ServerSnapshot;
    }>(res);
    if (!res.ok || json.status === 'error' || !json.data) return null;
    const normalizedData: ServerSnapshot = {
      ...json.data,
      pengaturan: normalizeStoreSettings(
        (json.data.pengaturan as unknown as Record<string, unknown>) || {},
        DEFAULT_STORE_SETTINGS
      ),
    };
    persistSnapshotLocally(normalizedData);
    return normalizedData;
  } catch {
    return null;
  }
}

export async function apiHydrateServerState(
  auth: AuthHeadersContext
): Promise<ServerSnapshot | null> {
  try {
    const res = await fetch('/api/pos/action', {
      method: 'POST',
      headers: buildAuthHeaders(auth),
      body: JSON.stringify({
        action: 'hydrateState',
        snapshot: {
          gasUrl: getSavedGasUrl(),
          menu: loadLocalMenu(),
          promo: loadLocalPromo(),
          transaksi: loadLocalTransactions(),
          members: loadLocalMembers(),
          pengeluaran: loadLocalExpenses(),
          pengaturan: loadLocalSettings(),
          hasPendingLocalEdits: hasLocalMasterEdits(),
        },
      }),
    });
    const json = await safeReadJsonResponse<{
      status: string;
      data?: ServerSnapshot;
    }>(res);
    if (!res.ok || json.status === 'error' || !json.data) return null;
    const normalizedData: ServerSnapshot = {
      ...json.data,
      pengaturan: normalizeStoreSettings(
        (json.data.pengaturan as unknown as Record<string, unknown>) || {},
        DEFAULT_STORE_SETTINGS
      ),
    };
    persistSnapshotLocally(normalizedData);
    return normalizedData;
  } catch {
    return null;
  }
}

export async function apiSyncOwnerUpdates(auth: AuthHeadersContext): Promise<{
  synced: boolean;
  syncedPendingCount: number;
  snapshot: ServerSnapshot;
}> {
  await flushOfflineQueues().catch(() => 0);
  try {
    const res = await fetch('/api/pos/action', {
      method: 'POST',
      headers: buildAuthHeaders(auth),
      body: JSON.stringify({ action: 'syncOwnerUpdates' }),
    });
    const json = await safeReadJsonResponse<{
      status: string;
      synced?: boolean;
      syncedPendingCount?: number;
      message?: string;
      data?: ServerSnapshot;
    }>(res);
    if (!res.ok || json.status === 'error' || !json.data) {
      throw new Error(json.message || 'Gagal menyinkronkan pembaruan Owner.');
    }
    const normalizedData: ServerSnapshot = {
      ...json.data,
      pengaturan: normalizeStoreSettings(
        (json.data.pengaturan as unknown as Record<string, unknown>) || {},
        DEFAULT_STORE_SETTINGS
      ),
    };
    if (json.synced) {
      setHasLocalMasterEdits(false);
    }
    persistSnapshotLocally(normalizedData);
    return {
      synced: Boolean(json.synced),
      syncedPendingCount: json.syncedPendingCount || 0,
      snapshot: normalizedData,
    };
  } catch (err) {
    if (err instanceof BackendUnavailableError || err instanceof TypeError) {
      const targetUrl = getSavedGasUrl().trim();
      if (!targetUrl) {
        throw new Error('URL Google Apps Script belum diatur.');
      }
      setHasLocalMasterEdits(true);
      const result = await serverSyncAll({ gasUrl: targetUrl, auth });
      return {
        synced: true,
        syncedPendingCount: result.syncedPendingCount,
        snapshot: result.snapshot,
      };
    }
    throw err;
  }
}

export async function apiForcePullFromSheets(
  gasUrl: string,
  auth: AuthHeadersContext
): Promise<{
  syncedPendingCount: number;
  snapshot: ServerSnapshot;
}> {
  const cleaned = gasUrl.trim();
  if (!cleaned) {
    throw new Error('URL Web App Google Apps Script belum diisi.');
  }
  try {
    const res = await fetch('/api/pos/action', {
      method: 'POST',
      headers: buildAuthHeaders(auth),
      body: JSON.stringify({
        action: 'forcePullFromSheets',
        gasUrl: cleaned,
      }),
    });
    const json = await safeReadJsonResponse<{
      status: string;
      syncedPendingCount?: number;
      message?: string;
      data?: ServerSnapshot;
    }>(res);
    if (!res.ok || json.status === 'error' || !json.data) {
      throw new Error(json.message || 'Gagal menarik data dari Google Sheets.');
    }
    const normalizedData: ServerSnapshot = {
      ...json.data,
      pengaturan: normalizeStoreSettings(
        (json.data.pengaturan as unknown as Record<string, unknown>) || {},
        DEFAULT_STORE_SETTINGS
      ),
    };
    setHasLocalMasterEdits(false);
    persistSnapshotLocally(normalizedData);
    return {
      syncedPendingCount: json.syncedPendingCount || 0,
      snapshot: normalizedData,
    };
  } catch (err) {
    if (err instanceof BackendUnavailableError || err instanceof TypeError) {
      setHasLocalMasterEdits(false);
      const remote = await directGasGetAll(cleaned);
      const snapshot: ServerSnapshot = {
        version: Date.now(),
        initialized: true,
        gasUrl: cleaned,
        menu: remote.menu,
        promo: remote.promo,
        transaksi: remote.transaksi.map((t) => ({ ...t, syncPending: false })),
        members: remote.members ?? loadLocalMembers(),
        pengeluaran: remote.pengeluaran ?? loadLocalExpenses(),
        pengaturan: remote.pengaturan,
        lastSync: new Date().toISOString(),
        pendingMasterSyncCount: 0,
      };
      persistSnapshotLocally(snapshot);
      return { syncedPendingCount: 0, snapshot };
    }
    throw err;
  }
}

export async function apiSaveMenu(
  item: MenuItem,
  auth: AuthHeadersContext
): Promise<{ synced: boolean; syncError?: string; data?: ServerSnapshot }> {
  return sendOwnerAction(auth, { action: 'saveMenu', item });
}

export async function apiToggleMenuStatus(
  id: string,
  status: MenuStatus,
  auth: AuthHeadersContext
): Promise<{ synced: boolean; syncError?: string; data?: ServerSnapshot }> {
  return sendOwnerAction(auth, {
    action: 'toggleMenuStatus',
    id,
    status,
  });
}

export async function apiDeleteMenu(
  id: string,
  auth: AuthHeadersContext
): Promise<{ synced: boolean; syncError?: string; data?: ServerSnapshot }> {
  return sendOwnerAction(auth, { action: 'deleteMenu', id });
}

export async function apiSavePromo(
  item: PromoItem,
  auth: AuthHeadersContext
): Promise<{ synced: boolean; syncError?: string; data?: ServerSnapshot }> {
  return sendOwnerAction(auth, { action: 'savePromo', item });
}

export async function apiTogglePromoStatus(
  id: string,
  status: PromoStatus,
  auth: AuthHeadersContext
): Promise<{ synced: boolean; syncError?: string; data?: ServerSnapshot }> {
  return sendOwnerAction(auth, {
    action: 'togglePromoStatus',
    id,
    status,
  });
}

export async function apiDeletePromo(
  id: string,
  auth: AuthHeadersContext
): Promise<{ synced: boolean; syncError?: string; data?: ServerSnapshot }> {
  return sendOwnerAction(auth, { action: 'deletePromo', id });
}

export async function apiSaveMember(
  item: MemberItem,
  auth: AuthHeadersContext
): Promise<{ synced: boolean; syncError?: string; data?: ServerSnapshot }> {
  return sendOwnerAction(auth, { action: 'saveMember', item });
}

export async function apiDeleteMember(
  id: string,
  auth: AuthHeadersContext
): Promise<{ synced: boolean; syncError?: string; data?: ServerSnapshot }> {
  return sendOwnerAction(auth, { action: 'deleteMember', id });
}

export async function apiResetMemberPoints(
  id: string,
  akumulasiCup: number,
  totalReward: number | undefined,
  auth: AuthHeadersContext
): Promise<{ synced: boolean; syncError?: string; data?: ServerSnapshot }> {
  return sendOwnerAction(auth, {
    action: 'resetMemberPoints',
    id,
    akumulasiCup,
    totalReward,
  });
}

export async function apiAddExpense(
  expense: ExpenseRecord,
  auth: AuthHeadersContext
): Promise<{ synced: boolean; data?: ServerSnapshot; expense?: ExpenseRecord }> {
  const cleanExp = { ...expense };
  delete cleanExp.syncPending;

  try {
    const res = await fetch('/api/pos/expense', {
      method: 'POST',
      headers: buildAuthHeaders(auth),
      body: JSON.stringify({ expense: cleanExp }),
    });
    const json = await safeReadJsonResponse<{
      status: string;
      synced?: boolean;
      message?: string;
      expense?: ExpenseRecord;
      data?: ServerSnapshot;
    }>(res);
    if (!res.ok || json.status === 'error') {
      throw new Error(json.message || 'Gagal mencatat uang keluar.');
    }
    if (json.data) {
      const normalizedData: ServerSnapshot = {
        ...json.data,
        pengaturan: normalizeStoreSettings(
          (json.data.pengaturan as unknown as Record<string, unknown>) || {},
          DEFAULT_STORE_SETTINGS
        ),
      };
      persistSnapshotLocally(normalizedData);
      return {
        synced: json.synced !== false,
        expense: json.expense,
        data: normalizedData,
      };
    }
    return { synced: json.synced !== false, expense: json.expense };
  } catch (err) {
    if (err instanceof BackendUnavailableError) {
      const url = getSavedGasUrl();
      if (url) {
        try {
          await directGasPost(url, { action: 'addExpense', expense: cleanExp });
          return { synced: true, expense: cleanExp };
        } catch {
          // Fall through to queue
        }
      }
    }
    if (err instanceof BackendUnavailableError || err instanceof TypeError) {
      const pending = loadPendingExpenses();
      savePendingExpenses([{ expense: { ...cleanExp, syncPending: true }, auth }, ...pending]);
      return { synced: false, expense: { ...cleanExp, syncPending: true } };
    }
    throw err;
  }
}

export async function apiSaveExpense(
  expense: ExpenseRecord,
  auth: AuthHeadersContext
): Promise<{ synced: boolean; data?: ServerSnapshot }> {
  const cleanExp = { ...expense };
  delete cleanExp.syncPending;
  return sendOwnerAction(auth, { action: 'saveExpense', expense: cleanExp });
}

export async function apiDeleteExpense(
  id: string,
  auth: AuthHeadersContext
): Promise<{ synced: boolean; data?: ServerSnapshot }> {
  return sendOwnerAction(auth, { action: 'deleteExpense', id });
}

export async function apiSaveSettings(
  settings: StoreSettings,
  auth: AuthHeadersContext
): Promise<{ synced: boolean; data?: ServerSnapshot }> {
  return sendOwnerAction(auth, {
    action: 'saveSettings',
    settings,
  });
}

export async function apiSaveAccounts(
  accounts: AccountsConfig,
  auth: AuthHeadersContext
): Promise<{ synced: boolean; data?: ServerSnapshot }> {
  return sendOwnerAction(auth, {
    action: 'saveAccounts',
    accounts,
  });
}

export async function apiSetGasUrl(
  gasUrl: string,
  auth: AuthHeadersContext
): Promise<{ synced: boolean; data?: ServerSnapshot }> {
  return sendOwnerAction(auth, {
    action: 'setGasUrl',
    gasUrl: gasUrl.trim(),
  });
}

function computeUpdatedMemberFromTx(
  membersList: MemberItem[],
  tx: TransactionRecord
): { updatedList: MemberItem[]; updatedMember: MemberItem | null } {
  if (tx.Tipe_Pelanggan !== 'Member') {
    return { updatedList: membersList, updatedMember: null };
  }
  const targetIdLower = String(tx.ID_Member || '').trim().toLowerCase();
  const targetNameLower = String(tx.Nama_Member || '').trim().toLowerCase();
  const idx = membersList.findIndex((m) => {
    const mIdLower = m.ID_Member.trim().toLowerCase();
    const mNameLower = m.Nama_Guru.trim().toLowerCase();
    return (
      (targetIdLower !== '' && mIdLower === targetIdLower) ||
      (targetNameLower !== '' && targetNameLower !== '-' && mNameLower === targetNameLower)
    );
  });
  if (idx < 0) {
    return { updatedList: membersList, updatedMember: null };
  }
  const current = membersList[idx];
  const paidCups = Math.max(0, Math.round(Number(tx.Jumlah_Cup_Member || 0)));
  const claimed = Boolean(tx.Catatan_Reward && tx.Catatan_Reward.trim() !== '');
  const nextCups = Math.max(0, (current.Akumulasi_Cup || 0) + paidCups - (claimed ? 10 : 0));
  const updatedMember: MemberItem = {
    ...current,
    Akumulasi_Cup: nextCups,
    Total_Reward_Diklaim: (current.Total_Reward_Diklaim || 0) + (claimed ? 1 : 0),
    Total_Transaksi: (current.Total_Transaksi || 0) + 1,
    Total_Cup_Terbeli: (current.Total_Cup_Terbeli || 0) + paidCups,
    Total_Belanja: (current.Total_Belanja || 0) + Math.max(0, Math.round(Number(tx.Total_Akhir || 0))),
    Total_Diskon_Member:
      (current.Total_Diskon_Member || 0) +
      Math.max(0, Math.round(Number(tx.Total_Potongan_Member || 0))),
    Terakhir_Beli: `${tx.Tanggal} ${tx.Jam}`.trim() || current.Terakhir_Beli || '',
  };
  const updatedList = membersList.map((m, i) => (i === idx ? updatedMember : m));
  return { updatedList, updatedMember };
}

export async function apiAddTransaction(
  tx: TransactionRecord
): Promise<{
  synced: boolean;
  syncError?: string;
  transaction?: TransactionRecord;
  member?: MemberItem | null;
  data?: ServerSnapshot;
}> {
  const cleanTx = {
    No_Invoice: tx.No_Invoice,
    Tanggal: tx.Tanggal,
    Jam: tx.Jam,
    Shift: tx.Shift,
    Nama_Kasir: tx.Nama_Kasir,
    Tipe_Pesanan: tx.Tipe_Pesanan,
    Meja_Area: tx.Meja_Area,
    Detail_Item: tx.Detail_Item,
    Total_Qty: tx.Total_Qty,
    Subtotal: tx.Subtotal,
    Nama_Promo: tx.Nama_Promo,
    Nilai_Diskon: tx.Nilai_Diskon,
    Total_Akhir: tx.Total_Akhir,
    Metode_Bayar: tx.Metode_Bayar,
    Uang_Bayar: tx.Uang_Bayar,
    Kembalian: tx.Kembalian,
    Tipe_Pelanggan: tx.Tipe_Pelanggan || 'Umum',
    ID_Member: tx.ID_Member,
    Nama_Member: tx.Nama_Member || '-',
    Jumlah_Cup_Member: tx.Jumlah_Cup_Member || 0,
    Akumulasi_Cup_Setelah: tx.Akumulasi_Cup_Setelah,
    Total_Potongan_Member: tx.Total_Potongan_Member || 0,
    Total_HPP: tx.Total_HPP || 0,
    Catatan_Reward: tx.Catatan_Reward || '',
  };

  try {
    const res = await fetch('/api/pos/transaction', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transaction: cleanTx }),
    });
    const json = await safeReadJsonResponse<{
      status: string;
      synced?: boolean;
      syncError?: string;
      message?: string;
      transaction?: TransactionRecord;
      member?: MemberItem | null;
      data?: ServerSnapshot;
    }>(res);
    if (!res.ok || json.status === 'error') {
      throw new Error(json.message || 'Server gagal menyimpan transaksi.');
    }
    if (json.data) {
      const normalizedData: ServerSnapshot = {
        ...json.data,
        pengaturan: normalizeStoreSettings(
          (json.data.pengaturan as unknown as Record<string, unknown>) || {},
          DEFAULT_STORE_SETTINGS
        ),
      };
      persistSnapshotLocally(normalizedData);
      return {
        synced: json.synced !== false,
        syncError: json.syncError,
        transaction: json.transaction,
        member: json.member,
        data: normalizedData,
      };
    }
    return {
      synced: json.synced !== false,
      syncError: json.syncError,
      transaction: json.transaction,
      member: json.member,
    };
  } catch (err) {
    const localResult = computeUpdatedMemberFromTx(loadLocalMembers(), tx);
    if (localResult.updatedMember) {
      saveLocalMembers(localResult.updatedList);
    }

    if (err instanceof BackendUnavailableError) {
      const url = getSavedGasUrl();
      if (url) {
        try {
          const gasTxRes = await directGasPost(url, {
            action: 'addTransaction',
            transaction: cleanTx,
          });
          if (localResult.updatedMember) {
            const remoteMem = (gasTxRes?.member || null) as Record<string, unknown> | null;
            const alreadyUpdated =
              remoteMem &&
              Number(remoteMem.Akumulasi_Cup) === localResult.updatedMember.Akumulasi_Cup &&
              Number(remoteMem.Total_Transaksi ?? -1) ===
                (localResult.updatedMember.Total_Transaksi ?? 0);
            if (!alreadyUpdated) {
              await directGasPost(url, {
                action: 'saveMember',
                item: localResult.updatedMember,
              });
            }
          }
          return { synced: true, member: localResult.updatedMember };
        } catch (gasErr) {
          if (localResult.updatedMember) {
            setHasLocalMasterEdits(true);
          }
          const pending = loadPendingTransactions();
          savePendingTransactions([{ ...tx, syncPending: true }, ...pending]);
          return {
            synced: false,
            syncError:
              gasErr instanceof Error
                ? gasErr.message
                : 'Gagal mengirim transaksi / update data member ke Google Sheets.',
            member: localResult.updatedMember,
          };
        }
      }
      return {
        synced: false,
        member: localResult.updatedMember,
      };
    }

    if (localResult.updatedMember) {
      setHasLocalMasterEdits(true);
    }
    const pending = loadPendingTransactions();
    savePendingTransactions([{ ...tx, syncPending: true }, ...pending]);
    return {
      synced: false,
      syncError:
        err instanceof Error
          ? err.message
          : 'Koneksi ke server / Google Sheets gagal. Data disimpan lokal sementara.',
      member: localResult.updatedMember,
    };
  }
}
