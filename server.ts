import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import type { Request, Response } from 'express';

dotenv.config();

type MenuCategory = 'Coffee' | 'Non-Coffee' | 'Snack';
type MenuStatus = 'Aktif' | 'Habis';
type DiscountType = 'Nominal' | 'Persentase';
type PromoStatus = 'Aktif' | 'Nonaktif';

interface MenuItem {
  ID_Menu: string;
  Nama_Menu: string;
  Kategori: MenuCategory;
  Harga: number;
  Status_Aktif: MenuStatus;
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
  syncPending?: boolean;
}

interface StoreSettings {
  Logo_URL: string;
  Owner_PIN: string;
  Alamat_Toko: string;
  Footer_Struk: string;
}

interface ServerState {
  version: number;
  gasUrl: string;
  menu: MenuItem[];
  promo: PromoItem[];
  transaksi: TransactionRecord[];
  pengaturan: StoreSettings;
  lastSync: string;
}

const DEFAULT_MENU: MenuItem[] = [
  { ID_Menu: 'MNU-001', Nama_Menu: 'Kopi Tubruk', Kategori: 'Coffee', Harga: 10000, Status_Aktif: 'Aktif' },
  { ID_Menu: 'MNU-002', Nama_Menu: 'Milk Coffee', Kategori: 'Coffee', Harga: 12000, Status_Aktif: 'Aktif' },
  { ID_Menu: 'MNU-003', Nama_Menu: 'Brown Sugar Coffee B', Kategori: 'Coffee', Harga: 15000, Status_Aktif: 'Aktif' },
  { ID_Menu: 'MNU-004', Nama_Menu: 'Huzelnut Coffee B', Kategori: 'Coffee', Harga: 20000, Status_Aktif: 'Aktif' },
  { ID_Menu: 'MNU-005', Nama_Menu: 'Butterschot Coffee B', Kategori: 'Coffee', Harga: 22000, Status_Aktif: 'Aktif' },
  { ID_Menu: 'MNU-006', Nama_Menu: 'Choklat Huzelnut Coffee B', Kategori: 'Coffee', Harga: 15000, Status_Aktif: 'Aktif' },
  { ID_Menu: 'MNU-007', Nama_Menu: 'Choklat Coffee B', Kategori: 'Non-Coffee', Harga: 12000, Status_Aktif: 'Aktif' },
  { ID_Menu: 'MNU-008', Nama_Menu: 'Matcha Coffee B', Kategori: 'Non-Coffee', Harga: 15000, Status_Aktif: 'Aktif' },
];

const DEFAULT_SETTINGS: StoreSettings = {
  Logo_URL: '',
  Owner_PIN: '1234',
  Alamat_Toko: 'Coffee B · Jam Operasional 08.00 - 22.00 WIB',
  Footer_Struk: 'Terima kasih telah berkunjung ke Coffee B!',
};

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
        gasUrl: typeof parsed.gasUrl === 'string' ? parsed.gasUrl : '',
        menu: Array.isArray(parsed.menu) ? parsed.menu : DEFAULT_MENU,
        promo: Array.isArray(parsed.promo) ? parsed.promo : [],
        transaksi: Array.isArray(parsed.transaksi) ? parsed.transaksi : [],
        pengaturan: {
          ...DEFAULT_SETTINGS,
          ...(parsed.pengaturan || {}),
        },
        lastSync: typeof parsed.lastSync === 'string' ? parsed.lastSync : '',
      };
    }
  } catch {
    // Fallback to clean defaults
  }
  return {
    version: 1,
    gasUrl: '',
    menu: [...DEFAULT_MENU],
    promo: [],
    transaksi: [],
    pengaturan: { ...DEFAULT_SETTINGS },
    lastSync: '',
  };
}

let state: ServerState = loadInitialState();
let lastMutationAt = 0;
let activeMutationCount = 0;
let isSyncingSheets = false;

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

function getPublicState(): ServerState {
  return {
    version: state.version,
    gasUrl: state.gasUrl,
    menu: state.menu,
    promo: state.promo,
    transaksi: state.transaksi,
    pengaturan: state.pengaturan,
    lastSync: state.lastSync,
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
  state.version += 1;
  persistState();
  broadcastState();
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
  return parsed.toString();
}

function verifyOwnerPin(providedPin: string): boolean {
  const expected = String(state.pengaturan.Owner_PIN || '1234').trim();
  const actual = String(providedPin || '').trim();
  const bufA = Buffer.from(expected, 'utf8');
  const bufB = Buffer.from(actual, 'utf8');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

async function gasGetAll(url: string): Promise<{
  menu: MenuItem[];
  promo: PromoItem[];
  transaksi: TransactionRecord[];
  pengaturan: Partial<StoreSettings>;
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
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: Gagal membaca Google Sheets.`);
  }
  const json = (await res.json()) as {
    status?: string;
    message?: string;
    data?: {
      menu?: MenuItem[];
      promo?: PromoItem[];
      transaksi?: TransactionRecord[];
      pengaturan?: Partial<StoreSettings>;
    };
  };
  if (json.status === 'error' || !json.data) {
    throw new Error(json.message || 'Respon Google Apps Script tidak valid.');
  }
  return {
    menu: Array.isArray(json.data.menu) ? json.data.menu : [],
    promo: Array.isArray(json.data.promo) ? json.data.promo : [],
    transaksi: Array.isArray(json.data.transaksi) ? json.data.transaksi : [],
    pengaturan: json.data.pengaturan || {},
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
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: Gagal mengirim ke Google Sheets.`);
  }
  const json = (await res.json()) as Record<string, unknown>;
  if (json.status === 'error') {
    throw new Error(String(json.message || 'Gagal menyimpan ke Google Sheets.'));
  }
  return json;
}

function computeContentFingerprint(s: {
  menu: MenuItem[];
  promo: PromoItem[];
  transaksi: TransactionRecord[];
  pengaturan: StoreSettings;
}): string {
  return JSON.stringify({
    menu: s.menu,
    promo: s.promo,
    transaksi: s.transaksi,
    pengaturan: s.pengaturan,
  });
}

async function syncWithGoogleSheets(options?: {
  urlOverride?: string;
  broadcastIfChanged?: boolean;
}): Promise<{ syncedPendingCount: number; changed: boolean }> {
  if (isSyncingSheets) {
    return { syncedPendingCount: 0, changed: false };
  }
  const targetUrl = validateGasUrl(options?.urlOverride ?? state.gasUrl);
  if (!targetUrl) {
    throw new Error('URL Google Apps Script belum diatur.');
  }

  isSyncingSheets = true;
  try {
    // Flush any transactions queued while Sheets was unreachable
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

    const remote = await gasGetAll(targetUrl);
    const nextSettings: StoreSettings = {
      ...DEFAULT_SETTINGS,
      ...remote.pengaturan,
    };

    const stillPending = state.transaksi.filter((t) => t.syncPending);
    const mergedTx = [
      ...stillPending,
      ...remote.transaksi.map((t) => ({ ...t, syncPending: false })),
    ].filter((t, idx, arr) => arr.findIndex((x) => x.No_Invoice === t.No_Invoice) === idx);

    const prevFingerprint = computeContentFingerprint(state);
    const nextFingerprint = computeContentFingerprint({
      menu: remote.menu,
      promo: remote.promo,
      transaksi: mergedTx,
      pengaturan: nextSettings,
    });

    const changed = prevFingerprint !== nextFingerprint || state.gasUrl !== targetUrl;

    state.gasUrl = targetUrl;
    state.menu = remote.menu;
    state.promo = remote.promo;
    state.transaksi = mergedTx;
    state.pengaturan = nextSettings;
    state.lastSync = new Date().toISOString();

    if (changed) {
      bumpVersionAndBroadcast();
    } else if (options?.broadcastIfChanged === false) {
      persistState();
    } else {
      persistState();
    }

    return { syncedPendingCount, changed };
  } finally {
    isSyncingSheets = false;
  }
}

function normalizeMenuItem(raw: Partial<MenuItem>): MenuItem {
  const category: MenuCategory =
    raw.Kategori === 'Non-Coffee' || raw.Kategori === 'Snack' ? raw.Kategori : 'Coffee';
  const status: MenuStatus = raw.Status_Aktif === 'Habis' ? 'Habis' : 'Aktif';
  const id = String(raw.ID_Menu || '').trim() || `MNU-${Date.now().toString(36).toUpperCase()}`;
  const name = String(raw.Nama_Menu || '').trim();
  const price = Math.max(0, Math.round(Number(raw.Harga || 0)));
  if (!name || price <= 0) {
    throw new Error('Nama menu dan harga (> 0) wajib diisi.');
  }
  return {
    ID_Menu: id,
    Nama_Menu: name,
    Kategori: category,
    Harga: price,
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

function normalizeTransaction(raw: Partial<TransactionRecord>): TransactionRecord {
  const invoice = String(raw.No_Invoice || '').trim();
  if (!invoice) {
    throw new Error('Nomor invoice transaksi wajib ada.');
  }
  return {
    No_Invoice: invoice,
    Tanggal: String(raw.Tanggal || ''),
    Jam: String(raw.Jam || ''),
    Shift: String(raw.Shift || ''),
    Nama_Kasir: String(raw.Nama_Kasir || ''),
    Tipe_Pesanan: String(raw.Tipe_Pesanan || 'Dine-In'),
    Meja_Area: String(raw.Meja_Area || ''),
    Detail_Item: String(raw.Detail_Item || ''),
    Total_Qty: Number(raw.Total_Qty || 0),
    Subtotal: Number(raw.Subtotal || 0),
    Nama_Promo: String(raw.Nama_Promo || '-'),
    Nilai_Diskon: Number(raw.Nilai_Diskon || 0),
    Total_Akhir: Number(raw.Total_Akhir || 0),
    Metode_Bayar: String(raw.Metode_Bayar || 'Tunai'),
    Uang_Bayar: Number(raw.Uang_Bayar || 0),
    Kembalian: Number(raw.Kembalian || 0),
    syncPending: Boolean(raw.syncPending),
  };
}

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // SSE Real-Time Stream for all connected cashiers & owners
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

  app.get('/api/pos/state', (_req: Request, res: Response) => {
    res.json({ status: 'ok', data: getPublicState() });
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

      // Idempotent insert by No_Invoice
      const exists = state.transaksi.some((t) => t.No_Invoice === tx.No_Invoice);
      if (!exists) {
        state.transaksi = [{ ...tx, syncPending: Boolean(state.gasUrl) }, ...state.transaksi];
        lastMutationAt = Date.now();
        bumpVersionAndBroadcast();
      }

      let synced = false;
      if (state.gasUrl) {
        activeMutationCount += 1;
        try {
          const cleanTx = { ...tx };
          delete cleanTx.syncPending;
          await gasPost(state.gasUrl, { action: 'addTransaction', transaction: cleanTx });
          state.transaksi = state.transaksi.map((t) =>
            t.No_Invoice === tx.No_Invoice ? { ...t, syncPending: false } : t
          );
          state.lastSync = new Date().toISOString();
          synced = true;
          bumpVersionAndBroadcast();
        } catch {
          synced = false;
        } finally {
          activeMutationCount = Math.max(0, activeMutationCount - 1);
        }
      }

      res.json({
        status: 'ok',
        synced,
        data: getPublicState(),
      });
    } catch (err) {
      res.status(400).json({
        status: 'error',
        message: err instanceof Error ? err.message : 'Transaksi tidak valid.',
      });
    }
  });

  app.post('/api/pos/action', async (req: Request, res: Response) => {
    const providedPin = String(req.header('x-owner-pin') || (req.body as { ownerPin?: string })?.ownerPin || '');
    if (!verifyOwnerPin(providedPin)) {
      res.status(401).json({ status: 'error', message: 'PIN Owner diperlukan atau salah.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const action = String(body.action || '');
    lastMutationAt = Date.now();
    activeMutationCount += 1;

    try {
      if (action === 'saveMenu') {
        const item = normalizeMenuItem((body.item as Partial<MenuItem>) || {});
        const idx = state.menu.findIndex((m) => m.ID_Menu === item.ID_Menu);
        if (idx >= 0) {
          state.menu = state.menu.map((m, i) => (i === idx ? item : m));
        } else {
          state.menu = [...state.menu, item];
        }
        bumpVersionAndBroadcast();

        let synced = false;
        if (state.gasUrl) {
          try {
            await gasPost(state.gasUrl, { action: 'saveMenu', item });
            state.lastSync = new Date().toISOString();
            persistState();
            synced = true;
          } catch {
            synced = false;
          }
        }
        res.json({ status: 'ok', synced, item, data: getPublicState() });
        return;
      }

      if (action === 'toggleMenuStatus') {
        const id = String(body.id || '').trim();
        const nextStatus: MenuStatus = body.status === 'Habis' ? 'Habis' : 'Aktif';
        state.menu = state.menu.map((m) =>
          m.ID_Menu === id ? { ...m, Status_Aktif: nextStatus } : m
        );
        bumpVersionAndBroadcast();

        let synced = false;
        if (state.gasUrl) {
          try {
            await gasPost(state.gasUrl, { action: 'toggleMenuStatus', id, status: nextStatus });
            state.lastSync = new Date().toISOString();
            persistState();
            synced = true;
          } catch {
            synced = false;
          }
        }
        res.json({ status: 'ok', synced, data: getPublicState() });
        return;
      }

      if (action === 'deleteMenu') {
        const id = String(body.id || '').trim();
        state.menu = state.menu.filter((m) => m.ID_Menu.trim() !== id);
        bumpVersionAndBroadcast();

        let synced = false;
        if (state.gasUrl) {
          try {
            await gasPost(state.gasUrl, { action: 'deleteMenu', id });
            state.lastSync = new Date().toISOString();
            persistState();
            synced = true;
          } catch {
            synced = false;
          }
        }
        res.json({ status: 'ok', synced, data: getPublicState() });
        return;
      }

      if (action === 'savePromo') {
        const item = normalizePromoItem((body.item as Partial<PromoItem>) || {});
        const idx = state.promo.findIndex((p) => p.ID_Promo === item.ID_Promo);
        if (idx >= 0) {
          state.promo = state.promo.map((p, i) => (i === idx ? item : p));
        } else {
          state.promo = [...state.promo, item];
        }
        bumpVersionAndBroadcast();

        let synced = false;
        if (state.gasUrl) {
          try {
            await gasPost(state.gasUrl, { action: 'savePromo', item });
            state.lastSync = new Date().toISOString();
            persistState();
            synced = true;
          } catch {
            synced = false;
          }
        }
        res.json({ status: 'ok', synced, item, data: getPublicState() });
        return;
      }

      if (action === 'togglePromoStatus') {
        const id = String(body.id || '').trim();
        const nextStatus: PromoStatus = body.status === 'Nonaktif' ? 'Nonaktif' : 'Aktif';
        state.promo = state.promo.map((p) =>
          p.ID_Promo === id ? { ...p, Status_Aktif: nextStatus } : p
        );
        bumpVersionAndBroadcast();

        let synced = false;
        if (state.gasUrl) {
          try {
            await gasPost(state.gasUrl, { action: 'togglePromoStatus', id, status: nextStatus });
            state.lastSync = new Date().toISOString();
            persistState();
            synced = true;
          } catch {
            synced = false;
          }
        }
        res.json({ status: 'ok', synced, data: getPublicState() });
        return;
      }

      if (action === 'deletePromo') {
        const id = String(body.id || '').trim();
        state.promo = state.promo.filter((p) => p.ID_Promo.trim() !== id);
        bumpVersionAndBroadcast();

        let synced = false;
        if (state.gasUrl) {
          try {
            await gasPost(state.gasUrl, { action: 'deletePromo', id });
            state.lastSync = new Date().toISOString();
            persistState();
            synced = true;
          } catch {
            synced = false;
          }
        }
        res.json({ status: 'ok', synced, data: getPublicState() });
        return;
      }

      if (action === 'saveSettings') {
        const rawSettings = (body.settings as Partial<StoreSettings>) || {};
        const nextSettings: StoreSettings = {
          Logo_URL: String(rawSettings.Logo_URL ?? state.pengaturan.Logo_URL).trim(),
          Owner_PIN: String(rawSettings.Owner_PIN || state.pengaturan.Owner_PIN || '1234').trim() || '1234',
          Alamat_Toko:
            String(rawSettings.Alamat_Toko ?? state.pengaturan.Alamat_Toko).trim() ||
            DEFAULT_SETTINGS.Alamat_Toko,
          Footer_Struk:
            String(rawSettings.Footer_Struk ?? state.pengaturan.Footer_Struk).trim() ||
            DEFAULT_SETTINGS.Footer_Struk,
        };
        state.pengaturan = nextSettings;
        bumpVersionAndBroadcast();

        let synced = false;
        if (state.gasUrl) {
          try {
            await gasPost(state.gasUrl, { action: 'saveSettings', settings: nextSettings });
            state.lastSync = new Date().toISOString();
            persistState();
            synced = true;
          } catch {
            synced = false;
          }
        }
        res.json({ status: 'ok', synced, data: getPublicState() });
        return;
      }

      if (action === 'setGasUrl') {
        const validated = validateGasUrl(String(body.gasUrl || ''));
        state.gasUrl = validated;
        bumpVersionAndBroadcast();
        res.json({ status: 'ok', data: getPublicState() });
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
        const result = await syncWithGoogleSheets({
          urlOverride: validated,
          broadcastIfChanged: true,
        });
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

  // Periodic background sync from Google Sheets while clients are connected
  // so direct edits in the Google Sheet propagate automatically to all devices.
  setInterval(() => {
    if (!state.gasUrl || sseClients.size === 0) return;
    if (activeMutationCount > 0 || isSyncingSheets) return;
    if (Date.now() - lastMutationAt < 5000) return;
    syncWithGoogleSheets({ broadcastIfChanged: true }).catch(() => {
      // Silent background retry
    });
  }, 4000);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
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
  app.listen(port, '0.0.0.0', () => {
    console.log(`Coffee B POS server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Coffee B server:', err);
  process.exit(1);
});
