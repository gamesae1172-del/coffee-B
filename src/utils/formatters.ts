import { PromoItem, ShiftName } from '../types/pos';

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return 'Rp ' + safe.toLocaleString('id-ID');
}

export function getWIBDateParts(date: Date = new Date()): {
  tanggal: string;
  jam: string;
  hour: number;
} {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const map: Record<string, string> = {};
  for (const part of parts) {
    map[part.type] = part.value;
  }

  const hourNum = Number(map.hour === '24' ? '00' : map.hour);
  const hourStr = String(hourNum).padStart(2, '0');

  return {
    tanggal: `${map.year}-${map.month}-${map.day}`,
    jam: `${hourStr}:${map.minute}`,
    hour: hourNum,
  };
}

export function getSuggestedShift(date: Date = new Date()): ShiftName {
  const { hour } = getWIBDateParts(date);
  return hour < 15 ? 'Shift 1 (08.00 - 15.00)' : 'Shift 2 (15.00 - 22.00)';
}

export function generateInvoiceNumber(date: Date = new Date()): string {
  const { tanggal, jam } = getWIBDateParts(date);
  const compactDate = tanggal.replace(/-/g, '').slice(2); // YYMMDD
  const compactTime = jam.replace(':', '');
  const rand = Math.floor(100 + Math.random() * 900);
  return `CB-${compactDate}-${compactTime}-${rand}`;
}

export function calculatePromoDiscount(subtotal: number, promo: PromoItem | null): number {
  if (!promo || promo.Status_Aktif !== 'Aktif') return 0;
  if (subtotal < (promo.Min_Belanja || 0)) return 0;

  if (promo.Tipe_Diskon === 'Persentase') {
    const pct = Math.max(0, Math.min(100, promo.Nilai_Diskon));
    return Math.round((subtotal * pct) / 100);
  }
  return Math.min(subtotal, Math.max(0, Math.round(promo.Nilai_Diskon)));
}

export function parseDetailItemsForReport(detailItemStr: string): Array<{ name: string; qty: number }> {
  if (!detailItemStr) return [];
  // Format: "2x Kopi Tubruk (Less Ice), 1x Matcha Coffee B"
  return detailItemStr
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((segment) => {
      const match = segment.match(/^(\d+)x\s+(.+?)(?:\s+\([^)]*\))?$/i);
      if (match) {
        return {
          qty: Number(match[1]) || 1,
          name: match[2].trim(),
        };
      }
      return { qty: 1, name: segment };
    });
}
