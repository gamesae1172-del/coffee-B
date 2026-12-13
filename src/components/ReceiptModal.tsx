import React, { useEffect, useMemo, useState } from 'react';
import {
  Printer,
  X,
  CheckCircle2,
  CloudOff,
  Bluetooth,
  Pencil,
  Plus,
  Trash2,
  RotateCcw,
} from 'lucide-react';
import {
  OrderType,
  PaymentMethod,
  ReceiptItemSnapshot,
  ShiftName,
  StoreSettings,
  TransactionRecord,
} from '../types/pos';
import { formatRupiah } from '../utils/formatters';
import { useBluetoothPrinter } from '../utils/bluetoothPrinter';
import { BrandLogo } from './BrandLogo';

interface ReceiptModalProps {
  transaction: TransactionRecord | null;
  settings: StoreSettings;
  canEditReceipt: boolean;
  onClose: () => void;
}

export const ReceiptModal: React.FC<ReceiptModalProps> = ({
  transaction,
  settings,
  canEditReceipt,
  onClose,
}) => {
  const bt = useBluetoothPrinter();
  const [isEditing, setIsEditing] = useState(false);
  const [btFeedback, setBtFeedback] = useState<string | null>(null);

  // Fully editable receipt state (for current print preview & Bluetooth printout)
  const [draftSettings, setDraftSettings] = useState<StoreSettings>(settings);
  const [draftTx, setDraftTx] = useState<TransactionRecord | null>(transaction);

  useEffect(() => {
    setDraftSettings(settings);
  }, [settings]);

  useEffect(() => {
    if (transaction) {
      const initialItems: ReceiptItemSnapshot[] =
        transaction.itemsSnapshot && transaction.itemsSnapshot.length > 0
          ? transaction.itemsSnapshot.map((i) => ({ ...i }))
          : [
              {
                nama: transaction.Detail_Item || 'Pesanan Coffee B',
                qty: transaction.Total_Qty || 1,
                harga:
                  transaction.Total_Qty > 0
                    ? Math.round(transaction.Subtotal / transaction.Total_Qty)
                    : transaction.Subtotal,
                subtotal: transaction.Subtotal,
              },
            ];
      setDraftTx({ ...transaction, itemsSnapshot: initialItems });
      setIsEditing(false);
      setBtFeedback(null);
    } else {
      setDraftTx(null);
    }
  }, [transaction]);

  const recalculated = useMemo(() => {
    if (!draftTx) return null;
    const items = draftTx.itemsSnapshot || [];
    const totalQty = items.reduce((sum, i) => sum + Math.max(0, Number(i.qty) || 0), 0);
    const subtotal = items.reduce(
      (sum, i) => sum + Math.max(0, Number(i.qty) || 0) * Math.max(0, Number(i.harga) || 0),
      0
    );
    const diskon = Math.max(0, Number(draftTx.Nilai_Diskon) || 0);
    const totalAkhir = Math.max(0, subtotal - diskon);
    const uangBayar = Math.max(0, Number(draftTx.Uang_Bayar) || 0);
    const kembalian =
      draftTx.Metode_Bayar === 'Tunai' ? Math.max(0, uangBayar - totalAkhir) : 0;

    return {
      ...draftTx,
      itemsSnapshot: items.map((i) => ({
        ...i,
        subtotal: Math.max(0, Number(i.qty) || 0) * Math.max(0, Number(i.harga) || 0),
      })),
      Total_Qty: totalQty,
      Subtotal: subtotal,
      Total_Akhir: totalAkhir,
      Kembalian: kembalian,
    };
  }, [draftTx]);

  if (!transaction || !recalculated) return null;

  const handlePrintBrowser = () => {
    window.print();
  };

  const handlePrintBluetooth = async () => {
    setBtFeedback(null);
    try {
      if (!bt.connected) {
        const ok = await bt.connect();
        if (!ok) return;
      }
      await bt.printReceipt(recalculated, draftSettings);
      setBtFeedback('Struk berhasil dicetak ke printer Bluetooth.');
    } catch (err) {
      setBtFeedback(
        err instanceof Error ? err.message : 'Gagal mencetak lewat Bluetooth.'
      );
    }
  };

  const handleResetEdits = () => {
    setDraftSettings(settings);
    if (transaction) {
      setDraftTx({
        ...transaction,
        itemsSnapshot: transaction.itemsSnapshot?.map((i) => ({ ...i })) || [],
      });
    }
  };

  const updateItemField = (
    idx: number,
    patch: Partial<ReceiptItemSnapshot>
  ) => {
    setDraftTx((prev) => {
      if (!prev) return prev;
      const items = [...(prev.itemsSnapshot || [])];
      const next = { ...items[idx], ...patch };
      next.subtotal = Math.max(0, Number(next.qty) || 0) * Math.max(0, Number(next.harga) || 0);
      items[idx] = next;
      return { ...prev, itemsSnapshot: items };
    });
  };

  const addItemRow = () => {
    setDraftTx((prev) => {
      if (!prev) return prev;
      const items = [...(prev.itemsSnapshot || [])];
      items.push({ nama: 'Item Tambahan', qty: 1, harga: 10000, note: '', subtotal: 10000 });
      return { ...prev, itemsSnapshot: items };
    });
  };

  const removeItemRow = (idx: number) => {
    setDraftTx((prev) => {
      if (!prev) return prev;
      const items = (prev.itemsSnapshot || []).filter((_, i) => i !== idx);
      return { ...prev, itemsSnapshot: items };
    });
  };

  const paperWidthClass = draftSettings.Lebar_Kertas === '80mm' ? 'w-[320px]' : 'w-[260px]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#2C1E16]/65 backdrop-blur-xs p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Preview & Edit Struk Pembayaran"
    >
      <div
        className={`bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl shadow-2xl w-full overflow-hidden my-auto ${
          isEditing ? 'max-w-4xl' : 'max-w-md'
        }`}
      >
        {/* Modal Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-[#E4D8C5] bg-[#F7F1E5]">
          <div className="flex items-center gap-2.5">
            {recalculated.syncPending ? (
              <CloudOff className="w-5 h-5 text-amber-700 shrink-0" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
            )}
            <div>
              <h3 className="font-display font-semibold text-base text-[#2C1E16]">
                Struk Pembayaran ({draftSettings.Lebar_Kertas})
              </h3>
              <p className="text-xs text-[#6E5647]">
                {recalculated.syncPending
                  ? 'Tersimpan lokal (menunggu sinkronisasi Google Sheets)'
                  : 'Tersinkron ke Google Sheets Coffee B'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {canEditReceipt && (
              <button
                type="button"
                onClick={() => setIsEditing((v) => !v)}
                className={`px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer ${
                  isEditing
                    ? 'bg-[#B07D4F] text-white border-[#B07D4F]'
                    : 'bg-white border-[#E4D8C5] text-[#2C1E16] hover:bg-[#EFE7D8]'
                }`}
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>{isEditing ? 'Tutup Editor' : 'Edit Struk Full'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg text-[#6E5647] hover:text-[#2C1E16] hover:bg-[#E4D8C5]/50 transition-colors cursor-pointer"
              aria-label="Tutup preview struk"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div
          className={`grid ${
            isEditing ? 'grid-cols-1 lg:grid-cols-12' : 'grid-cols-1'
          }`}
        >
          {/* Full Receipt Editor Panel */}
          {isEditing && draftTx && (
            <div className="lg:col-span-7 p-4 sm:p-5 border-b lg:border-b-0 lg:border-r border-[#E4D8C5] bg-[#FFFDF9] max-h-[65vh] overflow-y-auto space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="font-display font-bold text-sm text-[#2C1E16]">
                  Editor Isi Struk Lengkap
                </h4>
                <button
                  type="button"
                  onClick={handleResetEdits}
                  className="text-xs text-[#6E5647] hover:text-[#2C1E16] flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              </div>

              {/* Header / Store Info */}
              <div className="p-3 rounded-xl bg-[#F7F1E5]/60 border border-[#E4D8C5] space-y-2.5">
                <div className="text-[11px] font-semibold text-[#6E5647] uppercase">
                  Header Toko & Kertas
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={draftSettings.Nama_Toko}
                    onChange={(e) =>
                      setDraftSettings((s) => ({ ...s, Nama_Toko: e.target.value }))
                    }
                    placeholder="Nama Toko"
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E4D8C5] text-xs"
                  />
                  <input
                    type="text"
                    value={draftSettings.Kontak_Toko}
                    onChange={(e) =>
                      setDraftSettings((s) => ({ ...s, Kontak_Toko: e.target.value }))
                    }
                    placeholder="No. Telp / IG / WhatsApp"
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E4D8C5] text-xs"
                  />
                </div>
                <input
                  type="text"
                  value={draftSettings.Alamat_Toko}
                  onChange={(e) =>
                    setDraftSettings((s) => ({ ...s, Alamat_Toko: e.target.value }))
                  }
                  placeholder="Alamat / Subjudul Toko"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#E4D8C5] text-xs"
                />
                <input
                  type="text"
                  value={draftSettings.Header_Struk}
                  onChange={(e) =>
                    setDraftSettings((s) => ({ ...s, Header_Struk: e.target.value }))
                  }
                  placeholder="Teks header tambahan (opsional)"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#E4D8C5] text-xs"
                />
                <div className="flex flex-wrap gap-3 text-xs pt-1">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftSettings.Tampilkan_Logo}
                      onChange={(e) =>
                        setDraftSettings((s) => ({ ...s, Tampilkan_Logo: e.target.checked }))
                      }
                    />
                    <span>Logo</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftSettings.Tampilkan_Kasir}
                      onChange={(e) =>
                        setDraftSettings((s) => ({ ...s, Tampilkan_Kasir: e.target.checked }))
                      }
                    />
                    <span>Kasir & Shift</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftSettings.Tampilkan_Pelanggan}
                      onChange={(e) =>
                        setDraftSettings((s) => ({
                          ...s,
                          Tampilkan_Pelanggan: e.target.checked,
                        }))
                      }
                    />
                    <span>Atas Nama</span>
                  </label>
                </div>
              </div>

              {/* Meta Info */}
              <div className="p-3 rounded-xl bg-[#F7F1E5]/60 border border-[#E4D8C5] space-y-2.5">
                <div className="text-[11px] font-semibold text-[#6E5647] uppercase">
                  Info Transaksi & Atas Nama
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  <input
                    type="text"
                    value={draftTx.No_Invoice}
                    onChange={(e) =>
                      setDraftTx((t) => (t ? { ...t, No_Invoice: e.target.value } : t))
                    }
                    placeholder="No. Invoice"
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E4D8C5] font-mono text-xs"
                  />
                  <input
                    type="text"
                    value={draftTx.Tanggal}
                    onChange={(e) =>
                      setDraftTx((t) => (t ? { ...t, Tanggal: e.target.value } : t))
                    }
                    placeholder="YYYY-MM-DD"
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E4D8C5] font-mono text-xs"
                  />
                  <input
                    type="text"
                    value={draftTx.Jam}
                    onChange={(e) =>
                      setDraftTx((t) => (t ? { ...t, Jam: e.target.value } : t))
                    }
                    placeholder="HH:mm"
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E4D8C5] font-mono text-xs"
                  />
                  <input
                    type="text"
                    value={draftTx.Nama_Kasir}
                    onChange={(e) =>
                      setDraftTx((t) => (t ? { ...t, Nama_Kasir: e.target.value } : t))
                    }
                    placeholder="Nama Kasir"
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E4D8C5] text-xs"
                  />
                  <select
                    value={draftTx.Shift}
                    onChange={(e) =>
                      setDraftTx((t) =>
                        t ? { ...t, Shift: e.target.value as ShiftName } : t
                      )
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E4D8C5] text-xs"
                  >
                    <option value="Shift 1 (08.00 - 15.00)">Shift 1</option>
                    <option value="Shift 2 (15.00 - 22.00)">Shift 2</option>
                  </select>
                  <select
                    value={draftTx.Tipe_Pesanan}
                    onChange={(e) =>
                      setDraftTx((t) =>
                        t ? { ...t, Tipe_Pesanan: e.target.value as OrderType } : t
                      )
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E4D8C5] text-xs"
                  >
                    <option value="Dine-In">Dine-In</option>
                    <option value="Take Away">Take Away</option>
                  </select>
                </div>
                <input
                  type="text"
                  value={draftTx.Meja_Area}
                  onChange={(e) =>
                    setDraftTx((t) => (t ? { ...t, Meja_Area: e.target.value } : t))
                  }
                  placeholder="Pesanan atas nama siapa..."
                  className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#E4D8C5] text-xs"
                />
              </div>

              {/* Items List Editor */}
              <div className="p-3 rounded-xl bg-[#F7F1E5]/60 border border-[#E4D8C5] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-[#6E5647] uppercase">
                    Item Pesanan
                  </span>
                  <button
                    type="button"
                    onClick={addItemRow}
                    className="px-2 py-1 rounded-md bg-[#2C1E16] text-[#F7F1E5] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Tambah Baris</span>
                  </button>
                </div>
                <div className="space-y-2">
                  {(draftTx.itemsSnapshot || []).map((item, idx) => (
                    <div
                      key={idx}
                      className="p-2 rounded-lg bg-white border border-[#E4D8C5] space-y-1.5"
                    >
                      <div className="flex items-center gap-1.5">
                        <input
                          type="text"
                          value={item.nama}
                          onChange={(e) => updateItemField(idx, { nama: e.target.value })}
                          placeholder="Nama Item"
                          className="flex-1 px-2 py-1 rounded border border-[#E4D8C5] text-xs font-medium"
                        />
                        <input
                          type="number"
                          min={1}
                          value={item.qty}
                          onChange={(e) =>
                            updateItemField(idx, { qty: Number(e.target.value) || 0 })
                          }
                          className="w-14 px-2 py-1 rounded border border-[#E4D8C5] font-mono text-xs text-center"
                        />
                        <input
                          type="number"
                          min={0}
                          value={item.harga}
                          onChange={(e) =>
                            updateItemField(idx, { harga: Number(e.target.value) || 0 })
                          }
                          className="w-24 px-2 py-1 rounded border border-[#E4D8C5] font-mono text-xs text-right"
                        />
                        <button
                          type="button"
                          onClick={() => removeItemRow(idx)}
                          className="p-1 text-[#6E5647] hover:text-red-700 cursor-pointer"
                          aria-label="Hapus baris"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <input
                        type="text"
                        value={item.note || ''}
                        onChange={(e) => updateItemField(idx, { note: e.target.value })}
                        placeholder="Catatan item (opsional)"
                        className="w-full px-2 py-1 rounded border border-[#E4D8C5] text-[11px]"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Discount, Payment & Footer */}
              <div className="p-3 rounded-xl bg-[#F7F1E5]/60 border border-[#E4D8C5] space-y-2.5">
                <div className="text-[11px] font-semibold text-[#6E5647] uppercase">
                  Diskon, Pembayaran & Footer
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={draftTx.Nama_Promo}
                    onChange={(e) =>
                      setDraftTx((t) => (t ? { ...t, Nama_Promo: e.target.value } : t))
                    }
                    placeholder="Label Promo/Diskon"
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E4D8C5] text-xs"
                  />
                  <input
                    type="number"
                    min={0}
                    value={draftTx.Nilai_Diskon}
                    onChange={(e) =>
                      setDraftTx((t) =>
                        t ? { ...t, Nilai_Diskon: Number(e.target.value) || 0 } : t
                      )
                    }
                    placeholder="Nominal Diskon (Rp)"
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E4D8C5] font-mono text-xs"
                  />
                  <select
                    value={draftTx.Metode_Bayar}
                    onChange={(e) =>
                      setDraftTx((t) =>
                        t ? { ...t, Metode_Bayar: e.target.value as PaymentMethod } : t
                      )
                    }
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E4D8C5] text-xs"
                  >
                    <option value="Tunai">Tunai</option>
                    <option value="QRIS">QRIS</option>
                    <option value="Transfer">Transfer</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    value={draftTx.Uang_Bayar}
                    onChange={(e) =>
                      setDraftTx((t) =>
                        t ? { ...t, Uang_Bayar: Number(e.target.value) || 0 } : t
                      )
                    }
                    placeholder="Uang Bayar"
                    className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E4D8C5] font-mono text-xs"
                  />
                </div>
                <input
                  type="text"
                  value={draftSettings.Footer_Struk}
                  onChange={(e) =>
                    setDraftSettings((s) => ({ ...s, Footer_Struk: e.target.value }))
                  }
                  placeholder="Footer Baris 1"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#E4D8C5] text-xs"
                />
                <input
                  type="text"
                  value={draftSettings.Footer_Baris_2}
                  onChange={(e) =>
                    setDraftSettings((s) => ({ ...s, Footer_Baris_2: e.target.value }))
                  }
                  placeholder="Footer Baris 2 (IG / WiFi / Ucapan)"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#E4D8C5] text-xs"
                />
              </div>
            </div>
          )}

          {/* Thermal Paper Preview */}
          <div
            className={`${
              isEditing ? 'lg:col-span-5' : ''
            } p-5 sm:p-6 bg-[#EFE7D8] flex flex-col items-center max-h-[65vh] overflow-y-auto`}
          >
            <div
              id="thermal-receipt-print"
              className={`${paperWidthClass} bg-white text-black px-4 py-5 shadow-md border border-neutral-200 font-mono text-[11px] leading-relaxed`}
            >
              {/* Logo & Store Info */}
              <div className="text-center pb-3 border-b border-dashed border-neutral-400">
                {draftSettings.Tampilkan_Logo ? (
                  <BrandLogo customLogoUrl={draftSettings.Logo_URL} variant="receipt" />
                ) : null}
                <div className="font-bold text-xs tracking-wide mt-1">
                  {draftSettings.Nama_Toko || 'COFFEE B'}
                </div>
                <p className="text-[10px] text-neutral-700 mt-0.5">
                  {draftSettings.Alamat_Toko || 'Coffee B · 08.00 - 22.00 WIB'}
                </p>
                {draftSettings.Kontak_Toko && (
                  <p className="text-[10px] text-neutral-700">{draftSettings.Kontak_Toko}</p>
                )}
                {draftSettings.Header_Struk && (
                  <p className="text-[10px] text-neutral-800 mt-1 font-medium">
                    {draftSettings.Header_Struk}
                  </p>
                )}
              </div>

              {/* Transaction Meta */}
              <div className="py-2.5 border-b border-dashed border-neutral-400 space-y-0.5 text-[10px]">
                <div className="flex justify-between gap-2">
                  <span>No. Inv</span>
                  <span className="font-semibold tabular-nums">{recalculated.No_Invoice}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>Waktu</span>
                  <span className="tabular-nums">
                    {recalculated.Tanggal} {recalculated.Jam} WIB
                  </span>
                </div>
                {draftSettings.Tampilkan_Kasir && (
                  <>
                    <div className="flex justify-between gap-2">
                      <span>Shift</span>
                      <span className="text-right">{recalculated.Shift}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span>Kasir</span>
                      <span className="font-medium">{recalculated.Nama_Kasir}</span>
                    </div>
                  </>
                )}
                {draftSettings.Tampilkan_Pelanggan && (
                  <>
                    <div className="flex justify-between gap-2">
                      <span>Pesanan</span>
                      <span className="font-semibold text-right">
                        {recalculated.Tipe_Pesanan}
                      </span>
                    </div>
                    {recalculated.Meja_Area && recalculated.Meja_Area !== '-' && (
                      <div className="flex justify-between gap-2">
                        <span>Atas Nama</span>
                        <span className="font-semibold text-right">
                          {recalculated.Meja_Area}
                        </span>
                      </div>
                    )}
                    {recalculated.Tipe_Pelanggan === 'Member' &&
                      recalculated.Nama_Member &&
                      recalculated.Nama_Member !== '-' && (
                        <div className="pt-1 mt-1 border-t border-dotted border-neutral-300 text-[10px] font-semibold">
                          Member: {recalculated.Nama_Member} | Cup:{' '}
                          {recalculated.Akumulasi_Cup_Setelah ?? 0}/10
                          {recalculated.Catatan_Reward ? ' (Free Cup Diklaim)' : ''}
                        </div>
                      )}
                  </>
                )}
              </div>

              {/* Itemized List */}
              <div className="py-2.5 border-b border-dashed border-neutral-400 space-y-2">
                {recalculated.itemsSnapshot && recalculated.itemsSnapshot.length > 0 ? (
                  recalculated.itemsSnapshot.map((item, idx) => (
                    <div key={`${item.nama}-${idx}`}>
                      <div className="font-semibold">{item.nama}</div>
                      <div className="flex justify-between text-[10px] tabular-nums">
                        <span>
                          {item.qty} x{' '}
                          {item.isRewardFree || item.harga === 0
                            ? 'GRATIS'
                            : formatRupiah(item.harga)}
                        </span>
                        <span className="font-semibold">
                          {item.isRewardFree || item.subtotal === 0
                            ? 'Rp 0'
                            : formatRupiah(item.subtotal)}
                        </span>
                      </div>
                      {item.note && (
                        <div className="text-[10px] text-neutral-700 italic pl-2">
                          * {item.note}
                        </div>
                      )}
                    </div>
                  ))
                ) : (
                  <div className="text-[10px] whitespace-pre-wrap">
                    {recalculated.Detail_Item}
                  </div>
                )}
              </div>

              {/* Totals */}
              <div className="py-2.5 border-b border-dashed border-neutral-400 space-y-1 text-[10px] tabular-nums">
                <div className="flex justify-between">
                  <span>Subtotal ({recalculated.Total_Qty} item)</span>
                  <span>{formatRupiah(recalculated.Subtotal)}</span>
                </div>
                {recalculated.Nilai_Diskon > 0 && (
                  <div className="flex justify-between">
                    <span className="truncate max-w-[140px]">
                      Diskon ({recalculated.Nama_Promo})
                    </span>
                    <span>-{formatRupiah(recalculated.Nilai_Diskon)}</span>
                  </div>
                )}
                <div className="flex justify-between text-xs font-bold pt-1 border-t border-dotted border-neutral-300">
                  <span>TOTAL</span>
                  <span>{formatRupiah(recalculated.Total_Akhir)}</span>
                </div>
              </div>

              {/* Payment Details */}
              <div className="py-2.5 border-b border-dashed border-neutral-400 space-y-0.5 text-[10px] tabular-nums">
                <div className="flex justify-between">
                  <span>Bayar ({recalculated.Metode_Bayar})</span>
                  <span>{formatRupiah(recalculated.Uang_Bayar)}</span>
                </div>
                <div className="flex justify-between font-semibold">
                  <span>Kembalian</span>
                  <span>{formatRupiah(recalculated.Kembalian)}</span>
                </div>
              </div>

              {/* Footer */}
              <div className="pt-3 text-center text-[10px] text-neutral-700 space-y-0.5">
                <p>{draftSettings.Footer_Struk || 'Terima kasih telah berkunjung ke Coffee B!'}</p>
                {draftSettings.Footer_Baris_2 && <p>{draftSettings.Footer_Baris_2}</p>}
              </div>
            </div>
          </div>
        </div>

        {(btFeedback || bt.error) && (
          <div className="px-5 py-2.5 bg-[#F7F1E5] border-t border-[#E4D8C5] text-xs text-[#2C1E16]">
            {bt.error || btFeedback}
          </div>
        )}

        {/* Actions */}
        <div className="px-5 py-4 border-t border-[#E4D8C5] bg-[#FFFDF9] flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="py-2.5 px-4 rounded-xl border border-[#E4D8C5] text-xs sm:text-sm font-medium text-[#2C1E16] hover:bg-[#F7F1E5] transition-colors cursor-pointer whitespace-nowrap"
          >
            Selesai
          </button>

          <button
            type="button"
            onClick={handlePrintBluetooth}
            disabled={bt.connecting || bt.printing}
            className="flex-1 py-2.5 px-4 rounded-xl bg-[#B07D4F] hover:bg-[#94653B] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <Bluetooth className="w-4 h-4 shrink-0" />
            <span>
              {bt.printing
                ? 'Mencetak...'
                : bt.connected
                ? `Bluetooth (${bt.deviceName})`
                : 'Cetak Bluetooth'}
            </span>
          </button>

          <button
            type="button"
            onClick={handlePrintBrowser}
            className="flex-1 py-2.5 px-4 rounded-xl bg-[#2C1E16] text-[#F7F1E5] hover:bg-[#3E2B20] text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Printer className="w-4 h-4 shrink-0" />
            <span>Cetak Struk ({draftSettings.Lebar_Kertas})</span>
          </button>
        </div>
      </div>
    </div>
  );
};
