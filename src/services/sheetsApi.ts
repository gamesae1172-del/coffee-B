import {
  DEFAULT_MENU_DATA,
  DEFAULT_STORE_SETTINGS,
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
  PENDING_TX: 'coffeeb_pending_tx',
  PENDING_MUTATIONS: 'coffeeb_pending_mutations',
  SETTINGS: 'coffeeb_settings',
  LAST_SYNC: 'coffeeb_last_sync',
};

const SYNC_CHANNEL_NAME = 'coffeeb_pos_sync';

export interface ServerSnapshot {
  version: number;
  gasUrl: string;
  menu: MenuItem[];
  promo: PromoItem[];
  transaksi: TransactionRecord[];
  pengaturan: StoreSettings;
  lastSync: string;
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

interface QueuedOwnerMutation {
  ownerPin: string;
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

function enqueuePendingMutation(ownerPin: string, body: Record<string, unknown>): void {
  const existing = loadPendingMutations();
  existing.push({ ownerPin, body });
  savePendingMutations(existing);
}

export function loadLocalSettings(): StoreSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SETTINGS);
    if (!raw) return DEFAULT_STORE_SETTINGS;
    return { ...DEFAULT_STORE_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_STORE_SETTINGS;
  }
}

export function saveLocalSettings(settings: StoreSettings): void {
  localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
  broadcastLocalSync('settings');
}

export function persistSnapshotLocally(snap: ServerSnapshot): void {
  saveGasUrl(snap.gasUrl || '');
  saveLocalMenu(Array.isArray(snap.menu) ? snap.menu : []);
  saveLocalPromo(Array.isArray(snap.promo) ? snap.promo : []);
  saveLocalTransactions(Array.isArray(snap.transaksi) ? snap.transaksi : []);
  saveLocalSettings({ ...DEFAULT_STORE_SETTINGS, ...(snap.pengaturan || {}) });
  if (snap.lastSync) {
    saveLastSyncTime(snap.lastSync);
  }
}

export function subscribeServerStream(
  onSnapshot: (snap: ServerSnapshot) => void
): () => void {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined') {
    return () => {};
  }

  let es: EventSource | null = null;
  let closed = false;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;

  const connect = () => {
    if (closed) return;
    es = new EventSource('/api/sync/stream');
    es.addEventListener('state', (evt) => {
      try {
        const snap = JSON.parse((evt as MessageEvent).data) as ServerSnapshot;
        onSnapshot(snap);
      } catch {
        // Ignore malformed frame
      }
    });
    es.onerror = () => {
      if (es) {
        es.close();
        es = null;
      }
      if (!closed && !retryTimer) {
        retryTimer = setTimeout(() => {
          retryTimer = null;
          connect();
        }, 2500);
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

export async function fetchServerState(): Promise<ServerSnapshot> {
  const res = await fetch('/api/pos/state', { cache: 'no-store' });
  const json = (await res.json()) as { status: string; data?: ServerSnapshot; message?: string };
  if (!res.ok || json.status === 'error' || !json.data) {
    throw new Error(json.message || 'Gagal memuat data dari server.');
  }
  return json.data;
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
        headers: {
          'Content-Type': 'application/json',
          'X-Owner-Pin': item.ownerPin,
        },
        body: JSON.stringify(item.body),
      });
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

  return flushedCount;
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
    const json = (await res.json()) as { status: string; message?: string };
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
  ownerPin?: string;
}): Promise<{
  snapshot: ServerSnapshot;
  syncedPendingCount: number;
}> {
  const localFlushed = await flushOfflineQueues();

  if (options?.gasUrl !== undefined && options?.ownerPin) {
    const res = await fetch('/api/pos/action', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Owner-Pin': options.ownerPin,
      },
      body: JSON.stringify({
        action: 'testAndSync',
        gasUrl: options.gasUrl.trim(),
      }),
    });
    const json = (await res.json()) as {
      status: string;
      message?: string;
      syncedPendingCount?: number;
      data?: ServerSnapshot;
    };
    if (!res.ok || json.status === 'error' || !json.data) {
      throw new Error(json.message || 'Gagal menghubungi Web App URL.');
    }
    persistSnapshotLocally(json.data);
    return {
      snapshot: json.data,
      syncedPendingCount: (json.syncedPendingCount || 0) + localFlushed,
    };
  }

  const res = await fetch('/api/pos/sync', { method: 'POST' });
  const json = (await res.json()) as {
    status: string;
    message?: string;
    syncedPendingCount?: number;
    data?: ServerSnapshot;
  };
  if (!res.ok || json.status === 'error' || !json.data) {
    throw new Error(json.message || 'Gagal menyinkronkan Google Sheets.');
  }
  persistSnapshotLocally(json.data);
  return {
    snapshot: json.data,
    syncedPendingCount: (json.syncedPendingCount || 0) + localFlushed,
  };
}

async function sendOwnerAction(
  ownerPin: string,
  body: Record<string, unknown>
): Promise<{ synced: boolean; data?: ServerSnapshot }> {
  try {
    const res = await fetch('/api/pos/action', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Owner-Pin': ownerPin,
      },
      body: JSON.stringify(body),
    });
    const json = (await res.json()) as {
      status: string;
      synced?: boolean;
      message?: string;
      data?: ServerSnapshot;
    };
    if (!res.ok || json.status === 'error') {
      throw new Error(json.message || 'Aksi ditolak server.');
    }
    if (json.data) {
      persistSnapshotLocally(json.data);
    }
    return { synced: true, data: json.data };
  } catch (err) {
    // Only queue locally on network/offline failure; propagate validation/PIN errors
    if (err instanceof TypeError) {
      enqueuePendingMutation(ownerPin, body);
      return { synced: false };
    }
    throw err;
  }
}

export async function apiSaveMenu(
  item: MenuItem,
  ownerPin: string
): Promise<{ synced: boolean }> {
  const res = await sendOwnerAction(ownerPin, { action: 'saveMenu', item });
  return { synced: res.synced };
}

export async function apiToggleMenuStatus(
  id: string,
  status: MenuStatus,
  ownerPin: string
): Promise<{ synced: boolean }> {
  const res = await sendOwnerAction(ownerPin, {
    action: 'toggleMenuStatus',
    id,
    status,
  });
  return { synced: res.synced };
}

export async function apiDeleteMenu(
  id: string,
  ownerPin: string
): Promise<{ synced: boolean }> {
  const res = await sendOwnerAction(ownerPin, { action: 'deleteMenu', id });
  return { synced: res.synced };
}

export async function apiSavePromo(
  item: PromoItem,
  ownerPin: string
): Promise<{ synced: boolean }> {
  const res = await sendOwnerAction(ownerPin, { action: 'savePromo', item });
  return { synced: res.synced };
}

export async function apiTogglePromoStatus(
  id: string,
  status: PromoStatus,
  ownerPin: string
): Promise<{ synced: boolean }> {
  const res = await sendOwnerAction(ownerPin, {
    action: 'togglePromoStatus',
    id,
    status,
  });
  return { synced: res.synced };
}

export async function apiDeletePromo(
  id: string,
  ownerPin: string
): Promise<{ synced: boolean }> {
  const res = await sendOwnerAction(ownerPin, { action: 'deletePromo', id });
  return { synced: res.synced };
}

export async function apiSaveSettings(
  settings: StoreSettings,
  ownerPin: string
): Promise<{ synced: boolean }> {
  const res = await sendOwnerAction(ownerPin, {
    action: 'saveSettings',
    settings,
  });
  return { synced: res.synced };
}

export async function apiSetGasUrl(
  gasUrl: string,
  ownerPin: string
): Promise<{ synced: boolean }> {
  const res = await sendOwnerAction(ownerPin, {
    action: 'setGasUrl',
    gasUrl: gasUrl.trim(),
  });
  return { synced: res.synced };
}

export async function apiAddTransaction(
  tx: TransactionRecord
): Promise<{ synced: boolean; data?: ServerSnapshot }> {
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
  };

  try {
    const res = await fetch('/api/pos/transaction', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transaction: cleanTx }),
    });
    const json = (await res.json()) as {
      status: string;
      synced?: boolean;
      data?: ServerSnapshot;
    };
    if (!res.ok || json.status === 'error') {
      throw new Error('Server gagal menyimpan transaksi.');
    }
    if (json.data) {
      persistSnapshotLocally(json.data);
    }
    return { synced: true, data: json.data };
  } catch {
    const pending = loadPendingTransactions();
    savePendingTransactions([{ ...tx, syncPending: true }, ...pending]);
    return { synced: false };
  }
}
