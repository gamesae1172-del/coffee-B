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
} from 'lucide-react';
import { MemberItem, MemberStatus } from '../types/pos';

interface MembersManagerProps {
  members: MemberItem[];
  isSyncing?: boolean;
  pendingMasterCount?: number;
  onSyncAll?: () => Promise<{ synced: boolean }>;
  onSaveMember: (member: MemberItem) => Promise<{ synced: boolean }>;
  onDeleteMember: (id: string) => Promise<{ synced: boolean }>;
  onResetMemberPoints: (
    id: string,
    akumulasiCup: number,
    totalReward?: number
  ) => Promise<{ synced: boolean }>;
  onLockOwner: () => void;
}

export const MembersManager: React.FC<MembersManagerProps> = ({
  members,
  isSyncing = false,
  pendingMasterCount = 0,
  onSyncAll,
  onSaveMember,
  onDeleteMember,
  onResetMemberPoints,
  onLockOwner,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Semua' | MemberStatus>('Semua');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'warn'; text: string } | null>(null);

  // Add/Edit form state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [namaGuru, setNamaGuru] = useState('');
  const [status, setStatus] = useState<MemberStatus>('Aktif');
  const [akumulasiCupInput, setAkumulasiCupInput] = useState('0');
  const [totalRewardInput, setTotalRewardInput] = useState('0');
  const [isSaving, setIsSaving] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const showSyncFeedback = (label: string, synced: boolean) => {
    setFeedback({
      type: synced ? 'ok' : 'warn',
      text: synced
        ? `${label} berhasil disimpan ke Google Sheets & disinkronkan ke semua akun.`
        : `${label} disimpan di server/perangkat. Klik "Sinkronkan" untuk kirim ke Google Sheets.`,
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
    setEditingId(m.ID_Member);
    setNamaGuru(m.Nama_Guru);
    setStatus(m.Status);
    setAkumulasiCupInput(String(Math.max(0, m.Akumulasi_Cup || 0)));
    setTotalRewardInput(String(Math.max(0, m.Total_Reward_Diklaim || 0)));
    setConfirmDeleteId(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = namaGuru.trim();
    if (!cleanedName) {
      setFeedback({ type: 'warn', text: 'Masukkan Nama Guru terlebih dahulu.' });
      return;
    }

    const duplicate = members.find(
      (m) =>
        m.ID_Member !== editingId &&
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
      const existing = editingId ? members.find((m) => m.ID_Member === editingId) : null;
      const payload: MemberItem = {
        ID_Member: editingId || `MBR-${Date.now().toString(36).toUpperCase()}`,
        Nama_Guru: cleanedName,
        Akumulasi_Cup: editingId ? nextCups : existing?.Akumulasi_Cup ?? 0,
        Total_Reward_Diklaim: editingId ? nextRewards : existing?.Total_Reward_Diklaim ?? 0,
        Status: status,
      };
      const res = await onSaveMember(payload);
      showSyncFeedback(editingId ? `Data "${cleanedName}"` : `Member "${cleanedName}"`, res.synced);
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
    try {
      const res = await onResetMemberPoints(m.ID_Member, 0, undefined);
      showSyncFeedback(`Akumulasi cup "${m.Nama_Guru}" direset ke 0`, res.synced);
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

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#2C1E16]">
            Member Khusus Guru & Reward Cup
          </h1>
          <p className="text-sm text-[#6E5647] mt-0.5">
            Kelola daftar Nama Guru, pantau akumulasi pembelian per 10 cup (Free 1 Cup Lecykult / Mango Kult), serta koreksi poin.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onSyncAll && (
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
          <button
            type="button"
            onClick={onLockOwner}
            className="px-3.5 py-2 rounded-xl border border-[#E4D8C5] text-xs font-semibold text-[#6E5647] hover:text-[#2C1E16] hover:bg-[#F7F1E5] flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Kunci Owner</span>
          </button>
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
              Aturan Isolasi Poin Member Guru
            </div>
            Poin cup dihitung ketat per masing-masing Nama Guru secara terpisah (1 cup berbayar = 1 poin, tanpa batas harian). Poin tidak pernah digabung antar member.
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
            {stats.readyRewardCount} guru siap klaim Free Cup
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
        {/* Form Tambah / Edit Member */}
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

        {/* Member List */}
        <div className="lg:col-span-8 bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-[#E4D8C5] flex flex-wrap items-center justify-between gap-3 bg-[#F7F1E5]/50">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-[#6E5647] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama guru..."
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
                Tambahkan Nama Guru pada formulir di sebelah kiri untuk mengaktifkan harga member dan akumulasi cup.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E4D8C5] bg-[#F7F1E5]/70 text-xs font-semibold text-[#6E5647]">
                    <th className="py-3 px-4">Nama Guru</th>
                    <th className="py-3 px-4">Progres Cup (10 Cup = Free)</th>
                    <th className="py-3 px-3 text-center">Reward Diklaim</th>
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
                    return (
                      <tr key={m.ID_Member} className="hover:bg-[#F7F1E5]/35">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[#2C1E16]">{m.Nama_Guru}</div>
                          <div className="text-[11px] font-mono text-[#6E5647]">
                            {m.ID_Member}
                          </div>
                        </td>
                        <td className="py-3 px-4 min-w-[180px]">
                          <div className="flex items-center justify-between text-xs mb-1 tabular-nums">
                            <span className="font-mono font-bold text-[#2C1E16]">
                              {cups}/10 cup
                            </span>
                            {eligible && (
                              <span className="text-[11px] font-semibold text-emerald-700">
                                Siap Klaim Free!
                              </span>
                            )}
                          </div>
                          <div className="h-2 rounded-full bg-[#EFE7D8] overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all ${
                                eligible ? 'bg-emerald-600' : 'bg-[#B07D4F]'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center font-mono font-semibold text-[#2C1E16] tabular-nums">
                          {m.Total_Reward_Diklaim || 0}x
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
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleResetCup(m)}
                              title="Reset akumulasi cup ke 0"
                              className="px-2.5 py-1.5 rounded-lg border border-[#E4D8C5] text-[11px] font-semibold text-[#6E5647] hover:text-[#2C1E16] hover:bg-[#F7F1E5] inline-flex items-center gap-1 cursor-pointer"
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
                                      showSyncFeedback(`Member "${m.Nama_Guru}" dihapus`, res.synced);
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
    </div>
  );
};
