import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  User,
  Save,
  Lock,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import {
  AccountId,
  AccountsConfig,
  CashierPermissions,
} from '../types/pos';

interface AccessControlViewProps {
  accounts: AccountsConfig;
  onSaveAccounts: (next: AccountsConfig) => Promise<{ synced: boolean }>;
  onLockOwner: () => void;
}

const PERMISSION_LABELS: Array<{
  key: keyof CashierPermissions;
  title: string;
  desc: string;
}> = [
  {
    key: 'kelolaMenuPromo',
    title: 'Kelola Menu & Promo',
    desc: 'Tambah, ubah harga, hapus menu/promo, dan tandai stok habis.',
  },
  {
    key: 'lihatLaporan',
    title: 'Rekap Laporan Penjualan',
    desc: 'Melihat omzet shift, metode bayar, riwayat transaksi, dan export CSV.',
  },
  {
    key: 'aksesPengaturan',
    title: 'Pengaturan Printer, Struk & Sheets',
    desc: 'Mengatur koneksi Bluetooth printer, template struk, dan URL Google Sheets.',
  },
  {
    key: 'diskonManual',
    title: 'Diskon Manual di Kasir',
    desc: 'Mengisi potongan harga manual saat memproses transaksi pelanggan.',
  },
  {
    key: 'editStruk',
    title: 'Edit Isi Struk Full Sebelum Cetak',
    desc: 'Mengubah rincian item, header, atas nama, dan footer pada preview struk.',
  },
];

export const AccessControlView: React.FC<AccessControlViewProps> = ({
  accounts,
  onSaveAccounts,
  onLockOwner,
}) => {
  const [draft, setDraft] = useState<AccountsConfig>(accounts);
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  useEffect(() => {
    if (!isDirty) {
      setDraft(accounts);
    }
  }, [accounts, isDirty]);

  const updateAccount = (
    id: AccountId,
    patch: Partial<AccountsConfig[AccountId]>
  ) => {
    setIsDirty(true);
    setDraft((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        ...patch,
      },
    }));
  };

  const togglePermission = (
    id: 'kasir1' | 'kasir2',
    key: keyof CashierPermissions
  ) => {
    setIsDirty(true);
    setDraft((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        permissions: {
          ...prev[id].permissions,
          [key]: !prev[id].permissions[key],
        },
      },
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    for (const id of ['owner', 'kasir1', 'kasir2'] as const) {
      if (!draft[id].nama.trim()) {
        setFeedback({ type: 'err', text: `Nama ${draft[id].label} tidak boleh kosong.` });
        return;
      }
      if (!draft[id].pin.trim() || draft[id].pin.trim().length < 4) {
        setFeedback({
          type: 'err',
          text: `PIN ${draft[id].label} minimal 4 karakter/angka.`,
        });
        return;
      }
    }

    setIsSaving(true);
    setFeedback(null);
    try {
      const res = await onSaveAccounts(draft);
      setIsDirty(false);
      setFeedback({
        type: 'ok',
        text: res.synced
          ? 'Hak akses & pengaturan 3 akun tersimpan ke Google Sheets serta langsung berlaku real-time di semua perangkat.'
          : 'Hak akses & pengaturan 3 akun tersimpan di server. Klik Sinkronisasi untuk mengirim ke Google Sheets.',
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyimpan hak akses.',
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-5 max-w-5xl">
      {/* Header */}
      <div className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#2C1E16]">
            Hak Akses & Manajemen 3 Akun
          </h1>
          <p className="text-sm text-[#6E5647] mt-0.5">
            Atur PIN, status aktif, dan hak akses untuk Akun Owner, Akun Kasir 1, dan Akun Kasir 2 secara real-time.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onLockOwner}
            className="px-3.5 py-2 rounded-xl border border-[#E4D8C5] text-xs font-semibold text-[#6E5647] hover:text-[#2C1E16] hover:bg-[#F7F1E5] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Kunci Owner</span>
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="px-4 py-2 rounded-xl bg-[#2C1E16] hover:bg-[#3E2B20] text-[#F7F1E5] text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{isSaving ? 'Menyimpan...' : 'Simpan Hak Akses'}</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`p-3.5 rounded-xl border text-xs flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* 1. Akun Owner Card */}
      <div className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E4D8C5]">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#2C1E16] text-[#F7F1E5] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-display font-bold text-lg text-[#2C1E16]">
                1. Akun Owner
              </h2>
              <p className="text-xs text-[#6E5647]">
                Memiliki seluruh hak akses penuh, termasuk mengatur hak akses Akun Kasir 1 &amp; Kasir 2.
              </p>
            </div>
          </div>
          <span className="text-xs font-semibold text-emerald-700">Selalu Aktif · Full Akses</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-[#2C1E16] mb-1.5">
              Nama Tampilan Owner
            </label>
            <input
              type="text"
              value={draft.owner.nama}
              onChange={(e) => updateAccount('owner', { nama: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E4D8C5] text-sm text-[#2C1E16] focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#2C1E16] mb-1.5">
              PIN Login Owner (Default: 1234)
            </label>
            <input
              type="text"
              inputMode="numeric"
              maxLength={12}
              value={draft.owner.pin}
              onChange={(e) => updateAccount('owner', { pin: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E4D8C5] font-mono text-sm text-[#2C1E16] focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
            />
          </div>
        </div>
      </div>

      {/* 2 & 3. Akun Kasir 1 & Akun Kasir 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {(['kasir1', 'kasir2'] as const).map((id, idx) => {
          const acc = draft[id];
          return (
            <div
              key={id}
              className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E4D8C5]">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#EFE7D8] text-[#2C1E16] flex items-center justify-center shrink-0">
                    <User className="w-4 h-4" />
                  </div>
                  <div>
                    <h2 className="font-display font-bold text-lg text-[#2C1E16]">
                      {idx + 2}. {acc.label}
                    </h2>
                    <p className="text-[11px] text-[#6E5647]">
                      Hak akses kasir diatur langsung oleh Owner
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => updateAccount(id, { aktif: !acc.aktif })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold border cursor-pointer transition-colors ${
                    acc.aktif
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100'
                      : 'bg-red-50 border-red-200 text-red-800 hover:bg-red-100'
                  }`}
                >
                  {acc.aktif ? 'Akun Aktif' : 'Nonaktif'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#2C1E16] mb-1">
                    Nama Kasir
                  </label>
                  <input
                    type="text"
                    value={acc.nama}
                    onChange={(e) => updateAccount(id, { nama: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#E4D8C5] text-xs text-[#2C1E16] focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#2C1E16] mb-1">
                    PIN Login
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={12}
                    value={acc.pin}
                    onChange={(e) => updateAccount(id, { pin: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-white border border-[#E4D8C5] font-mono text-xs text-[#2C1E16] focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
                  />
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <div className="text-xs font-semibold text-[#2C1E16]">
                  Izin Fitur ({acc.label})
                </div>
                <div className="divide-y divide-[#E4D8C5] border border-[#E4D8C5] rounded-xl bg-white overflow-hidden">
                  {PERMISSION_LABELS.map(({ key, title, desc }) => {
                    const checked = acc.permissions[key];
                    return (
                      <label
                        key={key}
                        className="p-3 flex items-start justify-between gap-3 cursor-pointer hover:bg-[#F7F1E5]/40"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#2C1E16]">
                            {title}
                          </div>
                          <div className="text-[11px] text-[#6E5647] leading-snug mt-0.5">
                            {desc}
                          </div>
                        </div>
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => togglePermission(id, key)}
                          className="mt-1 w-4 h-4 accent-[#B07D4F] shrink-0 cursor-pointer"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </form>
  );
};
