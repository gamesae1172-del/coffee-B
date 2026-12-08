import React from 'react';
import { Printer, X, CheckCircle2, CloudOff } from 'lucide-react';
import { StoreSettings, TransactionRecord } from '../types/pos';
import { formatRupiah } from '../utils/formatters';
import { BrandLogo } from './BrandLogo';

interface ReceiptModalProps {
  transaction: TransactionRecord | null;
  settings: StoreSettings;
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  transaction,
  settings,
  onClose,
}) => {
  if (!transaction) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2C1E16]/65 backdrop-blur-xs p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Preview Struk Thermal 58mm"
    >
      <div className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl shadow-2xl max-w-md w-full overflow-hidden">
        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#E4D8C5] bg-[#F7F1E5]">
          <div className="flex items-center gap-2.5">
            {transaction.syncPending ? (
              <CloudOff className="w-5 h-5 text-amber-700 shrink-0" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
            )}
            <div>
              <h3 className="font-display font-semibold text-base text-[#2C1E16]">
                Transaksi Berhasil Dicatat
              </h3>
              <p className="text-xs text-[#6E5647]">
                {transaction.syncPending
                  ? 'Tersimpan lokal (menunggu sinkronisasi Google Sheets)'
                  : 'Tersinkron ke Google Sheets Coffee B'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-[#6E5647] hover:text-[#2C1E16] hover:bg-[#E4D8C5]/50 transition-colors"
            aria-label="Tutup preview struk"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Thermal 58mm Paper Preview */}
        <div className="p-6 bg-[#EFE7D8] flex justify-center max-h-[65vh] overflow-y-auto">
          <div
            id="thermal-receipt-print"
            className="w-[260px] bg-white text-black px-4 py-5 shadow-md border border-neutral-200 font-mono text-[11px] leading-relaxed"
          >
            {/* Logo & Store Info */}
            <div className="text-center pb-3 border-b border-dashed border-neutral-400">
              <BrandLogo customLogoUrl={settings.Logo_URL} variant="receipt" />
              <p className="text-[10px] text-neutral-700 mt-1">
                {settings.Alamat_Toko || 'Coffee B · 08.00 - 22.00 WIB'}
              </p>
            </div>

            {/* Transaction Meta */}
            <div className="py-2.5 border-b border-dashed border-neutral-400 space-y-0.5 text-[10px]">
              <div className="flex justify-between gap-2">
                <span>No. Inv</span>
                <span className="font-semibold tabular-nums">{transaction.No_Invoice}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Waktu</span>
                <span className="tabular-nums">
                  {transaction.Tanggal} {transaction.Jam} WIB
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Shift</span>
                <span className="text-right">{transaction.Shift}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Kasir</span>
                <span className="font-medium">{transaction.Nama_Kasir}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span>Pesanan</span>
                <span className="font-semibold text-right">
                  {transaction.Tipe_Pesanan}
                  {transaction.Tipe_Pesanan === 'Dine-In' ? ` · ${transaction.Meja_Area}` : ''}
                </span>
              </div>
            </div>

            {/* Itemized List */}
            <div className="py-2.5 border-b border-dashed border-neutral-400 space-y-2">
              {transaction.itemsSnapshot && transaction.itemsSnapshot.length > 0 ? (
                transaction.itemsSnapshot.map((item, idx) => (
                  <div key={`${item.nama}-${idx}`}>
                    <div className="font-semibold">{item.nama}</div>
                    <div className="flex justify-between text-[10px] tabular-nums">
                      <span>
                        {item.qty} x {formatRupiah(item.harga)}
                      </span>
                      <span className="font-semibold">{formatRupiah(item.subtotal)}</span>
                    </div>
                    {item.note && (
                      <div className="text-[10px] text-neutral-700 italic pl-2">
                        * {item.note}
                      </div>
                    )}
                  </div>
                ))
              ) : (
                <div className="text-[10px] whitespace-pre-wrap">{transaction.Detail_Item}</div>
              )}
            </div>

            {/* Totals */}
            <div className="py-2.5 border-b border-dashed border-neutral-400 space-y-1 text-[10px] tabular-nums">
              <div className="flex justify-between">
                <span>Subtotal ({transaction.Total_Qty} item)</span>
                <span>{formatRupiah(transaction.Subtotal)}</span>
              </div>
              {transaction.Nilai_Diskon > 0 && (
                <div className="flex justify-between">
                  <span className="truncate max-w-[140px]">
                    Diskon ({transaction.Nama_Promo})
                  </span>
                  <span>-{formatRupiah(transaction.Nilai_Diskon)}</span>
                </div>
              )}
              <div className="flex justify-between text-xs font-bold pt-1 border-t border-dotted border-neutral-300">
                <span>TOTAL</span>
                <span>{formatRupiah(transaction.Total_Akhir)}</span>
              </div>
            </div>

            {/* Payment Details */}
            <div className="py-2.5 border-b border-dashed border-neutral-400 space-y-0.5 text-[10px] tabular-nums">
              <div className="flex justify-between">
                <span>Bayar ({transaction.Metode_Bayar})</span>
                <span>{formatRupiah(transaction.Uang_Bayar)}</span>
              </div>
              <div className="flex justify-between font-semibold">
                <span>Kembalian</span>
                <span>{formatRupiah(transaction.Kembalian)}</span>
              </div>
            </div>

            {/* Footer */}
            <div className="pt-3 text-center text-[10px] text-neutral-700">
              <p>{settings.Footer_Struk || 'Terima kasih telah berkunjung ke Coffee B!'}</p>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="px-5 py-4 border-t border-[#E4D8C5] bg-[#FFFDF9] flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 px-4 rounded-xl border border-[#E4D8C5] text-sm font-medium text-[#2C1E16] hover:bg-[#F7F1E5] transition-colors cursor-pointer whitespace-nowrap"
          >
            Selesai
          </button>
          <button
            type="button"
            onClick={handlePrint}
            className="flex-1 py-2.5 px-4 rounded-xl bg-[#2C1E16] text-[#F7F1E5] hover:bg-[#3E2B20] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-4 h-4 shrink-0" />
            <span>Cetak Struk (58mm)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
