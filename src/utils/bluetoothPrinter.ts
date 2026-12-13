import { useEffect, useState } from 'react';
import { StoreSettings, TransactionRecord } from '../types/pos';
import { formatRupiah } from './formatters';

interface BluetoothRemoteGATTCharacteristicLike {
  properties: {
    write?: boolean;
    writeWithoutResponse?: boolean;
  };
  writeValueWithResponse?: (value: BufferSource) => Promise<void>;
  writeValueWithoutResponse?: (value: BufferSource) => Promise<void>;
  writeValue: (value: BufferSource) => Promise<void>;
}

interface BluetoothDeviceLike {
  id: string;
  name?: string;
  gatt?: {
    connected: boolean;
    connect: () => Promise<{
      getPrimaryService: (uuid: string) => Promise<{
        getCharacteristics: () => Promise<BluetoothRemoteGATTCharacteristicLike[]>;
      }>;
      getPrimaryServices: () => Promise<
        Array<{
          getCharacteristics: () => Promise<BluetoothRemoteGATTCharacteristicLike[]>;
        }>
      >;
    }>;
    disconnect: () => void;
  };
  addEventListener: (type: string, listener: () => void) => void;
}

export interface BluetoothPrinterState {
  supported: boolean;
  connected: boolean;
  connecting: boolean;
  printing: boolean;
  deviceName: string;
  error: string;
}

const PRINTER_SERVICE_UUIDS = [
  '000018f0-0000-1000-8000-00805f9b34fb',
  '49535343-fe7d-4ae5-8fa9-9fafd205e455',
  '0000ff00-0000-1000-8000-00805f9b34fb',
  'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
  '0000ae30-0000-1000-8000-00805f9b34fb',
  '0000fee7-0000-1000-8000-00805f9b34fb',
];

let activeDevice: BluetoothDeviceLike | null = null;
let activeCharacteristic: BluetoothRemoteGATTCharacteristicLike | null = null;

function isWebBluetoothSupported(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    'bluetooth' in navigator &&
    typeof (navigator as unknown as { bluetooth?: { requestDevice?: unknown } }).bluetooth
      ?.requestDevice === 'function'
  );
}

let currentState: BluetoothPrinterState = {
  supported: isWebBluetoothSupported(),
  connected: false,
  connecting: false,
  printing: false,
  deviceName: '',
  error: '',
};

const listeners = new Set<(s: BluetoothPrinterState) => void>();

function updateState(patch: Partial<BluetoothPrinterState>) {
  currentState = {
    ...currentState,
    supported: isWebBluetoothSupported(),
    ...patch,
  };
  listeners.forEach((cb) => cb(currentState));
}

export function useBluetoothPrinter() {
  const [state, setState] = useState<BluetoothPrinterState>(currentState);

  useEffect(() => {
    listeners.add(setState);
    setState(currentState);
    return () => {
      listeners.delete(setState);
    };
  }, []);

  return {
    ...state,
    connect: connectBluetoothPrinter,
    disconnect: disconnectBluetoothPrinter,
    printReceipt: printReceiptViaBluetooth,
    printTestPage: printTestPageViaBluetooth,
    clearError: () => updateState({ error: '' }),
  };
}

export async function connectBluetoothPrinter(): Promise<boolean> {
  if (!isWebBluetoothSupported()) {
    updateState({
      error:
        'Browser ini tidak mendukung Web Bluetooth. Gunakan Google Chrome di Android/Desktop lewat HTTPS atau cetak pakai mode Struk Browser.',
    });
    return false;
  }

  updateState({ connecting: true, error: '' });
  try {
    const bt = (
      navigator as unknown as {
        bluetooth: {
          requestDevice: (opts: Record<string, unknown>) => Promise<BluetoothDeviceLike>;
        };
      }
    ).bluetooth;

    const device = await bt.requestDevice({
      acceptAllDevices: true,
      optionalServices: PRINTER_SERVICE_UUIDS,
    });

    if (!device.gatt) {
      throw new Error('Perangkat Bluetooth tidak memiliki layanan GATT.');
    }

    const server = await device.gatt.connect();
    const services = await server.getPrimaryServices();

    let foundChar: BluetoothRemoteGATTCharacteristicLike | null = null;
    for (const service of services) {
      try {
        const chars = await service.getCharacteristics();
        for (const ch of chars) {
          if (ch.properties.write || ch.properties.writeWithoutResponse) {
            foundChar = ch;
            break;
          }
        }
        if (foundChar) break;
      } catch {
        // Skip restricted service
      }
    }

    if (!foundChar) {
      device.gatt.disconnect();
      throw new Error(
        'Karakteristik tulis printer tidak ditemukan. Pastikan perangkat yang dipilih adalah Printer Thermal Bluetooth (ESC/POS).'
      );
    }

    activeDevice = device;
    activeCharacteristic = foundChar;

    device.addEventListener('gattserverdisconnected', () => {
      activeCharacteristic = null;
      updateState({
        connected: false,
        deviceName: '',
      });
    });

    updateState({
      connected: true,
      connecting: false,
      deviceName: device.name || 'Printer Thermal Bluetooth',
      error: '',
    });
    return true;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    const canceled =
      msg.toLowerCase().includes('cancel') || msg.toLowerCase().includes('chosen');
    updateState({
      connecting: false,
      connected: false,
      error: canceled
        ? ''
        : msg || 'Gagal menyambungkan printer Bluetooth.',
    });
    return false;
  }
}

export function disconnectBluetoothPrinter(): void {
  try {
    if (activeDevice?.gatt?.connected) {
      activeDevice.gatt.disconnect();
    }
  } catch {
    // Ignore disconnect errors
  }
  activeDevice = null;
  activeCharacteristic = null;
  updateState({
    connected: false,
    deviceName: '',
    error: '',
  });
}

async function writeEscPosBytes(bytes: Uint8Array): Promise<void> {
  if (!activeDevice?.gatt?.connected || !activeCharacteristic) {
    throw new Error('Printer Bluetooth belum tersambung. Hubungkan di Pengaturan atau tombol Sambung.');
  }
  const chunkSize = 20;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    const chunk = bytes.slice(offset, offset + chunkSize);
    if (activeCharacteristic.properties.writeWithoutResponse && activeCharacteristic.writeValueWithoutResponse) {
      await activeCharacteristic.writeValueWithoutResponse(chunk);
    } else if (activeCharacteristic.writeValueWithResponse) {
      await activeCharacteristic.writeValueWithResponse(chunk);
    } else {
      await activeCharacteristic.writeValue(chunk);
    }
    await new Promise((r) => setTimeout(r, 15));
  }
}

function sanitizeAscii(text: string): string {
  return text
    .replace(/[·•]/g, '-')
    .replace(/[–—]/g, '-')
    .replace(/[^\x20-\x7E\n]/g, '');
}

function padTwoCol(left: string, right: string, width: number): string {
  const l = sanitizeAscii(left);
  const r = sanitizeAscii(right);
  const space = Math.max(1, width - l.length - r.length);
  if (l.length + r.length + 1 > width) {
    return `${l.slice(0, Math.max(1, width - r.length - 1))} ${r}`;
  }
  return `${l}${' '.repeat(space)}${r}`;
}

function wrapTextLines(text: string, width: number): string[] {
  const clean = sanitizeAscii(text).trim();
  if (!clean) return [];
  const words = clean.split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    if (!line) {
      line = w;
    } else if (line.length + 1 + w.length <= width) {
      line += ' ' + w;
    } else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  return lines;
}

class EscPosBuilder {
  private chunks: number[] = [];

  init() {
    this.chunks.push(0x1b, 0x40); // ESC @
    return this;
  }

  align(mode: 'left' | 'center' | 'right') {
    const code = mode === 'center' ? 1 : mode === 'right' ? 2 : 0;
    this.chunks.push(0x1b, 0x61, code);
    return this;
  }

  bold(on: boolean) {
    this.chunks.push(0x1b, 0x45, on ? 1 : 0);
    return this;
  }

  doubleSize(on: boolean) {
    this.chunks.push(0x1d, 0x21, on ? 0x11 : 0x00);
    return this;
  }

  textLine(str: string) {
    const clean = sanitizeAscii(str) + '\n';
    for (let i = 0; i < clean.length; i++) {
      this.chunks.push(clean.charCodeAt(i));
    }
    return this;
  }

  feed(lines: number = 3) {
    this.chunks.push(0x1b, 0x64, lines);
    return this;
  }

  cut() {
    this.chunks.push(0x1d, 0x56, 0x42, 0x00);
    return this;
  }

  build(): Uint8Array {
    return new Uint8Array(this.chunks);
  }
}

export async function printTestPageViaBluetooth(settings: StoreSettings): Promise<void> {
  updateState({ printing: true, error: '' });
  try {
    const width = settings.Lebar_Kertas === '80mm' ? 48 : 32;
    const sep = '-'.repeat(width);
    const b = new EscPosBuilder()
      .init()
      .align('center')
      .bold(true)
      .doubleSize(true)
      .textLine(settings.Nama_Toko || 'COFFEE B')
      .doubleSize(false)
      .bold(false);

    for (const l of wrapTextLines(settings.Alamat_Toko, width)) {
      b.textLine(l);
    }
    if (settings.Kontak_Toko) {
      b.textLine(settings.Kontak_Toko);
    }
    b.textLine(sep)
      .bold(true)
      .textLine('TES KONEKSI PRINTER BERHASIL')
      .bold(false)
      .textLine(`Lebar Kertas: ${settings.Lebar_Kertas}`)
      .textLine(`Waktu: ${new Date().toLocaleString('id-ID')}`)
      .textLine(sep)
      .textLine(settings.Footer_Struk || 'Coffee B POS')
      .feed(3)
      .cut();

    await writeEscPosBytes(b.build());
    updateState({ printing: false });
  } catch (err) {
    updateState({
      printing: false,
      error: err instanceof Error ? err.message : 'Gagal mencetak halaman tes.',
    });
    throw err;
  }
}

export async function printReceiptViaBluetooth(
  tx: TransactionRecord,
  settings: StoreSettings
): Promise<void> {
  updateState({ printing: true, error: '' });
  try {
    const width = settings.Lebar_Kertas === '80mm' ? 48 : 32;
    const sep = '-'.repeat(width);
    const b = new EscPosBuilder().init().align('center').bold(true).doubleSize(true);
    b.textLine(settings.Nama_Toko || 'COFFEE B').doubleSize(false).bold(false);

    for (const l of wrapTextLines(settings.Alamat_Toko, width)) {
      b.textLine(l);
    }
    if (settings.Kontak_Toko) {
      for (const l of wrapTextLines(settings.Kontak_Toko, width)) {
        b.textLine(l);
      }
    }
    if (settings.Header_Struk) {
      for (const l of wrapTextLines(settings.Header_Struk, width)) {
        b.textLine(l);
      }
    }

    b.align('left').textLine(sep);
    b.textLine(padTwoCol('No. Inv', tx.No_Invoice, width));
    b.textLine(padTwoCol('Waktu', `${tx.Tanggal} ${tx.Jam}`, width));

    if (settings.Tampilkan_Kasir) {
      b.textLine(padTwoCol('Kasir', tx.Nama_Kasir, width));
      b.textLine(padTwoCol('Shift', tx.Shift.split(' (')[0], width));
    }

    if (settings.Tampilkan_Pelanggan) {
      b.textLine(padTwoCol('Pesanan', tx.Tipe_Pesanan, width));
      if (tx.Meja_Area && tx.Meja_Area !== '-') {
        b.textLine(padTwoCol('Atas Nama', tx.Meja_Area, width));
      }
      if (tx.Tipe_Pelanggan === 'Member' && tx.Nama_Member && tx.Nama_Member !== '-') {
        const cup = tx.Akumulasi_Cup_Setelah ?? 0;
        const rewardTag = tx.Catatan_Reward ? ' (Free Cup Diklaim)' : '';
        for (const ml of wrapTextLines(
          `Member: ${tx.Nama_Member} | Cup: ${cup}/10${rewardTag}`,
          width
        )) {
          b.textLine(ml);
        }
      }
    }

    b.textLine(sep);

    if (tx.itemsSnapshot && tx.itemsSnapshot.length > 0) {
      for (const item of tx.itemsSnapshot) {
        b.bold(true).textLine(sanitizeAscii(item.nama)).bold(false);
        b.textLine(
          padTwoCol(
            `${item.qty} x ${item.isRewardFree || item.harga === 0 ? 'GRATIS' : formatRupiah(item.harga)}`,
            item.isRewardFree || item.subtotal === 0 ? 'Rp 0' : formatRupiah(item.subtotal),
            width
          )
        );
        if (item.note) {
          for (const nl of wrapTextLines(`* ${item.note}`, width - 2)) {
            b.textLine(`  ${nl}`);
          }
        }
      }
    } else {
      for (const dl of wrapTextLines(tx.Detail_Item, width)) {
        b.textLine(dl);
      }
    }

    b.textLine(sep);
    b.textLine(padTwoCol(`Subtotal (${tx.Total_Qty} item)`, formatRupiah(tx.Subtotal), width));
    if (tx.Nilai_Diskon > 0) {
      b.textLine(padTwoCol(`Diskon (${tx.Nama_Promo})`, `-${formatRupiah(tx.Nilai_Diskon)}`, width));
    }
    b.bold(true)
      .textLine(padTwoCol('TOTAL', formatRupiah(tx.Total_Akhir), width))
      .bold(false);

    b.textLine(sep);
    b.textLine(padTwoCol(`Bayar (${tx.Metode_Bayar})`, formatRupiah(tx.Uang_Bayar), width));
    b.textLine(padTwoCol('Kembalian', formatRupiah(tx.Kembalian), width));
    b.textLine(sep);

    b.align('center');
    for (const fl of wrapTextLines(settings.Footer_Struk || 'Terima kasih!', width)) {
      b.textLine(fl);
    }
    if (settings.Footer_Baris_2) {
      for (const fl2 of wrapTextLines(settings.Footer_Baris_2, width)) {
        b.textLine(fl2);
      }
    }

    b.feed(3).cut();

    await writeEscPosBytes(b.build());
    updateState({ printing: false });
  } catch (err) {
    updateState({
      printing: false,
      error: err instanceof Error ? err.message : 'Gagal mencetak ke printer Bluetooth.',
    });
    throw err;
  }
}
