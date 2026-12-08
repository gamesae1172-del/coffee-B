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

export interface SyncedBundle {
  menu: MenuItem[];
  promo: PromoItem[];
  transaksi: TransactionRecord[];
  pengaturan: StoreSettings;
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

function loadPendingMutations(): Array<Record<string, unknown>> {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.PENDING_MUTATIONS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function savePendingMutations(items: Array<Record<string, unknown>>): void {
  localStorage.setItem(STORAGE_KEYS.PENDING_MUTATIONS, JSON.stringify(items));
}

function enqueuePendingMutation(payload: Record<string, unknown>): void {
  const existing = loadPendingMutations();
  existing.push(payload);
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

async function gasGet<T>(url: string, action: string): Promise<T> {
  const separator = url.includes('?') ? '&' : '?';
  const endpoint = `${url}${separator}action=${encodeURIComponent(action)}&_t=${Date.now()}`;
  const response = await fetch(endpoint, {
    method: 'GET',
    redirect: 'follow',
    cache: 'no-store',
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: Gagal menghubungi Google Apps Script.`);
  }
  const json = await response.json();
  if (json.status === 'error') {
    throw new Error(json.message || 'Terjadi kesalahan pada Google Apps Script.');
  }
  return json as T;
}

async function gasPost<T>(url: string, payload: Record<string, unknown>): Promise<T> {
  // Using text/plain avoids CORS preflight (OPTIONS) which GAS Web Apps do not support
  const response = await fetch(url, {
    method: 'POST',
    redirect: 'follow',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}: Gagal mengirim data ke Google Sheets.`);
  }
  const json = await response.json();
  if (json.status === 'error') {
    throw new Error(json.message || 'Terjadi kesalahan saat menyimpan ke Google Sheets.');
  }
  return json as T;
}

export async function testAndSyncAll(customUrl?: string): Promise<{
  bundle: SyncedBundle;
  syncedPendingCount: number;
}> {
  const url = (customUrl ?? getSavedGasUrl()).trim();
  if (!url) {
    throw new Error('URL Google Apps Script Web App belum diisi.');
  }

  // 1. Flush any queued owner menu/promo/settings mutations BEFORE reading Sheets
  const pendingMutations = loadPendingMutations();
  const remainingMutations: Array<Record<string, unknown>> = [];
  for (let i = 0; i < pendingMutations.length; i++) {
    try {
      await gasPost(url, pendingMutations[i]);
    } catch {
      remainingMutations.push(...pendingMutations.slice(i));
      break;
    }
  }
  savePendingMutations(remainingMutations);

  // 2. Flush any pending offline transactions to Google Sheets
  const pending = loadPendingTransactions();
  let syncedPendingCount = 0;
  const remainingPending: TransactionRecord[] = [];

  for (const tx of pending) {
    try {
      const cleanTx = { ...tx };
      delete cleanTx.syncPending;
      delete cleanTx.itemsSnapshot;
      delete cleanTx.promoDiscountAmount;
      delete cleanTx.manualDiscountAmount;
      await gasPost(url, { action: 'addTransaction', transaction: cleanTx });
      syncedPendingCount += 1;
    } catch {
      remainingPending.push(tx);
    }
  }
  savePendingTransactions(remainingPending);

  // 3. Pull complete fresh state from Google Sheets
  const res = await gasGet<{ status: string; data: SyncedBundle }>(url, 'getAll');
  const remoteMenu = Array.isArray(res.data.menu) ? res.data.menu : [];
  const remotePromo = Array.isArray(res.data.promo) ? res.data.promo : [];
  const remoteSettings: StoreSettings = {
    ...DEFAULT_STORE_SETTINGS,
    ...(res.data.pengaturan || {}),
  };

  // Merge remote transactions with any remaining unsynced local ones
  const remoteTx = res.data.transaksi || [];
  const mergedTx = [
    ...remainingPending.map((t) => ({ ...t, syncPending: true })),
    ...remoteTx,
  ].filter((t, idx, arr) => arr.findIndex((x) => x.No_Invoice === t.No_Invoice) === idx);

  saveLocalMenu(remoteMenu);
  saveLocalPromo(remotePromo);
  saveLocalTransactions(mergedTx);
  saveLocalSettings(remoteSettings);
  localStorage.setItem(STORAGE_KEYS.LAST_SYNC, new Date().toISOString());

  return {
    bundle: {
      menu: remoteMenu,
      promo: remotePromo,
      transaksi: mergedTx,
      pengaturan: remoteSettings,
    },
    syncedPendingCount,
  };
}

export async function apiSaveMenu(item: MenuItem): Promise<{ item: MenuItem; synced: boolean }> {
  const url = getSavedGasUrl();
  const payload = { action: 'saveMenu', item };
  if (!url) {
    return { item, synced: false };
  }
  try {
    const res = await gasPost<{ status: string; item: MenuItem }>(url, payload);
    return { item: res.item || item, synced: true };
  } catch {
    enqueuePendingMutation(payload);
    return { item, synced: false };
  }
}

export async function apiToggleMenuStatus(
  id: string,
  status: MenuStatus
): Promise<{ synced: boolean }> {
  const url = getSavedGasUrl();
  const payload = { action: 'toggleMenuStatus', id, status };
  if (!url) return { synced: false };
  try {
    await gasPost(url, payload);
    return { synced: true };
  } catch {
    enqueuePendingMutation(payload);
    return { synced: false };
  }
}

export async function apiDeleteMenu(id: string): Promise<{ synced: boolean }> {
  const url = getSavedGasUrl();
  const payload = { action: 'deleteMenu', id };
  if (!url) return { synced: false };
  try {
    await gasPost(url, payload);
    return { synced: true };
  } catch {
    enqueuePendingMutation(payload);
    return { synced: false };
  }
}

export async function apiSavePromo(item: PromoItem): Promise<{ item: PromoItem; synced: boolean }> {
  const url = getSavedGasUrl();
  const payload = { action: 'savePromo', item };
  if (!url) {
    return { item, synced: false };
  }
  try {
    const res = await gasPost<{ status: string; item: PromoItem }>(url, payload);
    return { item: res.item || item, synced: true };
  } catch {
    enqueuePendingMutation(payload);
    return { item, synced: false };
  }
}

export async function apiTogglePromoStatus(
  id: string,
  status: PromoStatus
): Promise<{ synced: boolean }> {
  const url = getSavedGasUrl();
  const payload = { action: 'togglePromoStatus', id, status };
  if (!url) return { synced: false };
  try {
    await gasPost(url, payload);
    return { synced: true };
  } catch {
    enqueuePendingMutation(payload);
    return { synced: false };
  }
}

export async function apiDeletePromo(id: string): Promise<{ synced: boolean }> {
  const url = getSavedGasUrl();
  const payload = { action: 'deletePromo', id };
  if (!url) return { synced: false };
  try {
    await gasPost(url, payload);
    return { synced: true };
  } catch {
    enqueuePendingMutation(payload);
    return { synced: false };
  }
}

export async function apiAddTransaction(
  tx: TransactionRecord
): Promise<{ synced: boolean }> {
  const url = getSavedGasUrl();
  const payloadTx = {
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

  if (!url) {
    const pending = loadPendingTransactions();
    savePendingTransactions([{ ...tx, syncPending: true }, ...pending]);
    return { synced: false };
  }

  try {
    await gasPost(url, { action: 'addTransaction', transaction: payloadTx });
    return { synced: true };
  } catch {
    const pending = loadPendingTransactions();
    savePendingTransactions([{ ...tx, syncPending: true }, ...pending]);
    return { synced: false };
  }
}

export async function apiSaveSettings(
  settings: StoreSettings
): Promise<{ synced: boolean }> {
  saveLocalSettings(settings);
  const url = getSavedGasUrl();
  const payload = { action: 'saveSettings', settings };
  if (!url) return { synced: false };
  try {
    await gasPost(url, payload);
    return { synced: true };
  } catch {
    enqueuePendingMutation(payload);
    return { synced: false };
  }
}
