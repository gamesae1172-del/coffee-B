import React, { useMemo, useState } from 'react';
import {
  Users,
  Plus,
  Pencil,
  Trash2,
  RotateCcw,
  Check,
  X,
  Lock,
  RefreshCw,
  Search,
  Gift,
  ShieldAlert,
  Eye,
  Clock,
  Receipt,
  Coffee,
} from 'lucide-react';
import { MemberItem, MemberStatus, TransactionRecord } from '../types/pos';
import { formatRupiah, parseDetailItemsForReport } from '../utils/formatters';

interface MembersManagerProps {
  members: MemberItem[];
  transactions: TransactionRecord[];
  canManageMembers: boolean;
  isSyncing?: boolean;
  pendingMasterCount?: number;
  onSyncAll?: () => Promise<{ synced: boolean }>;
  onRefresh?: () => Promise<void>;
  onSaveMember: (
    member: MemberItem
  ) => Promise<{ synced: boolean; syncError?: string }>;
  onDeleteMember: (
    id: string
  ) => Promise<{ synced: boolean; syncError?: string }>;
  onResetMemberPoints: (
    id: string,
    akumulasiCup: number,
    totalReward?: number
  ) => Promise<{ synced: boolean; syncError?: string }>;
  onLockOwner?: () => void;
}

export const MembersManager: React.FC<MembersManagerProps> = ({
  members,
  transactions,
  canManageMembers,
  isSyncing = false,
  pendingMasterCount = 0,
  onSyncAll,
  onRefresh,
  onSaveMember,
  onDeleteMember,
  onResetMemberPoints,
  onLockOwner,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Semua' | MemberStatus>('Semua');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'warn'; text: string } | null>(null);
  const [detailMemberId, setDetailMemberId] = useState<string | null>(null);

  // Add/Edit form state (Owner only)
  const [editingId, setEditingId] = useState<string | null>(null);
  const [namaGuru, setNamaGuru] = useState('');
  const [status, setStatus] = useState<MemberStatus>('Aktif');
  const [akumulasiCupInput, setAkumulasiCupInput] = useState('0');
  const [totalRewardInput, setTotalRewardInput] = useState('0');
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const showSyncFeedback = (label: string, synced: boolean, syncError?: string) => {
    setFeedback({
      type: synced ? 'ok' : 'warn',
      text: synced
        ? `${label} berhasil disimpan ke Google Sheets & disinkronkan ke semua akun.`
        : syncError ||
          `${label} disimpan di server/perangkat. Klik "Sinkronkan" untuk kirim ke Google Sheets.`,
    });
  };

  const resetForm = () => {
    setEditingId(null);
    setNamaGuru('');
    setStatus('Aktif');
    setAkumulasiCupInput('0');
    setTotalRewardInput('0');
  };

  const handleEdit = (m: MemberItem) => {
    if (!canManageMembers) return;
    setEditingId(m.ID_Member);
    setNamaGuru(m.Nama_Guru);
    setStatus(m.Status);
    setAkumulasiCupInput(String(Math.max(0, m.Akumulasi_Cup || 0)));
    setTotalRewardInput(String(Math.max(0, m.Total_Reward_Diklaim || 0)));
    setConfirmDeleteId(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageMembers) return;
    const cleanedName = namaGuru.trim();
    if (!cleanedName) {
      setFeedback({ type: 'warn', text: 'Masukkan Nama Guru terlebih dahulu.' });
      return;
    }

    const duplicate = members.find(
      (m) =>
        m.ID_Member.trim().toLowerCase() !== (editingId || '').trim().toLowerCase() &&
        m.Nama_Guru.trim().toLowerCase() === cleanedName.toLowerCase()
    );
    if (duplicate) {
      setFeedback({
        type: 'warn',
        text: `Member dengan nama "${cleanedName}" sudah terdaftar. Setiap guru harus terpisah agar poin tidak tercampur.`,
      });
      return;
    }

    const nextCups = Math.max(0, Math.round(Number(akumulasiCupInput.replace(/\D/g, '')) || 0));
    const nextRewards = Math.max(0, Math.round(Number(totalRewardInput.replace(/\D/g, '')) || 0));

    setIsSaving(true);
    try {
      const existing = editingId
        ? members.find((m) => m.ID_Member.trim().toLowerCase() === editingId.trim().toLowerCase())
        : null;
      const payload: MemberItem = {
        ID_Member: editingId || `MBR-${Date.now().toString(36).toUpperCase()}`,
        Nama_Guru: cleanedName,
        Akumulasi_Cup: editingId ? nextCups : existing?.Akumulasi_Cup ?? 0,
        Total_Reward_Diklaim: editingId ? nextRewards : existing?.Total_Reward_Diklaim ?? 0,
        Status: status,
        Total_Transaksi: existing?.Total_Transaksi ?? 0,
        Total_Cup_Terbeli: existing?.Total_Cup_Terbeli ?? 0,
        Total_Belanja: existing?.Total_Belanja ?? 0,
        Total_Diskon_Member: existing?.Total_Diskon_Member ?? 0,
        Terakhir_Beli: existing?.Terakhir_Beli ?? '',
      };
      const res = await onSaveMember(payload);
      showSyncFeedback(
        editingId ? `Data "${cleanedName}"` : `Member "${cleanedName}"`,
        res.synced,
        res.syncError
      );
      resetForm();
    } catch (err) {
      setFeedback({
        type: 'warn',
        text: err instanceof Error ? err.message : 'Gagal menyimpan data member.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const handleResetCup = async (m: MemberItem) => {
    if (!canManageMembers) return;
    try {
      const res = await onResetMemberPoints(m.ID_Member, 0, undefined);
      showSyncFeedback(
        `Akumulasi cup "${m.Nama_Guru}" direset ke 0`,
        res.synced,
        res.syncError
      );
    } catch (err) {
      setFeedback({
        type: 'warn',
        text: err instanceof Error ? err.message : 'Gagal mereset cup member.',
      });
    }
  };

  const handleManualSyncAll = async () => {
    if (!onSyncAll) return;
    try {
      const res = await onSyncAll();
      setFeedback({
        type: 'ok',
        text: res.synced
          ? 'Data Member Guru berhasil disinkronkan ke Google Sheets & semua perangkat.'
          : 'Data Member diperbarui di server lokal.',
      });
    } catch (err) {
      setFeedback({
        type: 'warn',
        text: err instanceof Error ? err.message : 'Gagal menyinkronkan data.',
      });
    }
  };

  const handleManualRefresh = async () => {
    if (!onRefresh) return;
    try {
      await onRefresh();
      setFeedback({
        type: 'ok',
        text: 'Data Member Guru terbaru berhasil dimuat dari server / Google Sheets.',
      });
    } catch (err) {
      setFeedback({
        type: 'warn',
        text: err instanceof Error ? err.message : 'Gagal memuat data member terbaru.',
      });
    }
  };

  // Pre-compute transaction history per member (case-insensitive & trimmed ID or Nama_Guru)
  const txByMemberKey = useMemo(() => {
    const map = new Map<string, TransactionRecord[]>();
    for (const m of members) {
      const idLower = m.ID_Member.trim().toLowerCase();
      const nameLower = m.Nama_Guru.trim().toLowerCase();
      const matched = transactions
        .filter((tx) => {
          if (tx.Tipe_Pelanggan !== 'Member') return false;
          const txIdLower = String(tx.ID_Member || '').trim().toLowerCase();
          const txNameLower = String(tx.Nama_Member || '').trim().toLowerCase();
          return (
            (txIdLower !== '' && txIdLower === idLower) ||
            (txNameLower !== '' && txNameLower !== '-' && txNameLower === nameLower)
          );
        })
        .sort((a, b) => `${b.Tanggal} ${b.Jam}`.localeCompare(`${a.Tanggal} ${a.Jam}`));
      map.set(m.ID_Member, matched);
    }
    return map;
  }, [members, transactions]);

  const getMemberMetrics = (m: MemberItem) => {
    const memberTxs = txByMemberKey.get(m.ID_Member) || [];
    const derivedTxCount = memberTxs.length;
    const derivedCups = memberTxs.reduce(
      (sum, tx) => sum + (Number(tx.Jumlah_Cup_Member) || 0),
      0
    );
    const derivedBelanja = memberTxs.reduce(
      (sum, tx) => sum + (Number(tx.Total_Akhir) || 0),
      0
    );
    const derivedDiskon = memberTxs.reduce(
      (sum, tx) => sum + (Number(tx.Total_Potongan_Member) || 0),
      0
    );
    const latestTx = memberTxs[0];
    const derivedLastBuy = latestTx ? `${latestTx.Tanggal} ${latestTx.Jam}`.trim() : '';

    return {
      totalTransaksi:
        (m.Total_Transaksi || 0) > 0 ? m.Total_Transaksi || 0 : derivedTxCount,
      totalCupTerbeli:
        (m.Total_Cup_Terbeli || 0) > 0 ? m.Total_Cup_Terbeli || 0 : derivedCups,
      totalBelanja:
        (m.Total_Belanja || 0) > 0 ? m.Total_Belanja || 0 : derivedBelanja,
      totalDiskonMember:
        (m.Total_Diskon_Member || 0) > 0 ? m.Total_Diskon_Member || 0 : derivedDiskon,
      terakhirBeli: (m.Terakhir_Beli || '').trim() || derivedLastBuy,
      memberTxs,
    };
  };

  const filteredMembers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return members.filter((m) => {
      if (statusFilter !== 'Semua' && m.Status !== statusFilter) return false;
      if (q && !m.Nama_Guru.toLowerCase().includes(q) && !m.ID_Member.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [members, searchQuery, statusFilter]);

  const stats = useMemo(() => {
    const activeCount = members.filter((m) => m.Status === 'Aktif').length;
    const readyRewardCount = members.filter(
      (m) => m.Status === 'Aktif' && (m.Akumulasi_Cup || 0) >= 10
    ).length;
    const totalRewardsClaimed = members.reduce(
      (sum, m) => sum + (m.Total_Reward_Diklaim || 0),
      0
    );
    return { activeCount, readyRewardCount, totalRewardsClaimed };
  }, [members]);

  const detailMember = useMemo(
    () => members.find((m) => m.ID_Member === detailMemberId) || null,
    [members, detailMemberId]
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#2C1E16]">
            Data Member Khusus Guru & Reward Cup
          </h1>
          <p className="text-sm text-[#6E5647] mt-0.5">
            Pantau akumulasi cup, progres stamp 10 cup (Gratis 1 Cup Lecykult / Mango Kult), total belanja, potongan harga member, dan rincian item per guru.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onRefresh && (
            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={isSyncing}
              className="px-3.5 py-2 rounded-xl border border-[#E4D8C5] bg-white hover:bg-[#F7F1E5] text-xs font-semibold text-[#2C1E16] flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>Tarik Data Terbaru</span>
            </button>
          )}
          {canManageMembers && onSyncAll && (
            <button
              type="button"
              onClick={handleManualSyncAll}
              disabled={isSyncing}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 ${
                pendingMasterCount > 0
                  ? 'bg-[#B07D4F] hover:bg-[#94653B] text-white'
                  : 'bg-[#2C1E16] hover:bg-[#3E2B20] text-[#F7F1E5]'
              }`}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>{isSyncing ? 'Menyinkronkan...' : 'Sinkronkan Semua Akun'}</span>
            </button>
          )}
          {canManageMembers && onLockOwner && (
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

      {/* Isolation Policy & Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <div className="md:col-span-2 bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-4 flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#F7F1E5] border border-[#E4D8C5] flex items-center justify-center shrink-0 text-[#B07D4F]">
            <ShieldAlert className="w-4 h-4" />
          </div>
          <div className="text-xs text-[#6E5647] leading-relaxed">
            <div className="font-semibold text-[#2C1E16] mb-0.5">
              Aturan Isolasi Poin & Akumulasi Otomatis
            </div>
            Poin dihitung ketat per masing-masing Nama Guru (1 cup minuman berbayar = 1 stamp, sisa cup di atas 10 otomatis terbawa/carry-over saat klaim). Klik baris guru untuk melihat rincian item yang dibeli.
          </div>
        </div>

        <div className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-[#6E5647] mb-1">
            <span>Member Aktif</span>
            <Users className="w-4 h-4 text-[#B07D4F]" />
          </div>
          <div className="font-mono font-bold text-2xl text-[#2C1E16] tabular-nums">
            {stats.activeCount}
          </div>
          <div className="text-[11px] text-[#6E5647] mt-0.5 tabular-nums">
            {stats.readyRewardCount} guru berhak Free 1 Cup
          </div>
        </div>

        <div className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-4">
          <div className="flex items-center justify-between text-xs text-[#6E5647] mb-1">
            <span>Total Reward Diklaim</span>
            <Gift className="w-4 h-4 text-[#B07D4F]" />
          </div>
          <div className="font-mono font-bold text-2xl text-[#2C1E16] tabular-nums">
            {stats.totalRewardsClaimed}
          </div>
          <div className="text-[11px] text-[#6E5647] mt-0.5">
            Free Lecykult / Mango Kult
          </div>
        </div>
      </div>

      {!canManageMembers && (
        <div className="px-4 py-3 rounded-xl border border-[#E4D8C5] bg-[#FFFDF9] text-xs text-[#6E5647] flex items-center gap-2">
          <Eye className="w-4 h-4 text-[#B07D4F] shrink-0" />
          <span>
            <strong className="text-[#2C1E16]">Mode Lihat Kasir:</strong> Data transaksi dan progres cup otomatis bertambah saat checkout selesai. Penambahan, edit, atau reset poin member hanya dilakukan oleh Owner.
          </span>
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
        {/* Form Tambah / Edit Member (Owner Only) */}
        {canManageMembers && (
          <form
            onSubmit={handleSubmit}
            className="lg:col-span-4 bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-lg text-[#2C1E16]">
                {editingId ? 'Edit Data Guru' : 'Tambah Member Guru'}
              </h2>
              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="text-xs text-[#6E5647] hover:text-[#2C1E16] underline cursor-pointer"
                >
                  Batal Edit
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2C1E16] mb-1.5">
                Nama Guru
              </label>
              <input
                type="text"
                value={namaGuru}
                onChange={(e) => setNamaGuru(e.target.value)}
                placeholder="Contoh: Ibu Sari / Pak Budi"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E4D8C5] text-sm text-[#2C1E16] focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
                required
              />
              <p className="text-[11px] text-[#6E5647] mt-1">
                Data member hanya memerlukan Nama Guru (tanpa nomor HP atau email).
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2C1E16] mb-1.5">
                Status Member
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as MemberStatus)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E4D8C5] text-sm text-[#2C1E16] focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
              >
                <option value="Aktif">Aktif</option>
                <option value="Nonaktif">Nonaktif</option>
              </select>
            </div>

            {editingId && (
              <div className="p-3.5 rounded-xl bg-[#F7F1E5]/70 border border-[#E4D8C5] grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-[#2C1E16] mb-1">
                    Koreksi Akumulasi Cup
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={akumulasiCupInput}
                    onChange={(e) => setAkumulasiCupInput(e.target.value.replace(/\D/g, ''))}
                    className="w-full px-3 py-2 rounded-lg bg-white border border-[#E4D8C5] font-mono text-sm text-[#2C1E16] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#2C1E16] mb-1">
                    Total Reward Diklaim
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={totalRewardInput}
                    onChange={(e) => setTotalRewardInput(e.target.value.replace(/\D/g, ''))}
                    className="w-full px-3 py-2 rounded-lg bg-white border border-[#E4D8C5] font-mono text-sm text-[#2C1E16] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={isSaving}
              className="w-full py-3 px-4 rounded-xl bg-[#2C1E16] hover:bg-[#3E2B20] text-[#F7F1E5] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
            >
              {editingId ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              <span>
                {isSaving
                  ? 'Menyimpan...'
                  : editingId
                  ? 'Simpan Perubahan Member'
                  : 'Daftarkan Member Guru'}
              </span>
            </button>
          </form>
        )}

        {/* Member List */}
        <div
          className={`${
            canManageMembers ? 'lg:col-span-8' : 'lg:col-span-12'
          } bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl overflow-hidden`}
        >
          <div className="p-4 border-b border-[#E4D8C5] flex flex-wrap items-center justify-between gap-3 bg-[#F7F1E5]/50">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-[#6E5647] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama guru atau ID member..."
                className="w-full pl-9 pr-3 py-2 rounded-xl bg-white border border-[#E4D8C5] text-xs text-[#2C1E16] focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-[#EFE7D8] border border-[#E4D8C5] rounded-xl">
              {(['Semua', 'Aktif', 'Nonaktif'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                    statusFilter === st
                      ? 'bg-[#B07D4F] text-white'
                      : 'text-[#6E5647] hover:text-[#2C1E16]'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          {filteredMembers.length === 0 ? (
            <div className="p-10 text-center">
              <Users className="w-8 h-8 text-[#B07D4F] mx-auto mb-2" />
              <p className="font-display font-semibold text-[#2C1E16]">
                {members.length === 0
                  ? 'Belum ada Member Guru terdaftar'
                  : 'Nama guru tidak ditemukan'}
              </p>
              <p className="text-sm text-[#6E5647] mt-1">
                {canManageMembers
                  ? 'Tambahkan Nama Guru pada formulir di sebelah kiri untuk mengaktifkan harga member dan akumulasi cup.'
                  : 'Hubungi Akun Owner untuk mendaftarkan data Nama Guru.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E4D8C5] bg-[#F7F1E5]/70 text-xs font-semibold text-[#6E5647]">
                    <th className="py-3 px-4">Nama Guru</th>
                    <th className="py-3 px-3 text-center">Transaksi</th>
                    <th className="py-3 px-3 text-center">Total Cup</th>
                    <th className="py-3 px-4">Stamp Reward (10 Cup)</th>
                    <th className="py-3 px-3 text-right">Total Belanja</th>
                    <th className="py-3 px-3 text-right">Diskon Member</th>
                    <th className="py-3 px-3">Terakhir Beli</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4D8C5] text-sm">
                  {filteredMembers.map((m) => {
                    const cups = Math.max(0, m.Akumulasi_Cup || 0);
                    const pct = Math.min(100, Math.round((cups / 10) * 100));
                    const eligible = cups >= 10;
                    const isActive = m.Status === 'Aktif';
                    const metrics = getMemberMetrics(m);
                    return (
                      <tr
                        key={m.ID_Member}
                        onClick={() => setDetailMemberId(m.ID_Member)}
                        className="hover:bg-[#F7F1E5]/45 cursor-pointer transition-colors"
                      >
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[#2C1E16] flex items-center gap-1.5">
                            <span>{m.Nama_Guru}</span>
                          </div>
                          <div className="text-[11px] font-mono text-[#6E5647]">
                            {m.ID_Member} · Diklaim: {m.Total_Reward_Diklaim || 0}x
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center font-mono font-semibold text-[#2C1E16] tabular-nums text-xs">
                          {metrics.totalTransaksi}x
                        </td>
                        <td className="py-3 px-3 text-center font-mono font-semibold text-[#2C1E16] tabular-nums text-xs">
                          {metrics.totalCupTerbeli} cup
                        </td>
                        <td className="py-3 px-4 min-w-[190px]">
                          <div className="flex items-center justify-between text-xs mb-1 tabular-nums">
                            <span className="font-mono font-bold text-[#2C1E16]">
                              {cups}/10 cup
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-[#EFE7D8] overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${
                                eligible ? 'bg-emerald-600' : 'bg-[#B07D4F]'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          {eligible && (
                            <div className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700">
                              <Gift className="w-3 h-3 shrink-0" />
                              <span>Gratis 1 Cup (Lecykult / Mango Kult)</span>
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-xs font-semibold text-[#2C1E16] tabular-nums whitespace-nowrap">
                          {formatRupiah(metrics.totalBelanja)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-xs font-semibold text-[#B07D4F] tabular-nums whitespace-nowrap">
                          {formatRupiah(metrics.totalDiskonMember)}
                        </td>
                        <td className="py-3 px-3 font-mono text-[11px] text-[#6E5647] whitespace-nowrap tabular-nums">
                          {metrics.terakhirBeli || '—'}
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-block px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                              isActive
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-neutral-100 text-neutral-700 border-neutral-300'
                            }`}
                          >
                            {m.Status}
                          </span>
                        </td>
                        <td
                          className="py-3 px-4 text-right whitespace-nowrap"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setDetailMemberId(m.ID_Member)}
                              className="px-2.5 py-1.5 rounded-lg border border-[#E4D8C5] text-[11px] font-semibold text-[#2C1E16] hover:bg-[#F7F1E5] inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Eye className="w-3 h-3" />
                              <span>Detail</span>
                            </button>
                            {canManageMembers && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleResetCup(m)}
                                  title="Reset akumulasi cup ke 0"
                                  className="px-2 py-1.5 rounded-lg border border-[#E4D8C5] text-[11px] font-semibold text-[#6E5647] hover:text-[#2C1E16] hover:bg-[#F7F1E5] inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <RotateCcw className="w-3 h-3" />
                                  <span>Reset</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleEdit(m)}
                                  className="p-2 rounded-lg text-[#6E5647] hover:text-[#2C1E16] hover:bg-[#F7F1E5] cursor-pointer"
                                  aria-label={`Edit ${m.Nama_Guru}`}
                                >
                                  <Pencil className="w-4 h-4" />
                                </button>
                                {confirmDeleteId === m.ID_Member ? (
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        try {
                                          const res = await onDeleteMember(m.ID_Member);
                                          setConfirmDeleteId(null);
                                          showSyncFeedback(
                                            `Member "${m.Nama_Guru}" dihapus`,
                                            res.synced,
                                            res.syncError
                                          );
                                        } catch (err) {
                                          setConfirmDeleteId(null);
                                          setFeedback({
                                            type: 'warn',
                                            text:
                                              err instanceof Error
                                                ? err.message
                                                : 'Gagal menghapus member.',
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
                                    onClick={() => setConfirmDeleteId(m.ID_Member)}
                                    className="p-2 rounded-lg text-[#6E5647] hover:text-red-700 hover:bg-red-50 cursor-pointer"
                                    aria-label={`Hapus ${m.Nama_Guru}`}
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Modal Detail Member Guru & Rincian Item yang Dibeli */}
      {detailMember && (() => {
        const metrics = getMemberMetrics(detailMember);
        const cups = Math.max(0, detailMember.Akumulasi_Cup || 0);
        const eligible = cups >= 10;
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#2C1E16]/70 backdrop-blur-xs p-4"
            role="dialog"
            aria-modal="true"
            aria-label={`Detail Pembelian ${detailMember.Nama_Guru}`}
            onClick={() => setDetailMemberId(null)}
          >
            <div
              className="w-full max-w-2xl max-h-[90vh] bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl shadow-2xl flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 bg-[#2C1E16] text-[#F7F1E5] flex items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] text-[#F7F1E5]/75 font-mono">
                    {detailMember.ID_Member} · Status {detailMember.Status}
                  </div>
                  <h2 className="font-display font-bold text-lg">
                    {detailMember.Nama_Guru}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailMemberId(null)}
                  className="p-1.5 rounded-lg text-[#F7F1E5]/80 hover:text-white hover:bg-[#3E2B20] cursor-pointer"
                  aria-label="Tutup detail member"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-5 overflow-y-auto space-y-4">
                {eligible && (
                  <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center gap-2">
                    <Gift className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>
                      Status Reward Aktif: Gratis 1 Cup (Lecykult / Mango Kult) — Akumulasi saat ini {cups}/10 cup.
                    </span>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs tabular-nums">
                  <div className="p-3 rounded-xl bg-[#F7F1E5]/70 border border-[#E4D8C5]">
                    <div className="text-[#6E5647]">Progres Stamp</div>
                    <div className="font-mono font-bold text-base text-[#2C1E16] mt-0.5">
                      {cups}/10 cup
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F7F1E5]/70 border border-[#E4D8C5]">
                    <div className="text-[#6E5647]">Total Transaksi</div>
                    <div className="font-mono font-bold text-base text-[#2C1E16] mt-0.5">
                      {metrics.totalTransaksi}x
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F7F1E5]/70 border border-[#E4D8C5]">
                    <div className="text-[#6E5647]">Total Cup Terbeli</div>
                    <div className="font-mono font-bold text-base text-[#2C1E16] mt-0.5">
                      {metrics.totalCupTerbeli} cup
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F7F1E5]/70 border border-[#E4D8C5]">
                    <div className="text-[#6E5647]">Total Belanja</div>
                    <div className="font-mono font-bold text-base text-[#2C1E16] mt-0.5">
                      {formatRupiah(metrics.totalBelanja)}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F7F1E5]/70 border border-[#E4D8C5]">
                    <div className="text-[#6E5647]">Selisih Diskon Member</div>
                    <div className="font-mono font-bold text-base text-[#B07D4F] mt-0.5">
                      {formatRupiah(metrics.totalDiskonMember)}
                    </div>
                  </div>
                  <div className="p-3 rounded-xl bg-[#F7F1E5]/70 border border-[#E4D8C5]">
                    <div className="text-[#6E5647]">Terakhir Beli</div>
                    <div className="font-mono font-bold text-xs text-[#2C1E16] mt-1 flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-[#B07D4F] shrink-0" />
                      <span>{metrics.terakhirBeli || 'Belum ada'}</span>
                    </div>
                  </div>
                </div>

                <div>
                  <h3 className="font-display font-bold text-sm text-[#2C1E16] mb-2 flex items-center gap-1.5">
                    <Receipt className="w-4 h-4 text-[#B07D4F]" />
                    <span>Riwayat Transaksi & Rincian Item ({metrics.memberTxs.length})</span>
                  </h3>

                  {metrics.memberTxs.length === 0 ? (
                    <div className="p-6 rounded-xl border border-[#E4D8C5] bg-[#F7F1E5]/40 text-center text-xs text-[#6E5647]">
                      Belum ada riwayat transaksi tercatat untuk {detailMember.Nama_Guru}.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {metrics.memberTxs.map((tx) => {
                        const parsedItems =
                          tx.itemsSnapshot && tx.itemsSnapshot.length > 0
                            ? tx.itemsSnapshot.map((it) => ({
                                name: it.nama,
                                qty: it.qty,
                                subtotal: it.subtotal,
                                note: it.note,
                                isRewardFree: it.isRewardFree,
                              }))
                            : parseDetailItemsForReport(tx.Detail_Item).map((it) => ({
                                name: it.name,
                                qty: it.qty,
                                subtotal: undefined as number | undefined,
                                note: undefined as string | undefined,
                                isRewardFree: it.name.toUpperCase().startsWith('FREE 1 CUP'),
                              }));
                        return (
                          <div
                            key={tx.No_Invoice}
                            className="p-3.5 rounded-xl border border-[#E4D8C5] bg-white space-y-2 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-[#E4D8C5]">
                              <div>
                                <span className="font-mono font-bold text-[#2C1E16]">
                                  {tx.No_Invoice}
                                </span>
                                <span className="text-[#6E5647] ml-2 font-mono tabular-nums">
                                  {tx.Tanggal} · {tx.Jam}
                                </span>
                              </div>
                              <div className="text-right font-mono tabular-nums">
                                <span className="font-bold text-[#2C1E16]">
                                  {formatRupiah(tx.Total_Akhir)}
                                </span>
                                <span className="text-[#6E5647] ml-1.5">
                                  ({tx.Metode_Bayar})
                                </span>
                              </div>
                            </div>

                            <div className="space-y-1">
                              {parsedItems.length > 0 ? (
                                parsedItems.map((item, idx) => (
                                  <div
                                    key={`${tx.No_Invoice}-${idx}`}
                                    className="flex items-center justify-between gap-2 text-[#2C1E16]"
                                  >
                                    <span className="flex items-center gap-1.5 min-w-0">
                                      <Coffee className="w-3 h-3 text-[#B07D4F] shrink-0" />
                                      <span className="font-mono font-semibold shrink-0">
                                        {item.qty}x
                                      </span>
                                      <span className="truncate">{item.name}</span>
                                      {item.note && (
                                        <span className="text-[#6E5647] text-[11px] truncate">
                                          ({item.note})
                                        </span>
                                      )}
                                    </span>
                                    {item.subtotal !== undefined && (
                                      <span className="font-mono text-[#6E5647] shrink-0 tabular-nums">
                                        {item.isRewardFree ? 'Rp 0' : formatRupiah(item.subtotal)}
                                      </span>
                                    )}
                                  </div>
                                ))
                              ) : (
                                <div className="text-[#2C1E16]">{tx.Detail_Item}</div>
                              )}
                            </div>

                            <div className="pt-1.5 border-t border-dotted border-[#E4D8C5] flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#6E5647] tabular-nums">
                              <span>
                                Cup dibeli: <strong className="text-[#2C1E16]">{tx.Jumlah_Cup_Member || 0} cup</strong>
                                {(tx.Total_Potongan_Member || 0) > 0 && (
                                  <span className="ml-2 text-[#B07D4F] font-semibold">
                                    · Diskon member: {formatRupiah(tx.Total_Potongan_Member || 0)}
                                  </span>
                                )}
                              </span>
                              <span>
                                {tx.Catatan_Reward ? (
                                  <strong className="text-emerald-700">{tx.Catatan_Reward}</strong>
                                ) : (
                                  `Kasir: ${tx.Nama_Kasir}`
                                )}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
