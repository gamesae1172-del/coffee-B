import React, { useMemo, useState } from 'react';
import {
  Wallet,
  Plus,
  Pencil,
  Trash2,
  Check,
  X,
  Lock,
  RefreshCw,
  Banknote,
  Building2,
  ShieldCheck,
  ReceiptText,
} from 'lucide-react';
import {
  ExpenseFundSource,
  ExpenseRecord,
  TransactionRecord,
} from '../types/pos';
import { formatRupiah, getWIBDateParts } from '../utils/formatters';

interface ExpensesManagerProps {
  expenses: ExpenseRecord[];
  transactions: TransactionRecord[];
  modalAwalLaci: number;
  isOwner: boolean;
  defaultRecorderLabel: string;
  isSyncing?: boolean;
  onRefresh?: () => Promise<void>;
  onAddExpense: (expense: ExpenseRecord) => Promise<{ synced: boolean }>;
  onSaveExpense?: (expense: ExpenseRecord) => Promise<{ synced: boolean }>;
  onDeleteExpense?: (id: string) => Promise<{ synced: boolean }>;
  onSaveModalAwalLaci?: (amount: number) => Promise<{ synced: boolean }>;
  onLockOwner?: () => void;
}

const EXPENSE_CATEGORIES = [
  'Barang Baku / Bahan Baku',
  'Es Batu',
  'Kemasan / Plastik / Cup',
  'Operasional / Lainnya',
];

export const ExpensesManager: React.FC<ExpensesManagerProps> = ({
  expenses,
  transactions,
  modalAwalLaci,
  isOwner,
  defaultRecorderLabel,
  isSyncing = false,
  onRefresh,
  onAddExpense,
  onSaveExpense,
  onDeleteExpense,
  onSaveModalAwalLaci,
  onLockOwner,
}) => {
  const todayStr = getWIBDateParts().tanggal;

  // Date filter (Owner recap + ledger filter)
  const [startDate, setStartDate] = useState<string>(todayStr);
  const [endDate, setEndDate] = useState<string>(todayStr);

  // Expense form state
  const [editingExpense, setEditingExpense] = useState<ExpenseRecord | null>(null);
  const [kategori, setKategori] = useState<string>('Barang Baku / Bahan Baku');
  const [keterangan, setKeterangan] = useState<string>('');
  const [nominalInput, setNominalInput] = useState<string>('');
  const [sumberDana, setSumberDana] = useState<ExpenseFundSource | ''>('');
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'warn'; text: string } | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Modal Awal Laci editor (Owner only)
  const [editingModalLaci, setEditingModalLaci] = useState(false);
  const [modalLaciInput, setModalLaciInput] = useState(String(modalAwalLaci || 0));
  const [isSavingModal, setIsSavingModal] = useState(false);

  const applyPreset = (preset: 'today' | 'month' | 'all') => {
    const end = getWIBDateParts().tanggal;
    if (preset === 'today') {
      setStartDate(end);
      setEndDate(end);
      return;
    }
    if (preset === 'month') {
      setStartDate(`${end.slice(0, 7)}-01`);
      setEndDate(end);
      return;
    }
    setStartDate('');
    setEndDate('');
  };

  const resetForm = () => {
    setEditingExpense(null);
    setKategori('Barang Baku / Bahan Baku');
    setKeterangan('');
    setNominalInput('');
    setSumberDana('');
  };

  const handleStartEdit = (exp: ExpenseRecord) => {
    if (!isOwner) return;
    setEditingExpense(exp);
    setKategori(exp.Kategori);
    setKeterangan(exp.Keterangan);
    setNominalInput(String(exp.Nominal));
    setSumberDana(exp.Sumber_Dana);
    setConfirmDeleteId(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedKategori = kategori.trim();
    const cleanedKeterangan = keterangan.trim();
    const numericNominal = Number(nominalInput.replace(/\D/g, '')) || 0;

    if (!cleanedKategori) {
      setFeedback({ type: 'warn', text: 'Pilih atau isi Kategori Pengeluaran.' });
      return;
    }
    if (!cleanedKeterangan) {
      setFeedback({ type: 'warn', text: 'Isi Keterangan / Detail Barang yang dibeli.' });
      return;
    }
    if (numericNominal <= 0) {
      setFeedback({ type: 'warn', text: 'Masukkan Nominal Uang Keluar lebih dari Rp 0.' });
      return;
    }
    if (!sumberDana) {
      setFeedback({
        type: 'warn',
        text: 'Pilih Sumber Dana terlebih dahulu ("Kas Laci (Cash)" atau "Dana Owner / Transfer / QRIS").',
      });
      return;
    }

    setIsSaving(true);
    setFeedback(null);
    try {
      if (editingExpense && isOwner && onSaveExpense) {
        const updated: ExpenseRecord = {
          ...editingExpense,
          Kategori: cleanedKategori,
          Keterangan: cleanedKeterangan,
          Nominal: numericNominal,
          Sumber_Dana: sumberDana,
        };
        const res = await onSaveExpense(updated);
        setFeedback({
          type: res.synced ? 'ok' : 'warn',
          text: res.synced
            ? 'Perubahan pengeluaran berhasil disimpan ke Google Sheets & semua perangkat.'
            : 'Perubahan pengeluaran tersimpan di server lokal.',
        });
        resetForm();
      } else {
        const { tanggal, jam } = getWIBDateParts();
        const newExp: ExpenseRecord = {
          ID_Pengeluaran: `EXP-${tanggal.replace(/-/g, '').slice(2)}-${jam.replace(':', '')}-${Math.floor(100 + Math.random() * 900)}`,
          Tanggal_Waktu: `${tanggal} ${jam}`,
          Tanggal: tanggal,
          Pencatat_Shift: defaultRecorderLabel,
          Kategori: cleanedKategori,
          Keterangan: cleanedKeterangan,
          Nominal: numericNominal,
          Sumber_Dana: sumberDana,
          Status: 'Aktif',
        };
        const res = await onAddExpense(newExp);
        setFeedback({
          type: res.synced ? 'ok' : 'warn',
          text: res.synced
            ? 'Catatan Uang Keluar berhasil disimpan ke Google Sheets & semua akun.'
            : 'Catatan Uang Keluar disimpan lokal/offline dan akan otomatis tersinkron saat online.',
        });
        resetForm();
      }
    } catch (err) {
      setFeedback({
        type: 'warn',
        text: err instanceof Error ? err.message : 'Gagal menyimpan transaksi uang keluar.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleSaveModalLaci = async () => {
    if (!onSaveModalAwalLaci) return;
    const amt = Math.max(0, Math.round(Number(modalLaciInput.replace(/\D/g, '')) || 0));
    setIsSavingModal(true);
    try {
      const res = await onSaveModalAwalLaci(amt);
      setEditingModalLaci(false);
      setFeedback({
        type: res.synced ? 'ok' : 'warn',
        text: res.synced
          ? 'Modal Awal Kas Laci diperbarui ke Google Sheets & semua akun.'
          : 'Modal Awal Kas Laci diperbarui di server lokal.',
      });
    } catch (err) {
      setFeedback({
        type: 'warn',
        text: err instanceof Error ? err.message : 'Gagal menyimpan modal awal laci.',
      });
    } finally {
      setIsSavingModal(false);
    }
  };

  const activeExpenses = useMemo(
    () => expenses.filter((e) => e.Status !== 'Dihapus'),
    [expenses]
  );

  const filteredExpenses = useMemo(() => {
    return activeExpenses
      .filter((exp) => {
        const d = exp.Tanggal || exp.Tanggal_Waktu.slice(0, 10);
        if (isOwner) {
          if (startDate && d < startDate) return false;
          if (endDate && d > endDate) return false;
        }
        return true;
      })
      .sort((a, b) => b.Tanggal_Waktu.localeCompare(a.Tanggal_Waktu));
  }, [activeExpenses, startDate, endDate, isOwner]);

  const ownerRecap = useMemo(() => {
    let kasLaciOut = 0;
    let ownerFundOut = 0;
    for (const exp of filteredExpenses) {
      if (exp.Sumber_Dana === 'Kas Laci (Cash)') {
        kasLaciOut += exp.Nominal || 0;
      } else {
        ownerFundOut += exp.Nominal || 0;
      }
    }

    let cashSalesInPeriod = 0;
    for (const tx of transactions) {
      if (tx.Metode_Bayar !== 'Tunai') continue;
      if (startDate && tx.Tanggal < startDate) continue;
      if (endDate && tx.Tanggal > endDate) continue;
      cashSalesInPeriod += tx.Total_Akhir || 0;
    }

    const totalOut = kasLaciOut + ownerFundOut;
    const estimasiSaldoLaci = (modalAwalLaci || 0) + cashSalesInPeriod - kasLaciOut;

    return {
      kasLaciOut,
      ownerFundOut,
      totalOut,
      cashSalesInPeriod,
      estimasiSaldoLaci,
    };
  }, [filteredExpenses, transactions, startDate, endDate, modalAwalLaci]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#2C1E16]">
            Transaksi Uang Keluar
          </h1>
          <p className="text-sm text-[#6E5647] mt-0.5">
            {isOwner
              ? 'Catat belanja barang baku & operasional, pisahkan sumber dana Kas Laci vs Dana Owner, serta kelola entri.'
              : 'Catat pembelian kebutuhan kasir atau barang baku secara cepat. Kasir bersifat tambah-saja (add-only).'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onRefresh && (
            <button
              type="button"
              onClick={() => {
                onRefresh().catch(() => {});
              }}
              disabled={isSyncing}
              className="px-3.5 py-2 rounded-xl border border-[#E4D8C5] bg-white hover:bg-[#F7F1E5] text-xs font-semibold text-[#2C1E16] flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>Sinkron Sheets</span>
            </button>
          )}
          {isOwner && onLockOwner && (
            <button
              type="button"
              onClick={onLockOwner}
              className="px-3.5 py-2 rounded-xl border border-[#E4D8C5] text-xs font-semibold text-[#6E5647] hover:text-[#2C1E16] hover:bg-[#F7F1E5] flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Kunci Owner</span>
            </button>
          )}
        </div>
      </div>

      {/* Owner Separated Fund Recap + Filter */}
      {isOwner && (
        <div className="space-y-4">
          <div className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-[#6E5647]">Filter Periode Rekap:</span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="px-3 py-1.5 rounded-lg bg-white border border-[#E4D8C5] text-xs font-mono text-[#2C1E16]"
              />
              <span className="text-xs text-[#6E5647]">s/d</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="px-3 py-1.5 rounded-lg bg-white border border-[#E4D8C5] text-xs font-mono text-[#2C1E16]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'today', label: 'Hari Ini' },
                  { id: 'month', label: 'Bulan Ini' },
                  { id: 'all', label: 'Keseluruhan' },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  className="px-3 py-1.5 rounded-lg border border-[#E4D8C5] bg-[#F7F1E5]/70 hover:bg-[#EFE7D8] text-xs font-medium text-[#2C1E16] cursor-pointer"
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* 3 Separated Source Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* 1. Kas Laci (Cash) & Estimasi Saldo */}
            <div className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-[#6E5647]">
                <span className="font-semibold text-[#2C1E16]">
                  1. Kas Laci (Cash) & Saldo Laci
                </span>
                <Banknote className="w-4 h-4 text-[#B07D4F]" />
              </div>
              <div className="font-mono font-bold text-xl text-red-700 tabular-nums">
                -{formatRupiah(ownerRecap.kasLaciOut)}
              </div>
              <div className="pt-2 border-t border-[#E4D8C5] space-y-1 text-[11px] tabular-nums">
                <div className="flex items-center justify-between text-[#6E5647]">
                  <span>Penjualan Tunai (Cash)</span>
                  <span className="font-mono text-emerald-700 font-semibold">
                    +{formatRupiah(ownerRecap.cashSalesInPeriod)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[#6E5647]">
                  <span>Modal Awal Laci</span>
                  {editingModalLaci ? (
                    <span className="inline-flex items-center gap-1">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={modalLaciInput}
                        onChange={(e) => setModalLaciInput(e.target.value.replace(/\D/g, ''))}
                        className="w-24 px-1.5 py-0.5 rounded border border-[#B07D4F] bg-white font-mono text-[11px] text-right text-[#2C1E16]"
                      />
                      <button
                        type="button"
                        disabled={isSavingModal}
                        onClick={handleSaveModalLaci}
                        className="px-1.5 py-0.5 rounded bg-[#2C1E16] text-white text-[10px] cursor-pointer"
                      >
                        OK
                      </button>
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setModalLaciInput(String(modalAwalLaci || 0));
                        setEditingModalLaci(true);
                      }}
                      className="font-mono text-[#2C1E16] hover:text-[#B07D4F] underline cursor-pointer"
                    >
                      {formatRupiah(modalAwalLaci || 0)}
                    </button>
                  )}
                </div>
                <div className="flex items-center justify-between pt-1 border-t border-dotted border-[#E4D8C5] font-semibold text-[#2C1E16]">
                  <span>Estimasi Saldo Kas Laci</span>
                  <span
                    className={`font-mono ${
                      ownerRecap.estimasiSaldoLaci < 0 ? 'text-red-700' : 'text-emerald-700'
                    }`}
                  >
                    {formatRupiah(ownerRecap.estimasiSaldoLaci)}
                  </span>
                </div>
              </div>
            </div>

            {/* 2. Dana Owner / Transfer / QRIS */}
            <div className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-[#6E5647]">
                <span className="font-semibold text-[#2C1E16]">
                  2. Dana Owner / Transfer / QRIS
                </span>
                <Building2 className="w-4 h-4 text-[#B07D4F]" />
              </div>
              <div className="font-mono font-bold text-xl text-[#2C1E16] tabular-nums">
                {formatRupiah(ownerRecap.ownerFundOut)}
              </div>
              <p className="text-[11px] text-[#6E5647] leading-relaxed pt-2 border-t border-[#E4D8C5]">
                Belanja barang baku atau operasional yang dibayar lewat rekening/transfer/QRIS/dana pribadi Owner (tidak memotong uang tunai laci kasir).
              </p>
            </div>

            {/* 3. Total Seluruh Uang Keluar */}
            <div className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-[#6E5647]">
                <span className="font-semibold text-[#2C1E16]">
                  3. Total Seluruh Uang Keluar
                </span>
                <Wallet className="w-4 h-4 text-[#B07D4F]" />
              </div>
              <div className="font-mono font-bold text-xl text-[#2C1E16] tabular-nums">
                {formatRupiah(ownerRecap.totalOut)}
              </div>
              <p className="text-[11px] text-[#6E5647] leading-relaxed pt-2 border-t border-[#E4D8C5]">
                Gabungan pengeluaran dari Kas Laci + Dana Owner pada periode terpilih ({filteredExpenses.length} catatan).
              </p>
            </div>
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl border text-sm flex items-center justify-between ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-amber-50 border-amber-200 text-amber-800'
          }`}
        >
          <span>{feedback.text}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="p-1 hover:opacity-70 cursor-pointer"
            aria-label="Tutup notifikasi"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Fast Input Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-5 bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-lg text-[#2C1E16]">
              {editingExpense ? 'Edit Catatan Pengeluaran' : 'Catat Uang Keluar'}
            </h2>
            {editingExpense && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs text-[#6E5647] hover:text-[#2C1E16] underline cursor-pointer"
              >
                Batal Edit
              </button>
            )}
          </div>

          <div className="px-3 py-2 rounded-xl bg-[#F7F1E5]/70 border border-[#E4D8C5] text-xs flex items-center justify-between text-[#6E5647]">
            <span>Pencatat Otomatis:</span>
            <span className="font-semibold text-[#2C1E16]">
              {editingExpense ? editingExpense.Pencatat_Shift : defaultRecorderLabel}
            </span>
          </div>

          {/* Kategori */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[#2C1E16]">
              Kategori Pengeluaran
            </label>
            <div className="flex flex-wrap gap-1.5">
              {EXPENSE_CATEGORIES.map((cat) => {
                const active = kategori === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setKategori(cat)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#B07D4F] text-white border-[#B07D4F]'
                        : 'bg-[#F7F1E5]/60 text-[#2C1E16] border-[#E4D8C5] hover:border-[#B07D4F]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              value={kategori}
              onChange={(e) => setKategori(e.target.value)}
              placeholder="Atau ketik kategori pengeluaran lainnya..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E4D8C5] text-sm text-[#2C1E16] focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
              required
            />
          </div>

          {/* Keterangan */}
          <div>
            <label className="block text-xs font-semibold text-[#2C1E16] mb-1.5">
              Keterangan / Detail Barang
            </label>
            <input
              type="text"
              value={keterangan}
              onChange={(e) => setKeterangan(e.target.value)}
              placeholder="Contoh: Pembelian kopi, susu, sirup atau Es batu kristal 5 bal"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E4D8C5] text-sm text-[#2C1E16] focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
              required
            />
          </div>

          {/* Nominal */}
          <div>
            <label className="block text-xs font-semibold text-[#2C1E16] mb-1.5">
              Nominal Uang Keluar (Rp)
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={nominalInput}
              onChange={(e) => setNominalInput(e.target.value.replace(/\D/g, ''))}
              placeholder="Contoh: 50000"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E4D8C5] font-mono text-base font-bold text-[#2C1E16] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
              required
            />
            {Number(nominalInput) > 0 && (
              <p className="text-xs font-mono text-[#6E5647] mt-1 tabular-nums">
                Terbaca: {formatRupiah(Number(nominalInput))}
              </p>
            )}
          </div>

          {/* Sumber Dana (Wajib Dipilih) */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-[#2C1E16]">
              Sumber Dana <span className="text-red-700">*Wajib dipilih</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setSumberDana('Kas Laci (Cash)')}
                className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                  sumberDana === 'Kas Laci (Cash)'
                    ? 'bg-[#B07D4F] text-white border-[#B07D4F] shadow-xs'
                    : 'bg-white text-[#2C1E16] border-[#E4D8C5] hover:border-[#B07D4F]'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <Banknote className="w-3.5 h-3.5 shrink-0" />
                  <span>Kas Laci (Cash)</span>
                </div>
                <div
                  className={`text-[11px] mt-0.5 ${
                    sumberDana === 'Kas Laci (Cash)' ? 'text-white/90' : 'text-[#6E5647]'
                  }`}
                >
                  Ambil tunai dari laci kasir
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSumberDana('Dana Owner / Transfer / QRIS')}
                className={`text-left p-3 rounded-xl border transition-all cursor-pointer ${
                  sumberDana === 'Dana Owner / Transfer / QRIS'
                    ? 'bg-[#2C1E16] text-[#F7F1E5] border-[#2C1E16] shadow-xs'
                    : 'bg-white text-[#2C1E16] border-[#E4D8C5] hover:border-[#B07D4F]'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-semibold">
                  <Building2 className="w-3.5 h-3.5 shrink-0" />
                  <span>Dana Owner / Transfer / QRIS</span>
                </div>
                <div
                  className={`text-[11px] mt-0.5 ${
                    sumberDana === 'Dana Owner / Transfer / QRIS'
                      ? 'text-[#F7F1E5]/85'
                      : 'text-[#6E5647]'
                  }`}
                >
                  Transfer / QRIS / Dana Owner
                </div>
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={isSaving}
            className="w-full py-3 px-4 rounded-xl bg-[#2C1E16] hover:bg-[#3E2B20] text-[#F7F1E5] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
          >
            {editingExpense ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>
              {isSaving
                ? 'Menyimpan...'
                : editingExpense
                ? 'Simpan Perubahan Pengeluaran'
                : 'Simpan Catatan Uang Keluar'}
            </span>
          </button>
        </form>

        {/* Expenses List */}
        <div className="lg:col-span-7 bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E4D8C5] flex flex-wrap items-center justify-between gap-2 bg-[#F7F1E5]/50">
            <div>
              <h2 className="font-display font-bold text-base text-[#2C1E16]">
                Riwayat Uang Keluar ({filteredExpenses.length})
              </h2>
              {!isOwner && (
                <p className="text-[11px] text-[#6E5647] flex items-center gap-1 mt-0.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#B07D4F]" />
                  <span>Mode Kasir (Add-Only): data tersimpan hanya dapat diedit/dihapus oleh Owner.</span>
                </p>
              )}
            </div>
          </div>

          {filteredExpenses.length === 0 ? (
            <div className="p-10 text-center">
              <ReceiptText className="w-8 h-8 text-[#B07D4F] mx-auto mb-2" />
              <p className="font-display font-semibold text-[#2C1E16]">
                Belum ada catatan uang keluar
              </p>
              <p className="text-sm text-[#6E5647] mt-1">
                Catat pembelian bahan baku, es batu, cup, atau kebutuhan operasional di sebelah kiri.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E4D8C5] bg-[#F7F1E5]/70 text-xs font-semibold text-[#6E5647]">
                    <th className="py-3 px-4">Waktu & Pencatat</th>
                    <th className="py-3 px-4">Kategori & Detail</th>
                    <th className="py-3 px-3">Sumber Dana</th>
                    <th className="py-3 px-4 text-right">Nominal</th>
                    {isOwner && <th className="py-3 px-4 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4D8C5] text-xs">
                  {filteredExpenses.map((exp) => {
                    const isCashDrawer = exp.Sumber_Dana === 'Kas Laci (Cash)';
                    return (
                      <tr key={exp.ID_Pengeluaran} className="hover:bg-[#F7F1E5]/35">
                        <td className="py-3 px-4 whitespace-nowrap">
                          <div className="font-mono font-semibold text-[#2C1E16] tabular-nums">
                            {exp.Tanggal_Waktu}
                          </div>
                          <div className="text-[11px] text-[#6E5647]">
                            {exp.Pencatat_Shift}
                            {exp.syncPending ? ' · Pending Sync' : ''}
                          </div>
                        </td>
                        <td className="py-3 px-4 max-w-xs">
                          <div className="font-semibold text-[#2C1E16]">{exp.Kategori}</div>
                          <div className="text-[#6E5647]">{exp.Keterangan}</div>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`inline-block px-2.5 py-1 rounded-lg text-[11px] font-semibold border ${
                              isCashDrawer
                                ? 'bg-amber-50 text-amber-800 border-amber-200'
                                : 'bg-[#F7F1E5] text-[#2C1E16] border-[#E4D8C5]'
                            }`}
                          >
                            {isCashDrawer ? 'Kas Laci (Cash)' : 'Dana Owner / TF / QRIS'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap font-mono font-bold text-red-700 tabular-nums">
                          {formatRupiah(exp.Nominal)}
                        </td>
                        {isOwner && (
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleStartEdit(exp)}
                                className="p-1.5 rounded-lg text-[#6E5647] hover:text-[#2C1E16] hover:bg-[#F7F1E5] cursor-pointer"
                                aria-label={`Edit ${exp.Keterangan}`}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              {confirmDeleteId === exp.ID_Pengeluaran ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      if (!onDeleteExpense) return;
                                      try {
                                        const res = await onDeleteExpense(exp.ID_Pengeluaran);
                                        setConfirmDeleteId(null);
                                        setFeedback({
                                          type: res.synced ? 'ok' : 'warn',
                                          text: res.synced
                                            ? 'Catatan uang keluar dihapus & disinkronkan.'
                                            : 'Catatan uang keluar dihapus di server lokal.',
                                        });
                                      } catch (err) {
                                        setConfirmDeleteId(null);
                                        setFeedback({
                                          type: 'warn',
                                          text:
                                            err instanceof Error
                                              ? err.message
                                              : 'Gagal menghapus catatan.',
                                        });
                                      }
                                    }}
                                    className="px-2 py-1 rounded-md bg-red-600 text-white text-[11px] font-semibold cursor-pointer"
                                  >
                                    Hapus
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="px-2 py-1 rounded-md border border-[#E4D8C5] text-[11px] text-[#6E5647] cursor-pointer"
                                  >
                                    Batal
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(exp.ID_Pengeluaran)}
                                  className="p-1.5 rounded-lg text-[#6E5647] hover:text-red-700 hover:bg-red-50 cursor-pointer"
                                  aria-label={`Hapus ${exp.Keterangan}`}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
