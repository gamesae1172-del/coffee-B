import React, { useState } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  Check,
  X,
  Tag,
  Coffee,
  Lock,
  RefreshCw,
} from 'lucide-react';
import {
  DiscountType,
  MenuCategory,
  MenuItem,
  MenuStatus,
  PromoItem,
  PromoStatus,
} from '../types/pos';
import { formatRupiah } from '../utils/formatters';

interface MenuPromoManagerProps {
  menu: MenuItem[];
  promos: PromoItem[];
  isSyncing?: boolean;
  pendingMasterCount?: number;
  onSyncAll?: () => Promise<{ synced: boolean }>;
  onSaveMenu: (item: MenuItem) => Promise<{ synced: boolean; syncError?: string }>;
  onToggleMenuStatus: (id: string, nextStatus: MenuStatus) => Promise<{ synced: boolean; syncError?: string }>;
  onDeleteMenu: (id: string) => Promise<{ synced: boolean; syncError?: string }>;
  onSavePromo: (item: PromoItem) => Promise<{ synced: boolean; syncError?: string }>;
  onTogglePromoStatus: (id: string, nextStatus: PromoStatus) => Promise<{ synced: boolean; syncError?: string }>;
  onDeletePromo: (id: string) => Promise<{ synced: boolean; syncError?: string }>;
  onLockOwner: () => void;
}

export const MenuPromoManager: React.FC<MenuPromoManagerProps> = ({
  menu,
  promos,
  isSyncing = false,
  pendingMasterCount = 0,
  onSyncAll,
  onSaveMenu,
  onToggleMenuStatus,
  onDeleteMenu,
  onSavePromo,
  onTogglePromoStatus,
  onDeletePromo,
  onLockOwner,
}) => {
  const [activeSubTab, setActiveSubTab] = useState<'menu' | 'promo'>('menu');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'warn'; text: string } | null>(null);

  // Menu form state
  const [editingMenuId, setEditingMenuId] = useState<string | null>(null);
  const [menuName, setMenuName] = useState('');
  const [menuCategory, setMenuCategory] = useState<MenuCategory>('Coffee');
  const [menuPrice, setMenuPrice] = useState('');
  const [menuHpp, setMenuHpp] = useState('');
  const [menuMemberPrice, setMenuMemberPrice] = useState('');
  const [menuStatus, setMenuStatus] = useState<MenuStatus>('Aktif');
  const [isSavingMenu, setIsSavingMenu] = useState(false);
  const [confirmDeleteMenuId, setConfirmDeleteMenuId] = useState<string | null>(null);

  // Promo form state
  const [editingPromoId, setEditingPromoId] = useState<string | null>(null);
  const [promoCode, setPromoCode] = useState('');
  const [promoName, setPromoName] = useState('');
  const [promoType, setPromoType] = useState<DiscountType>('Nominal');
  const [promoValue, setPromoValue] = useState('');
  const [promoMinSpend, setPromoMinSpend] = useState('');
  const [promoStatus, setPromoStatus] = useState<PromoStatus>('Aktif');
  const [isSavingPromo, setIsSavingPromo] = useState(false);
  const [confirmDeletePromoId, setConfirmDeletePromoId] = useState<string | null>(null);

  const showSyncFeedback = (label: string, synced: boolean, syncError?: string) => {
    setFeedback({
      type: synced ? 'ok' : 'warn',
      text: synced
        ? `${label} berhasil disimpan ke Google Sheets & terupdate ke semua akun.`
        : syncError
        ? `${label} disimpan di server & perangkat, tetapi Google Sheets gagal update: ${syncError}`
        : `${label} disimpan di server & perangkat. Klik "Sinkronkan Semua Akun" untuk update ke Google Sheets.`,
    });
  };

  const handleManualSyncAll = async () => {
    if (!onSyncAll) return;
    try {
      const res = await onSyncAll();
      setFeedback({
        type: 'ok',
        text: res.synced
          ? 'Semua data terbaru berhasil disinkronkan ke Google Sheets dan disebarkan ke seluruh akun.'
          : 'Data terbaru berhasil disebarkan ke seluruh akun di server lokal.',
      });
    } catch (err) {
      setFeedback({
        type: 'warn',
        text: err instanceof Error ? err.message : 'Gagal menyinkronkan data ke Google Sheets.',
      });
    }
  };

  const resetMenuForm = () => {
    setEditingMenuId(null);
    setMenuName('');
    setMenuCategory('Coffee');
    setMenuPrice('');
    setMenuHpp('');
    setMenuMemberPrice('');
    setMenuStatus('Aktif');
  };

  const handleEditMenu = (item: MenuItem) => {
    const effectivePrice =
      item.Harga_Jual && item.Harga_Jual > 0 ? item.Harga_Jual : item.Harga || 0;
    setEditingMenuId(item.ID_Menu.trim() || null);
    setMenuName(item.Nama_Menu);
    setMenuCategory(item.Kategori);
    setMenuPrice(effectivePrice > 0 ? String(effectivePrice) : '');
    setMenuHpp(item.HPP ? String(item.HPP) : '');
    setMenuMemberPrice(item.Harga_Member ? String(item.Harga_Member) : '');
    setMenuStatus(item.Status_Aktif);
    setActiveSubTab('menu');
  };

  const handleSubmitMenu = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = menuName.trim();
    const numericPrice = Number(menuPrice.replace(/\D/g, '')) || 0;
    const numericHpp = Number(menuHpp.replace(/\D/g, '')) || 0;
    const numericMemberPrice = Number(menuMemberPrice.replace(/\D/g, '')) || 0;
    if (!trimmedName || numericPrice <= 0) {
      setFeedback({ type: 'warn', text: 'Isi Nama Menu dan Harga Jual yang valid (> 0).' });
      return;
    }

    setIsSavingMenu(true);
    try {
      const payload: MenuItem = {
        ID_Menu: editingMenuId || `MNU-${Date.now().toString(36).toUpperCase()}`,
        Nama_Menu: trimmedName,
        Kategori: menuCategory,
        Harga: numericPrice,
        Harga_Jual: numericPrice,
        HPP: numericHpp,
        Harga_Member: numericMemberPrice,
        Status_Aktif: menuStatus,
      };
      const res = await onSaveMenu(payload);
      showSyncFeedback(editingMenuId ? 'Perubahan menu' : 'Menu baru', res.synced, res.syncError);
      resetMenuForm();
    } catch (err) {
      setFeedback({
        type: 'warn',
        text: err instanceof Error ? err.message : 'Gagal menyimpan menu.',
      });
    } finally {
      setIsSavingMenu(false);
    }
  };

  const handleQuickToggleMenu = async (item: MenuItem) => {
    const nextStatus: MenuStatus = item.Status_Aktif === 'Aktif' ? 'Habis' : 'Aktif';
    try {
      const res = await onToggleMenuStatus(item.ID_Menu, nextStatus);
      showSyncFeedback(`Status "${item.Nama_Menu}" (${nextStatus})`, res.synced, res.syncError);
    } catch (err) {
      setFeedback({
        type: 'warn',
        text: err instanceof Error ? err.message : 'Gagal mengubah status menu.',
      });
    }
  };

  const resetPromoForm = () => {
    setEditingPromoId(null);
    setPromoCode('');
    setPromoName('');
    setPromoType('Nominal');
    setPromoValue('');
    setPromoMinSpend('');
    setPromoStatus('Aktif');
  };

  const handleEditPromo = (item: PromoItem) => {
    setEditingPromoId(item.ID_Promo);
    setPromoCode(item.Kode_Promo);
    setPromoName(item.Nama_Promo);
    setPromoType(item.Tipe_Diskon);
    setPromoValue(String(item.Nilai_Diskon));
    setPromoMinSpend(item.Min_Belanja ? String(item.Min_Belanja) : '');
    setPromoStatus(item.Status_Aktif);
    setActiveSubTab('promo');
  };

  const handleSubmitPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = promoCode.trim().toUpperCase();
    const name = promoName.trim();
    const val = Number(promoValue.replace(/\D/g, '')) || 0;
    const minSpend = Number(promoMinSpend.replace(/\D/g, '')) || 0;

    if (!code || !name || val <= 0) {
      setFeedback({
        type: 'warn',
        text: 'Isi Kode Promo, Nama Promo, dan Nilai Diskon yang valid.',
      });
      return;
    }
    if (promoType === 'Persentase' && val > 100) {
      setFeedback({ type: 'warn', text: 'Diskon persentase maksimal 100%.' });
      return;
    }

    setIsSavingPromo(true);
    try {
      const payload: PromoItem = {
        ID_Promo: editingPromoId || `PRM-${Date.now().toString(36).toUpperCase()}`,
        Kode_Promo: code,
        Nama_Promo: name,
        Tipe_Diskon: promoType,
        Nilai_Diskon: val,
        Min_Belanja: minSpend,
        Status_Aktif: promoStatus,
      };
      const res = await onSavePromo(payload);
      showSyncFeedback(editingPromoId ? 'Perubahan promo' : 'Promo baru', res.synced, res.syncError);
      resetPromoForm();
    } catch (err) {
      setFeedback({
        type: 'warn',
        text: err instanceof Error ? err.message : 'Gagal menyimpan promo.',
      });
    } finally {
      setIsSavingPromo(false);
    }
  };

  const handleQuickTogglePromo = async (item: PromoItem) => {
    const nextStatus: PromoStatus = item.Status_Aktif === 'Aktif' ? 'Nonaktif' : 'Aktif';
    try {
      const res = await onTogglePromoStatus(item.ID_Promo, nextStatus);
      showSyncFeedback(`Promo "${item.Kode_Promo}" (${nextStatus})`, res.synced, res.syncError);
    } catch (err) {
      setFeedback({
        type: 'warn',
        text: err instanceof Error ? err.message : 'Gagal mengubah status promo.',
      });
    }
  };

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#2C1E16]">
            Kelola Menu & Promo
          </h1>
          <p className="text-sm text-[#6E5647] mt-0.5">
            Tambah menu, ubah harga, tandai stok habis, atau atur promo diskon—otomatis tersinkron ke Google Sheets & semua perangkat kasir.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#F7F1E5] border border-[#E4D8C5] rounded-xl">
            <button
              type="button"
              onClick={() => setActiveSubTab('menu')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                activeSubTab === 'menu'
                  ? 'bg-[#B07D4F] text-white'
                  : 'text-[#6E5647] hover:text-[#2C1E16]'
              }`}
            >
              <Coffee className="w-3.5 h-3.5" />
              <span>Daftar Menu ({menu.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('promo')}
              className={`px-4 py-2 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                activeSubTab === 'promo'
                  ? 'bg-[#B07D4F] text-white'
                  : 'text-[#6E5647] hover:text-[#2C1E16]'
              }`}
            >
              <Tag className="w-3.5 h-3.5" />
              <span>Daftar Promo ({promos.length})</span>
            </button>
          </div>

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
              <span>
                {isSyncing
                  ? 'Menyinkronkan...'
                  : pendingMasterCount > 0
                  ? `Sinkronkan (${pendingMasterCount})`
                  : 'Sinkronkan Semua Akun'}
              </span>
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

      {activeSubTab === 'menu' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Menu Form */}
          <form
            onSubmit={handleSubmitMenu}
            className="lg:col-span-4 bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-lg text-[#2C1E16]">
                {editingMenuId ? 'Edit Menu' : 'Tambah Menu Baru'}
              </h2>
              {editingMenuId && (
                <button
                  type="button"
                  onClick={resetMenuForm}
                  className="text-xs text-[#6E5647] hover:text-[#2C1E16] underline cursor-pointer"
                >
                  Batal Edit
                </button>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2C1E16] mb-1.5">
                Nama Menu
              </label>
              <input
                type="text"
                value={menuName}
                onChange={(e) => setMenuName(e.target.value)}
                placeholder="Contoh: Caramel Macchiato"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E4D8C5] text-sm text-[#2C1E16] focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#2C1E16] mb-1.5">
                  Kategori
                </label>
                <select
                  value={menuCategory}
                  onChange={(e) => setMenuCategory(e.target.value as MenuCategory)}
                  className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#E4D8C5] text-sm text-[#2C1E16] focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
                >
                  <option value="Coffee">Coffee</option>
                  <option value="Non-Coffee">Non-Coffee</option>
                  <option value="Snack">Snack</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#2C1E16] mb-1.5">
                  Status Awal
                </label>
                <select
                  value={menuStatus}
                  onChange={(e) => setMenuStatus(e.target.value as MenuStatus)}
                  className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#E4D8C5] text-sm text-[#2C1E16] focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
                >
                  <option value="Aktif">Tersedia (Aktif)</option>
                  <option value="Habis">Habis</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#2C1E16] mb-1.5">
                  Harga Jual Normal (Rp)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={menuPrice}
                  onChange={(e) => setMenuPrice(e.target.value.replace(/\D/g, ''))}
                  placeholder="Contoh: 18000"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E4D8C5] font-mono text-sm text-[#2C1E16] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#2C1E16] mb-1.5">
                  HPP / Modal per Cup (Rp)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={menuHpp}
                  onChange={(e) => setMenuHpp(e.target.value.replace(/\D/g, ''))}
                  placeholder="Contoh: 6500"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E4D8C5] font-mono text-sm text-[#2C1E16] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#2C1E16] mb-1.5">
                  Harga Member Guru (Rp)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={menuMemberPrice}
                  onChange={(e) => setMenuMemberPrice(e.target.value.replace(/\D/g, ''))}
                  placeholder="0 = pakai Harga Normal"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E4D8C5] font-mono text-sm text-[#2C1E16] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
                />
                <p className="text-[11px] text-[#6E5647] mt-1">
                  Jika kosong / 0, member otomatis memakai Harga Jual Normal.
                </p>
              </div>
            </div>

            {(() => {
              const pNormal = Number(menuPrice.replace(/\D/g, '')) || 0;
              const pHpp = Number(menuHpp.replace(/\D/g, '')) || 0;
              const pMemberRaw = Number(menuMemberPrice.replace(/\D/g, '')) || 0;
              const pMemberEff = pMemberRaw > 0 ? pMemberRaw : pNormal;
              const mNormal = pNormal - pHpp;
              const mNormalPct = pNormal > 0 ? Math.round((mNormal / pNormal) * 100) : 0;
              const mMember = pMemberEff - pHpp;
              const mMemberPct = pMemberEff > 0 ? Math.round((mMember / pMemberEff) * 100) : 0;
              if (pNormal <= 0) return null;
              return (
                <div className="p-3 rounded-xl bg-[#F7F1E5]/75 border border-[#E4D8C5] space-y-1.5 text-xs tabular-nums">
                  <div className="font-semibold text-[#2C1E16]">Simulasi Margin per Cup</div>
                  <div className="flex justify-between">
                    <span className="text-[#6E5647]">Margin Normal</span>
                    <span className={`font-mono font-bold ${mNormal <= 0 ? 'text-red-700' : 'text-emerald-700'}`}>
                      {formatRupiah(mNormal)} ({mNormalPct}%)
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[#6E5647]">
                      Margin Member {pMemberRaw <= 0 ? '(Harga Normal)' : ''}
                    </span>
                    <span
                      className={`font-mono font-bold ${
                        mMember <= 0
                          ? 'text-red-700'
                          : mMemberPct < 15
                          ? 'text-amber-700'
                          : 'text-emerald-700'
                      }`}
                    >
                      {formatRupiah(mMember)} ({mMemberPct}%)
                    </span>
                  </div>
                </div>
              );
            })()}

            <button
              type="submit"
              disabled={isSavingMenu}
              className="w-full py-3 px-4 rounded-xl bg-[#2C1E16] hover:bg-[#3E2B20] text-[#F7F1E5] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
            >
              {editingMenuId ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              <span>
                {isSavingMenu
                  ? 'Menyimpan...'
                  : editingMenuId
                  ? 'Simpan Perubahan Menu'
                  : 'Tambahkan Menu'}
              </span>
            </button>
          </form>

          {/* Menu Table */}
          <div className="lg:col-span-8 bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E4D8C5] bg-[#F7F1E5]/70 text-xs font-semibold text-[#6E5647]">
                    <th className="py-3 px-4">Menu</th>
                    <th className="py-3 px-3 text-right">HPP</th>
                    <th className="py-3 px-3 text-right">Harga Jual</th>
                    <th className="py-3 px-3 text-right">Harga Member</th>
                    <th className="py-3 px-3 text-right">Analisis Margin</th>
                    <th className="py-3 px-3">Status</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E4D8C5] text-sm">
                  {menu.map((item) => {
                    const isAvailable = item.Status_Aktif === 'Aktif';
                    const hargaJual = item.Harga_Jual ?? item.Harga;
                    const hpp = item.HPP || 0;
                    const hargaMemberRaw = item.Harga_Member || 0;
                    const hargaMemberEff = hargaMemberRaw > 0 ? hargaMemberRaw : hargaJual;
                    const marginNormal = hargaJual - hpp;
                    const marginNormalPct = hargaJual > 0 ? Math.round((marginNormal / hargaJual) * 100) : 0;
                    const marginMember = hargaMemberEff - hpp;
                    const marginMemberPct =
                      hargaMemberEff > 0 ? Math.round((marginMember / hargaMemberEff) * 100) : 0;
                    return (
                      <tr key={item.ID_Menu} className="hover:bg-[#F7F1E5]/35">
                        <td className="py-3 px-4">
                          <div className="font-semibold text-[#2C1E16]">
                            {item.Nama_Menu}
                          </div>
                          <div className="text-[11px] font-mono text-[#6E5647]">
                            {item.Kategori} · {item.ID_Menu}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-mono text-xs text-[#6E5647] tabular-nums whitespace-nowrap">
                          {hpp > 0 ? formatRupiah(hpp) : '—'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono font-semibold text-[#2C1E16] tabular-nums whitespace-nowrap">
                          {formatRupiah(hargaJual)}
                        </td>
                        <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                          {hargaMemberRaw > 0 ? (
                            <span className="font-semibold text-[#B07D4F]">
                              {formatRupiah(hargaMemberRaw)}
                            </span>
                          ) : (
                            <span className="text-xs text-[#6E5647]">= Normal</span>
                          )}
                        </td>
                        <td className="py-3 px-3 text-right text-[11px] font-mono tabular-nums whitespace-nowrap">
                          <div className={marginNormal <= 0 ? 'text-red-700 font-semibold' : 'text-emerald-700 font-semibold'}>
                            N: {formatRupiah(marginNormal)} ({marginNormalPct}%)
                          </div>
                          <div
                            className={
                              marginMember <= 0
                                ? 'text-red-700 font-semibold'
                                : marginMemberPct < 15
                                ? 'text-amber-700 font-semibold'
                                : 'text-[#6E5647]'
                            }
                          >
                            M: {formatRupiah(marginMember)} ({marginMemberPct}%)
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <button
                            type="button"
                            onClick={() => handleQuickToggleMenu(item)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                              isAvailable
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                                : 'bg-red-50 text-red-800 border-red-200 hover:bg-red-100'
                            }`}
                          >
                            {isAvailable ? 'Tersedia' : 'Habis'}
                          </button>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleEditMenu(item)}
                              className="p-2 rounded-lg text-[#6E5647] hover:text-[#2C1E16] hover:bg-[#F7F1E5] cursor-pointer"
                              aria-label={`Edit ${item.Nama_Menu}`}
                            >
                              <Pencil className="w-4 h-4" />
                            </button>

                            {confirmDeleteMenuId === item.ID_Menu ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    try {
                                      const res = await onDeleteMenu(item.ID_Menu);
                                      setConfirmDeleteMenuId(null);
                                      showSyncFeedback(`Menu "${item.Nama_Menu}" dihapus`, res.synced, res.syncError);
                                    } catch (err) {
                                      setConfirmDeleteMenuId(null);
                                      setFeedback({
                                        type: 'warn',
                                        text: err instanceof Error ? err.message : 'Gagal menghapus menu.',
                                      });
                                    }
                                  }}
                                  className="px-2 py-1 rounded-md bg-red-600 text-white text-[11px] font-semibold cursor-pointer"
                                >
                                  Hapus
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteMenuId(null)}
                                  className="px-2 py-1 rounded-md border border-[#E4D8C5] text-[11px] text-[#6E5647] cursor-pointer"
                                >
                                  Batal
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteMenuId(item.ID_Menu)}
                                className="p-2 rounded-lg text-[#6E5647] hover:text-red-700 hover:bg-red-50 cursor-pointer"
                                aria-label={`Hapus ${item.Nama_Menu}`}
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
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Promo Form */}
          <form
            onSubmit={handleSubmitPromo}
            className="lg:col-span-4 bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-lg text-[#2C1E16]">
                {editingPromoId ? 'Edit Promo' : 'Tambah Promo Baru'}
              </h2>
              {editingPromoId && (
                <button
                  type="button"
                  onClick={resetPromoForm}
                  className="text-xs text-[#6E5647] hover:text-[#2C1E16] underline cursor-pointer"
                >
                  Batal Edit
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#2C1E16] mb-1.5">
                  Kode Promo
                </label>
                <input
                  type="text"
                  value={promoCode}
                  onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
                  placeholder="NGOPI10"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E4D8C5] font-mono text-sm uppercase text-[#2C1E16] focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#2C1E16] mb-1.5">
                  Status
                </label>
                <select
                  value={promoStatus}
                  onChange={(e) => setPromoStatus(e.target.value as PromoStatus)}
                  className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#E4D8C5] text-sm text-[#2C1E16] focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
                >
                  <option value="Aktif">Aktif</option>
                  <option value="Nonaktif">Nonaktif</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2C1E16] mb-1.5">
                Nama Promo
              </label>
              <input
                type="text"
                value={promoName}
                onChange={(e) => setPromoName(e.target.value)}
                placeholder="Contoh: Promo Ngopi Sore"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E4D8C5] text-sm text-[#2C1E16] focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-[#2C1E16] mb-1.5">
                  Tipe Diskon
                </label>
                <select
                  value={promoType}
                  onChange={(e) => setPromoType(e.target.value as DiscountType)}
                  className="w-full px-3 py-2.5 rounded-xl bg-white border border-[#E4D8C5] text-sm text-[#2C1E16] focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
                >
                  <option value="Nominal">Nominal (Rp)</option>
                  <option value="Persentase">Persentase (%)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#2C1E16] mb-1.5">
                  {promoType === 'Persentase' ? 'Nilai (%)' : 'Nilai (Rp)'}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={promoValue}
                  onChange={(e) => setPromoValue(e.target.value.replace(/\D/g, ''))}
                  placeholder={promoType === 'Persentase' ? '15' : '5000'}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E4D8C5] font-mono text-sm text-[#2C1E16] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2C1E16] mb-1.5">
                Minimal Belanja (Opsional, Rp)
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={promoMinSpend}
                onChange={(e) => setPromoMinSpend(e.target.value.replace(/\D/g, ''))}
                placeholder="0 (tanpa minimal belanja)"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E4D8C5] font-mono text-sm text-[#2C1E16] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
              />
            </div>

            <button
              type="submit"
              disabled={isSavingPromo}
              className="w-full py-3 px-4 rounded-xl bg-[#2C1E16] hover:bg-[#3E2B20] text-[#F7F1E5] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
            >
              {editingPromoId ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              <span>
                {isSavingPromo
                  ? 'Menyimpan...'
                  : editingPromoId
                  ? 'Simpan Perubahan Promo'
                  : 'Tambahkan Promo'}
              </span>
            </button>
          </form>

          {/* Promo Table */}
          <div className="lg:col-span-8 bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl overflow-hidden">
            {promos.length === 0 ? (
              <div className="p-10 text-center">
                <Tag className="w-8 h-8 text-[#B07D4F] mx-auto mb-2" />
                <p className="font-display font-semibold text-[#2C1E16]">
                  Belum ada promo terdaftar
                </p>
                <p className="text-sm text-[#6E5647] mt-1">
                  Tambahkan promo potongan nominal atau persentase di formulir sebelah kiri.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E4D8C5] bg-[#F7F1E5]/70 text-xs font-semibold text-[#6E5647]">
                      <th className="py-3 px-4">Promo</th>
                      <th className="py-3 px-4">Diskon</th>
                      <th className="py-3 px-4 text-right">Min. Belanja</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E4D8C5] text-sm">
                    {promos.map((promo) => {
                      const isActive = promo.Status_Aktif === 'Aktif';
                      return (
                        <tr key={promo.ID_Promo} className="hover:bg-[#F7F1E5]/35">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-[#2C1E16]">
                              {promo.Nama_Promo}
                            </div>
                            <div className="text-[11px] font-mono text-[#6E5647]">
                              {promo.Kode_Promo} · {promo.ID_Promo}
                            </div>
                          </td>
                          <td className="py-3 px-4 font-mono font-semibold text-[#2C1E16] tabular-nums">
                            {promo.Tipe_Diskon === 'Persentase'
                              ? `${promo.Nilai_Diskon}%`
                              : formatRupiah(promo.Nilai_Diskon)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-xs text-[#6E5647] tabular-nums">
                            {promo.Min_Belanja > 0
                              ? formatRupiah(promo.Min_Belanja)
                              : 'Tanpa Min.'}
                          </td>
                          <td className="py-3 px-4">
                            <button
                              type="button"
                              onClick={() => handleQuickTogglePromo(promo)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                                isActive
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                                  : 'bg-neutral-100 text-neutral-700 border-neutral-300 hover:bg-neutral-200'
                              }`}
                            >
                              {isActive ? 'Aktif' : 'Nonaktif'}
                            </button>
                          </td>
                          <td className="py-3 px-4 text-right">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleEditPromo(promo)}
                                className="p-2 rounded-lg text-[#6E5647] hover:text-[#2C1E16] hover:bg-[#F7F1E5] cursor-pointer"
                                aria-label={`Edit ${promo.Nama_Promo}`}
                              >
                                <Pencil className="w-4 h-4" />
                              </button>

                              {confirmDeletePromoId === promo.ID_Promo ? (
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      try {
                                        const res = await onDeletePromo(promo.ID_Promo);
                                        setConfirmDeletePromoId(null);
                                        showSyncFeedback(
                                          `Promo "${promo.Kode_Promo}" dihapus`,
                                          res.synced,
                                          res.syncError
                                        );
                                      } catch (err) {
                                        setConfirmDeletePromoId(null);
                                        setFeedback({
                                          type: 'warn',
                                          text: err instanceof Error ? err.message : 'Gagal menghapus promo.',
                                        });
                                      }
                                    }}
                                    className="px-2 py-1 rounded-md bg-red-600 text-white text-[11px] font-semibold cursor-pointer"
                                  >
                                    Hapus
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeletePromoId(null)}
                                    className="px-2 py-1 rounded-md border border-[#E4D8C5] text-[11px] text-[#6E5647] cursor-pointer"
                                  >
                                    Batal
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeletePromoId(promo.ID_Promo)}
                                  className="p-2 rounded-lg text-[#6E5647] hover:text-red-700 hover:bg-red-50 cursor-pointer"
                                  aria-label={`Hapus ${promo.Nama_Promo}`}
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
      )}
    </div>
  );
};
