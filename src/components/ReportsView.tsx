import React, { useMemo, useState } from 'react';
import {
  Download,
  RefreshCw,
  Lock,
  TrendingUp,
  Clock,
  CreditCard,
  Award,
  Receipt,
  Wallet,
  GraduationCap,
  Banknote,
  Building2,
} from 'lucide-react';
import { ExpenseRecord, MenuItem, TransactionRecord } from '../types/pos';
import {
  formatRupiah,
  getWIBDateParts,
  parseDetailItemsForReport,
} from '../utils/formatters';

interface ReportsViewProps {
  transactions: TransactionRecord[];
  expenses: ExpenseRecord[];
  menu: MenuItem[];
  modalAwalLaci: number;
  hasOwnerElevation: boolean;
  isSyncing: boolean;
  onRefresh: () => Promise<void>;
  onLockOwner: () => void;
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  transactions,
  expenses,
  menu,
  modalAwalLaci,
  hasOwnerElevation,
  isSyncing,
  onRefresh,
  onLockOwner,
}) => {
  const todayStr = getWIBDateParts().tanggal;
  const [startDate, setStartDate] = useState<string>(todayStr);
  const [endDate, setEndDate] = useState<string>(todayStr);
  const [memberBreakdownTab, setMemberBreakdownTab] = useState<'guru' | 'menu'>('guru');

  const applyPreset = (preset: 'today' | '7d' | 'month' | 'all') => {
    const now = new Date();
    const end = getWIBDateParts(now).tanggal;

    if (preset === 'today') {
      setStartDate(end);
      setEndDate(end);
      return;
    }
    if (preset === '7d') {
      const d = new Date(now.getTime() - 6 * 24 * 60 * 60 * 1000);
      setStartDate(getWIBDateParts(d).tanggal);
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

  const filteredTx = useMemo(() => {
    return transactions
      .filter((tx) => {
        if (startDate && tx.Tanggal < startDate) return false;
        if (endDate && tx.Tanggal > endDate) return false;
        return true;
      })
      .sort((a, b) => {
        const keyA = `${a.Tanggal} ${a.Jam}`;
        const keyB = `${b.Tanggal} ${b.Jam}`;
        return keyB.localeCompare(keyA);
      });
  }, [transactions, startDate, endDate]);

  const filteredExpenses = useMemo(() => {
    return expenses.filter((exp) => {
      if (exp.Status === 'Dihapus') return false;
      const d = exp.Tanggal || exp.Tanggal_Waktu.slice(0, 10);
      if (startDate && d < startDate) return false;
      if (endDate && d > endDate) return false;
      return true;
    });
  }, [expenses, startDate, endDate]);

  const menuByName = useMemo(() => {
    const map = new Map<string, MenuItem>();
    for (const m of menu) {
      map.set(m.Nama_Menu.trim().toLowerCase(), m);
    }
    return map;
  }, [menu]);

  const summary = useMemo(() => {
    let totalOmzet = 0;
    let totalQty = 0;
    let totalDiskon = 0;
    let totalHpp = 0;
    let totalPotonganMember = 0;
    let memberTxCount = 0;
    let totalMemberCups = 0;

    let shift1Omzet = 0;
    let shift1Count = 0;
    let shift2Omzet = 0;
    let shift2Count = 0;

    const paymentStats = {
      Tunai: { count: 0, total: 0 },
      QRIS: { count: 0, total: 0 },
      Transfer: { count: 0, total: 0 },
    };

    const menuCounts: Record<string, number> = {};
    const guruDiscounts: Record<
      string,
      { name: string; txCount: number; cups: number; potongan: number; belanja: number }
    > = {};
    const menuDiscounts: Record<string, { name: string; qty: number; potongan: number }> = {};

    for (const tx of filteredTx) {
      totalOmzet += tx.Total_Akhir;
      totalQty += tx.Total_Qty;
      totalDiskon += tx.Nilai_Diskon;

      const isMemberTx =
        tx.Tipe_Pelanggan === 'Member' && tx.Nama_Member && tx.Nama_Member !== '-';
      const txPotonganMember = Number(tx.Total_Potongan_Member) || 0;
      totalPotonganMember += txPotonganMember;

      // HPP: prefer stored Total_HPP; otherwise estimate from itemsSnapshot or menu master
      let txHpp = Number(tx.Total_HPP) || 0;
      if (txHpp === 0 && tx.itemsSnapshot && tx.itemsSnapshot.length > 0) {
        txHpp = tx.itemsSnapshot.reduce(
          (s, it) => s + (Number(it.hpp) || 0) * (Number(it.qty) || 0),
          0
        );
      }

      const parsedItems = parseDetailItemsForReport(tx.Detail_Item);
      if (txHpp === 0 && parsedItems.length > 0) {
        for (const it of parsedItems) {
          const matched = menuByName.get(it.name.trim().toLowerCase());
          if (matched && (matched.HPP || 0) > 0) {
            txHpp += (matched.HPP || 0) * it.qty;
          }
        }
      }
      totalHpp += txHpp;

      if (isMemberTx) {
        memberTxCount += 1;
        const memberCups = Number(tx.Jumlah_Cup_Member) || 0;
        totalMemberCups += memberCups;
        const guruName = tx.Nama_Member!;
        if (!guruDiscounts[guruName]) {
          guruDiscounts[guruName] = {
            name: guruName,
            txCount: 0,
            cups: 0,
            potongan: 0,
            belanja: 0,
          };
        }
        guruDiscounts[guruName].txCount += 1;
        guruDiscounts[guruName].cups += memberCups;
        guruDiscounts[guruName].potongan += txPotonganMember;
        guruDiscounts[guruName].belanja += tx.Total_Akhir;

        if (tx.itemsSnapshot && tx.itemsSnapshot.length > 0) {
          for (const it of tx.itemsSnapshot) {
            const pot = Number(it.potonganMember) || 0;
            if (pot > 0) {
              if (!menuDiscounts[it.nama]) {
                menuDiscounts[it.nama] = { name: it.nama, qty: 0, potongan: 0 };
              }
              menuDiscounts[it.nama].qty += it.qty;
              menuDiscounts[it.nama].potongan += pot;
            }
          }
        } else {
          for (const it of parsedItems) {
            if (it.name.toUpperCase().startsWith('FREE 1 CUP')) continue;
            const matched = menuByName.get(it.name.trim().toLowerCase());
            if (matched) {
              const normal = Number(matched.Harga_Jual ?? matched.Harga) || 0;
              const memberP = Number(matched.Harga_Member) || 0;
              if (memberP > 0 && memberP < normal) {
                const pot = (normal - memberP) * it.qty;
                if (!menuDiscounts[matched.Nama_Menu]) {
                  menuDiscounts[matched.Nama_Menu] = {
                    name: matched.Nama_Menu,
                    qty: 0,
                    potongan: 0,
                  };
                }
                menuDiscounts[matched.Nama_Menu].qty += it.qty;
                menuDiscounts[matched.Nama_Menu].potongan += pot;
              }
            }
          }
        }
      }

      if (tx.Shift.startsWith('Shift 1')) {
        shift1Omzet += tx.Total_Akhir;
        shift1Count += 1;
      } else {
        shift2Omzet += tx.Total_Akhir;
        shift2Count += 1;
      }

      if (tx.Metode_Bayar === 'Tunai') {
        paymentStats.Tunai.count += 1;
        paymentStats.Tunai.total += tx.Total_Akhir;
      } else if (tx.Metode_Bayar === 'QRIS') {
        paymentStats.QRIS.count += 1;
        paymentStats.QRIS.total += tx.Total_Akhir;
      } else {
        paymentStats.Transfer.count += 1;
        paymentStats.Transfer.total += tx.Total_Akhir;
      }

      for (const item of parsedItems) {
        menuCounts[item.name] = (menuCounts[item.name] || 0) + item.qty;
      }
    }

    let expenseKasLaci = 0;
    let expenseDanaOwner = 0;
    for (const exp of filteredExpenses) {
      if (exp.Sumber_Dana === 'Kas Laci (Cash)') {
        expenseKasLaci += exp.Nominal || 0;
      } else {
        expenseDanaOwner += exp.Nominal || 0;
      }
    }
    const totalPengeluaran = expenseKasLaci + expenseDanaOwner;
    const marginKotor = totalOmzet - totalHpp;
    const marginKotorPct = totalOmzet > 0 ? Math.round((marginKotor / totalOmzet) * 100) : 0;
    const labaBersih = marginKotor - totalPengeluaran;
    const estimasiSaldoLaci = (modalAwalLaci || 0) + paymentStats.Tunai.total - expenseKasLaci;

    const topMenus = Object.entries(menuCounts)
      .map(([name, qty]) => ({ name, qty }))
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 8);

    const guruDiscountList = Object.values(guruDiscounts).sort(
      (a, b) => b.potongan - a.potongan || b.cups - a.cups
    );
    const menuDiscountList = Object.values(menuDiscounts).sort(
      (a, b) => b.potongan - a.potongan
    );

    return {
      totalOmzet,
      totalQty,
      totalDiskon,
      totalHpp,
      marginKotor,
      marginKotorPct,
      labaBersih,
      expenseKasLaci,
      expenseDanaOwner,
      totalPengeluaran,
      estimasiSaldoLaci,
      totalPotonganMember,
      memberTxCount,
      totalMemberCups,
      guruDiscountList,
      menuDiscountList,
      txCount: filteredTx.length,
      avgOrder: filteredTx.length > 0 ? Math.round(totalOmzet / filteredTx.length) : 0,
      shift1Omzet,
      shift1Count,
      shift2Omzet,
      shift2Count,
      paymentStats,
      topMenus,
    };
  }, [filteredTx, filteredExpenses, menuByName, modalAwalLaci]);

  const handleExportCSV = () => {
    const headers = [
      'No_Invoice',
      'Tanggal',
      'Jam',
      'Shift',
      'Nama_Kasir',
      'Tipe_Pesanan',
      'Meja_Area',
      'Detail_Item',
      'Total_Qty',
      'Subtotal',
      'Nama_Promo',
      'Nilai_Diskon',
      'Total_Akhir',
      'Metode_Bayar',
      'Uang_Bayar',
      'Kembalian',
      'Tipe_Pelanggan',
      'Nama_Member',
      'Jumlah_Cup_Member',
      'Total_Potongan_Member',
      'Total_HPP',
      'Catatan_Reward',
    ];

    const escapeCsv = (val: string | number | undefined) => {
      const str = String(val ?? '');
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const rows = filteredTx.map((tx) =>
      [
        tx.No_Invoice,
        tx.Tanggal,
        tx.Jam,
        tx.Shift,
        tx.Nama_Kasir,
        tx.Tipe_Pesanan,
        tx.Meja_Area,
        tx.Detail_Item,
        tx.Total_Qty,
        tx.Subtotal,
        tx.Nama_Promo,
        tx.Nilai_Diskon,
        tx.Total_Akhir,
        tx.Metode_Bayar,
        tx.Uang_Bayar,
        tx.Kembalian,
        tx.Tipe_Pelanggan || 'Umum',
        tx.Nama_Member || '-',
        tx.Jumlah_Cup_Member || 0,
        tx.Total_Potongan_Member || 0,
        tx.Total_HPP || 0,
        tx.Catatan_Reward || '',
      ]
        .map(escapeCsv)
        .join(',')
    );

    const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    const rangeLabel = startDate && endDate ? `${startDate}_sd_${endDate}` : 'semua';
    link.download = `laporan-coffee-b-${rangeLabel}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const shift1Pct =
    summary.totalOmzet > 0
      ? Math.round((summary.shift1Omzet / summary.totalOmzet) * 100)
      : 0;
  const shift2Pct =
    summary.totalOmzet > 0 ? 100 - shift1Pct : 0;

  return (
    <div className="space-y-5">
      {/* Header & Filter Bar */}
      <div className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-2xl font-bold text-[#2C1E16]">
              Rekap Laporan Penjualan
            </h1>
            <p className="text-sm text-[#6E5647] mt-0.5">
              Ringkasan omzet shift, metode pembayaran, menu terlaris, margin HPP, potongan member, dan uang keluar.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onRefresh}
              disabled={isSyncing}
              className="px-3.5 py-2 rounded-xl border border-[#E4D8C5] bg-white hover:bg-[#F7F1E5] text-xs font-semibold text-[#2C1E16] flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>Tarik Data Sheets</span>
            </button>
            <button
              type="button"
              onClick={handleExportCSV}
              disabled={filteredTx.length === 0}
              className="px-4 py-2 rounded-xl bg-[#B07D4F] hover:bg-[#94653B] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </button>
            <button
              type="button"
              onClick={onLockOwner}
              className="px-3.5 py-2 rounded-xl border border-[#E4D8C5] text-xs font-semibold text-[#6E5647] hover:text-[#2C1E16] hover:bg-[#F7F1E5] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Kunci Owner</span>
            </button>
          </div>
        </div>

        {/* Date Filter Controls */}
        <div className="pt-3 border-t border-[#E4D8C5] flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-[#6E5647]">Periode:</span>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="px-3 py-1.5 rounded-lg bg-white border border-[#E4D8C5] text-xs font-mono text-[#2C1E16]"
              aria-label="Dari tanggal"
            />
            <span className="text-xs text-[#6E5647]">s/d</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="px-3 py-1.5 rounded-lg bg-white border border-[#E4D8C5] text-xs font-mono text-[#2C1E16]"
              aria-label="Sampai tanggal"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'today', label: 'Hari Ini' },
                { id: '7d', label: '7 Hari' },
                { id: 'month', label: 'Bulan Ini' },
                { id: 'all', label: 'Semua' },
              ] as const
            ).map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.id)}
                className="px-3 py-1.5 rounded-lg border border-[#E4D8C5] bg-[#F7F1E5]/70 hover:bg-[#EFE7D8] text-xs font-medium text-[#2C1E16] cursor-pointer whitespace-nowrap"
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* KPI Overview Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-[#6E5647] mb-1">
            <span>Total Omzet</span>
            <TrendingUp className="w-4 h-4 text-[#B07D4F]" />
          </div>
          <div className="font-mono font-bold text-xl sm:text-2xl text-[#2C1E16] tabular-nums">
            {formatRupiah(summary.totalOmzet)}
          </div>
          <div className="text-[11px] text-[#6E5647] mt-1 tabular-nums">
            Diskon promo/manual: {formatRupiah(summary.totalDiskon)}
          </div>
        </div>

        <div className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-[#6E5647] mb-1">
            <span>Jumlah Transaksi</span>
            <Receipt className="w-4 h-4 text-[#B07D4F]" />
          </div>
          <div className="font-mono font-bold text-xl sm:text-2xl text-[#2C1E16] tabular-nums">
            {summary.txCount}
          </div>
          <div className="text-[11px] text-[#6E5647] mt-1 tabular-nums">
            Total item terjual: {summary.totalQty} cup/item
          </div>
        </div>

        <div className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-[#6E5647] mb-1">
            <span>Rata-Rata Order</span>
            <CreditCard className="w-4 h-4 text-[#B07D4F]" />
          </div>
          <div className="font-mono font-bold text-xl sm:text-2xl text-[#2C1E16] tabular-nums">
            {formatRupiah(summary.avgOrder)}
          </div>
          <div className="text-[11px] text-[#6E5647] mt-1">
            Per struk transaksi
          </div>
        </div>

        <div className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-[#6E5647] mb-1">
            <span>Menu Teratas</span>
            <Award className="w-4 h-4 text-[#B07D4F]" />
          </div>
          <div className="font-display font-bold text-lg text-[#2C1E16] truncate">
            {summary.topMenus[0]?.name || 'Belum ada data'}
          </div>
          <div className="text-[11px] text-[#6E5647] mt-1 tabular-nums">
            {summary.topMenus[0] ? `${summary.topMenus[0].qty} terjual` : '—'}
          </div>
        </div>
      </div>

      {/* Owner Financial, Margin, Member Discount & Expense Recap */}
      {hasOwnerElevation && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* 1. Penjualan Bersih, HPP & Laba/Margin Kotor */}
            <div className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-base text-[#2C1E16]">
                  1. Margin HPP & Laba Bersih
                </h2>
                <TrendingUp className="w-4 h-4 text-[#B07D4F]" />
              </div>
              <div className="space-y-1.5 text-xs tabular-nums">
                <div className="flex justify-between text-[#6E5647]">
                  <span>Penjualan Bersih</span>
                  <span className="font-mono font-semibold text-[#2C1E16]">
                    {formatRupiah(summary.totalOmzet)}
                  </span>
                </div>
                <div className="flex justify-between text-[#6E5647]">
                  <span>Total HPP (Modal Cup)</span>
                  <span className="font-mono text-red-700">
                    -{formatRupiah(summary.totalHpp)}
                  </span>
                </div>
                <div className="flex justify-between font-semibold text-[#2C1E16] pt-1 border-t border-dotted border-[#E4D8C5]">
                  <span>Margin Kotor ({summary.marginKotorPct}%)</span>
                  <span className="font-mono text-emerald-700">
                    {formatRupiah(summary.marginKotor)}
                  </span>
                </div>
                <div className="flex justify-between text-[#6E5647]">
                  <span>Total Uang Keluar</span>
                  <span className="font-mono text-red-700">
                    -{formatRupiah(summary.totalPengeluaran)}
                  </span>
                </div>
                <div className="flex justify-between items-baseline pt-2 border-t border-[#E4D8C5]">
                  <span className="font-display font-bold text-sm text-[#2C1E16]">
                    Estimasi Laba Bersih
                  </span>
                  <span
                    className={`font-mono font-bold text-lg ${
                      summary.labaBersih < 0 ? 'text-red-700' : 'text-emerald-700'
                    }`}
                  >
                    {formatRupiah(summary.labaBersih)}
                  </span>
                </div>
              </div>
            </div>

            {/* 2. Potongan Harga Member Guru */}
            <div className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-base text-[#2C1E16]">
                  2. Selisih Potongan Member
                </h2>
                <GraduationCap className="w-4 h-4 text-[#B07D4F]" />
              </div>
              <div className="font-mono font-bold text-2xl text-[#B07D4F] tabular-nums">
                {formatRupiah(summary.totalPotonganMember)}
              </div>
              <div className="pt-2 border-t border-[#E4D8C5] space-y-1 text-xs text-[#6E5647] tabular-nums">
                <div className="flex justify-between">
                  <span>Transaksi Member Guru</span>
                  <strong className="font-mono text-[#2C1E16]">
                    {summary.memberTxCount} transaksi
                  </strong>
                </div>
                <div className="flex justify-between">
                  <span>Total Cup Member Terbeli</span>
                  <strong className="font-mono text-[#2C1E16]">
                    {summary.totalMemberCups} cup
                  </strong>
                </div>
              </div>
            </div>

            {/* 3. Pemisahan Uang Keluar & Kas Laci */}
            <div className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display font-bold text-base text-[#2C1E16]">
                  3. Rekap Sumber Uang Keluar
                </h2>
                <Wallet className="w-4 h-4 text-[#B07D4F]" />
              </div>
              <div className="space-y-1.5 text-xs tabular-nums">
                <div className="flex justify-between items-center text-[#6E5647]">
                  <span className="inline-flex items-center gap-1">
                    <Banknote className="w-3.5 h-3.5 text-[#B07D4F]" />
                    <span>Kas Laci (Cash)</span>
                  </span>
                  <span className="font-mono font-semibold text-red-700">
                    -{formatRupiah(summary.expenseKasLaci)}
                  </span>
                </div>
                <div className="flex justify-between items-center text-[#6E5647]">
                  <span className="inline-flex items-center gap-1">
                    <Building2 className="w-3.5 h-3.5 text-[#2C1E16]" />
                    <span>Dana Owner / TF / QRIS</span>
                  </span>
                  <span className="font-mono font-semibold text-[#2C1E16]">
                    {formatRupiah(summary.expenseDanaOwner)}
                  </span>
                </div>
                <div className="flex justify-between font-semibold text-[#2C1E16] pt-1 border-t border-dotted border-[#E4D8C5]">
                  <span>Total Seluruh Uang Keluar</span>
                  <span className="font-mono">{formatRupiah(summary.totalPengeluaran)}</span>
                </div>
                <div className="flex justify-between items-baseline pt-2 border-t border-[#E4D8C5]">
                  <span className="font-semibold text-[#2C1E16]">Estimasi Saldo Kas Laci</span>
                  <span
                    className={`font-mono font-bold text-base ${
                      summary.estimasiSaldoLaci < 0 ? 'text-red-700' : 'text-emerald-700'
                    }`}
                  >
                    {formatRupiah(summary.estimasiSaldoLaci)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Rincian Potongan Member per Guru / per Item Menu */}
          <div className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl overflow-hidden">
            <div className="px-5 py-3.5 border-b border-[#E4D8C5] flex flex-wrap items-center justify-between gap-3 bg-[#F7F1E5]/50">
              <div className="font-display font-bold text-sm text-[#2C1E16]">
                Rincian Potongan Harga Member
              </div>
              <div className="flex items-center gap-1 p-1 bg-[#EFE7D8] border border-[#E4D8C5] rounded-xl">
                <button
                  type="button"
                  onClick={() => setMemberBreakdownTab('guru')}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                    memberBreakdownTab === 'guru'
                      ? 'bg-[#B07D4F] text-white'
                      : 'text-[#6E5647] hover:text-[#2C1E16]'
                  }`}
                >
                  Per Nama Guru ({summary.guruDiscountList.length})
                </button>
                <button
                  type="button"
                  onClick={() => setMemberBreakdownTab('menu')}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                    memberBreakdownTab === 'menu'
                      ? 'bg-[#B07D4F] text-white'
                      : 'text-[#6E5647] hover:text-[#2C1E16]'
                  }`}
                >
                  Per Item Menu ({summary.menuDiscountList.length})
                </button>
              </div>
            </div>

            {memberBreakdownTab === 'guru' ? (
              summary.guruDiscountList.length === 0 ? (
                <div className="p-6 text-center text-xs text-[#6E5647]">
                  Belum ada transaksi Member Guru pada periode ini.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-[#E4D8C5] bg-[#F7F1E5]/60 text-[#6E5647]">
                        <th className="py-2.5 px-4">Nama Guru</th>
                        <th className="py-2.5 px-4 text-right">Transaksi</th>
                        <th className="py-2.5 px-4 text-right">Cup Dibeli</th>
                        <th className="py-2.5 px-4 text-right">Total Belanja</th>
                        <th className="py-2.5 px-4 text-right">Selisih Potongan Member</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E4D8C5] tabular-nums">
                      {summary.guruDiscountList.map((row) => (
                        <tr key={row.name} className="hover:bg-[#F7F1E5]/35">
                          <td className="py-2.5 px-4 font-semibold text-[#2C1E16]">{row.name}</td>
                          <td className="py-2.5 px-4 text-right font-mono">{row.txCount}x</td>
                          <td className="py-2.5 px-4 text-right font-mono">{row.cups} cup</td>
                          <td className="py-2.5 px-4 text-right font-mono">
                            {formatRupiah(row.belanja)}
                          </td>
                          <td className="py-2.5 px-4 text-right font-mono font-bold text-[#B07D4F]">
                            {formatRupiah(row.potongan)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )
            ) : summary.menuDiscountList.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#6E5647]">
                Belum ada potongan harga member per item menu pada periode ini.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E4D8C5] bg-[#F7F1E5]/60 text-[#6E5647]">
                      <th className="py-2.5 px-4">Nama Menu</th>
                      <th className="py-2.5 px-4 text-right">Qty (Harga Member)</th>
                      <th className="py-2.5 px-4 text-right">Total Selisih Potongan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4D8C5] tabular-nums">
                    {summary.menuDiscountList.map((row) => (
                      <tr key={row.name} className="hover:bg-[#F7F1E5]/35">
                        <td className="py-2.5 px-4 font-semibold text-[#2C1E16]">{row.name}</td>
                        <td className="py-2.5 px-4 text-right font-mono">{row.qty} cup</td>
                        <td className="py-2.5 px-4 text-right font-mono font-bold text-[#B07D4F]">
                          {formatRupiah(row.potongan)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Breakdown Panels: Shift Comparison, Payment Methods, Top Menu */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Shift 1 vs Shift 2 */}
        <div className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#B07D4F]" />
            <h2 className="font-display font-bold text-base text-[#2C1E16]">
              Omzet Shift 1 vs Shift 2
            </h2>
          </div>

          <div className="space-y-3 tabular-nums">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-semibold text-[#2C1E16]">
                  Shift 1 (08.00 – 15.00)
                </span>
                <span className="font-mono font-semibold text-[#2C1E16]">
                  {formatRupiah(summary.shift1Omzet)}
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-[#EFE7D8] overflow-hidden">
                <div
                  className="h-full bg-[#B07D4F] rounded-full"
                  style={{ width: `${shift1Pct}%` }}
                />
              </div>
              <div className="text-[11px] text-[#6E5647] mt-1">
                {summary.shift1Count} transaksi · {shift1Pct}% dari total omzet
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-semibold text-[#2C1E16]">
                  Shift 2 (15.00 – 22.00)
                </span>
                <span className="font-mono font-semibold text-[#2C1E16]">
                  {formatRupiah(summary.shift2Omzet)}
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-[#EFE7D8] overflow-hidden">
                <div
                  className="h-full bg-[#2C1E16] rounded-full"
                  style={{ width: `${shift2Pct}%` }}
                />
              </div>
              <div className="text-[11px] text-[#6E5647] mt-1">
                {summary.shift2Count} transaksi · {shift2Pct}% dari total omzet
              </div>
            </div>
          </div>
        </div>

        {/* Tunai vs QRIS vs Transfer */}
        <div className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-[#B07D4F]" />
            <h2 className="font-display font-bold text-base text-[#2C1E16]">
              Rincian Metode Pembayaran
            </h2>
          </div>

          <div className="divide-y divide-[#E4D8C5] text-sm tabular-nums">
            {(['Tunai', 'QRIS', 'Transfer'] as const).map((method) => {
              const stat = summary.paymentStats[method];
              const pct =
                summary.totalOmzet > 0
                  ? Math.round((stat.total / summary.totalOmzet) * 100)
                  : 0;
              return (
                <div key={method} className="py-2.5 flex items-center justify-between">
                  <div>
                    <div className="font-semibold text-[#2C1E16]">{method}</div>
                    <div className="text-[11px] text-[#6E5647]">
                      {stat.count} transaksi · {pct}%
                    </div>
                  </div>
                  <div className="font-mono font-bold text-[#2C1E16]">
                    {formatRupiah(stat.total)}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Menu Terlaris */}
        <div className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-[#B07D4F]" />
            <h2 className="font-display font-bold text-base text-[#2C1E16]">
              Menu Terlaris
            </h2>
          </div>

          {summary.topMenus.length === 0 ? (
            <p className="text-xs text-[#6E5647] py-4">
              Belum ada data penjualan pada periode yang dipilih.
            </p>
          ) : (
            <div className="divide-y divide-[#E4D8C5] text-xs tabular-nums">
              {summary.topMenus.map((item, idx) => (
                <div key={item.name} className="py-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono font-bold text-[#B07D4F] w-5 shrink-0">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span className="font-medium text-[#2C1E16] truncate">
                      {item.name}
                    </span>
                  </div>
                  <span className="font-mono font-semibold text-[#2C1E16] shrink-0">
                    {item.qty} terjual
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Transaction Ledger Table */}
      <div className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4D8C5] flex items-center justify-between">
          <h2 className="font-display font-bold text-base text-[#2C1E16]">
            Riwayat Transaksi ({filteredTx.length})
          </h2>
          <span className="text-xs text-[#6E5647]">
            Data bersifat read-only dari tab Transaksi
          </span>
        </div>

        {filteredTx.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#6E5647]">
            Tidak ada transaksi pada rentang tanggal yang dipilih.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E4D8C5] bg-[#F7F1E5]/70 text-xs font-semibold text-[#6E5647]">
                  <th className="py-3 px-4">Invoice & Waktu</th>
                  <th className="py-3 px-4">Shift & Kasir</th>
                  <th className="py-3 px-4">Pesanan</th>
                  <th className="py-3 px-4">Detail Item</th>
                  <th className="py-3 px-4">Metode</th>
                  <th className="py-3 px-4 text-right">Total Akhir</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E4D8C5] text-xs">
                {filteredTx.map((tx) => (
                  <tr key={tx.No_Invoice} className="hover:bg-[#F7F1E5]/35">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-mono font-semibold text-[#2C1E16] tabular-nums">
                        {tx.No_Invoice}
                      </div>
                      <div className="text-[11px] text-[#6E5647] font-mono tabular-nums">
                        {tx.Tanggal} · {tx.Jam}
                        {tx.syncPending ? ' · Pending Sync' : ''}
                      </div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-medium text-[#2C1E16]">{tx.Nama_Kasir}</div>
                      <div className="text-[11px] text-[#6E5647]">{tx.Shift}</div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-medium text-[#2C1E16]">{tx.Tipe_Pesanan}</div>
                      <div className="text-[11px] text-[#6E5647]">{tx.Meja_Area}</div>
                      {tx.Tipe_Pelanggan === 'Member' && tx.Nama_Member && tx.Nama_Member !== '-' && (
                        <div className="text-[11px] font-semibold text-[#B07D4F]">
                          Member: {tx.Nama_Member} ({tx.Jumlah_Cup_Member || 0} cup)
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 max-w-xs">
                      <div className="text-[#2C1E16] line-clamp-2">{tx.Detail_Item}</div>
                      {tx.Nilai_Diskon > 0 && (
                        <div className="text-[11px] text-emerald-700 tabular-nums">
                          Promo: {tx.Nama_Promo} (-{formatRupiah(tx.Nilai_Diskon)})
                        </div>
                      )}
                      {(tx.Total_Potongan_Member || 0) > 0 && (
                        <div className="text-[11px] text-[#B07D4F] tabular-nums">
                          Potongan Member: {formatRupiah(tx.Total_Potongan_Member || 0)}
                        </div>
                      )}
                      {tx.Catatan_Reward && (
                        <div className="text-[11px] font-semibold text-emerald-700">
                          {tx.Catatan_Reward}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap font-medium text-[#2C1E16]">
                      {tx.Metode_Bayar}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap font-mono font-bold text-[#2C1E16] tabular-nums">
                      {formatRupiah(tx.Total_Akhir)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
