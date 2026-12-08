import React, { useEffect, useState } from 'react';
import {
  Link2,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Copy,
  Check,
  Save,
  Lock,
  Code2,
  UserPlus,
  Trash2,
  ShieldCheck,
} from 'lucide-react';
import { OwnerEmailEntry, StoreSettings } from '../types/pos';
import { GAS_CODE_GS } from '../utils/gasScript';
import { BrandLogo } from './BrandLogo';

interface SettingsViewProps {
  gasUrl: string;
  lastSync: string;
  pendingCount: number;
  settings: StoreSettings;
  ownerEmails: OwnerEmailEntry[];
  rootOwnerEmail: string;
  onAddOwnerEmail: (email: string) => Promise<void>;
  onRemoveOwnerEmail: (email: string) => Promise<void>;
  onSaveGasUrl: (url: string) => void;
  onTestAndSync: (urlToTest: string) => Promise<{
    syncedPendingCount: number;
    menuCount: number;
    promoCount: number;
    txCount: number;
  }>;
  onSaveSettings: (nextSettings: StoreSettings) => Promise<{ synced: boolean }>;
  onLockOwner: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  gasUrl,
  lastSync,
  pendingCount,
  settings,
  ownerEmails,
  rootOwnerEmail,
  onAddOwnerEmail,
  onRemoveOwnerEmail,
  onSaveGasUrl,
  onTestAndSync,
  onSaveSettings,
  onLockOwner,
}) => {
  const [urlInput, setUrlInput] = useState(gasUrl);
  const [isTesting, setIsTesting] = useState(false);
  const [syncMessage, setSyncMessage] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  const [logoUrlInput, setLogoUrlInput] = useState(settings.Logo_URL);
  const [ownerPinInput, setOwnerPinInput] = useState(settings.Owner_PIN || '1234');
  const [alamatInput, setAlamatInput] = useState(settings.Alamat_Toko);
  const [footerInput, setFooterInput] = useState(settings.Footer_Struk);
  const [isSavingStore, setIsSavingStore] = useState(false);
  const [storeFeedback, setStoreFeedback] = useState<string | null>(null);

  const [newOwnerEmail, setNewOwnerEmail] = useState('');
  const [ownerEmailMsg, setOwnerEmailMsg] = useState<string | null>(null);
  const [isAddingOwner, setIsAddingOwner] = useState(false);

  const [copiedCode, setCopiedCode] = useState(false);
  const [showCodePreview, setShowCodePreview] = useState(false);

  useEffect(() => {
    setUrlInput(gasUrl);
  }, [gasUrl]);

  useEffect(() => {
    setLogoUrlInput(settings.Logo_URL);
    setOwnerPinInput(settings.Owner_PIN || '1234');
    setAlamatInput(settings.Alamat_Toko);
    setFooterInput(settings.Footer_Struk);
  }, [settings]);

  const handleAddOwnerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newOwnerEmail.trim().toLowerCase();
    if (!cleaned || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) {
      setOwnerEmailMsg('Masukkan alamat Gmail yang valid.');
      return;
    }
    setIsAddingOwner(true);
    setOwnerEmailMsg(null);
    try {
      await onAddOwnerEmail(cleaned);
      setNewOwnerEmail('');
      setOwnerEmailMsg(`Akun ${cleaned} sekarang memiliki akses Owner di semua perangkat.`);
    } catch (err) {
      setOwnerEmailMsg(err instanceof Error ? err.message : 'Gagal menambahkan Gmail Owner.');
    } finally {
      setIsAddingOwner(false);
    }
  };

  const handleTestSync = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = urlInput.trim();
    onSaveGasUrl(cleaned);
    if (!cleaned) {
      setSyncMessage({
        type: 'err',
        text: 'URL Web App Google Apps Script kosong. Aplikasi berjalan dalam mode penyimpanan lokal.',
      });
      return;
    }

    setIsTesting(true);
    setSyncMessage(null);
    try {
      const res = await onTestAndSync(cleaned);
      setSyncMessage({
        type: 'ok',
        text: `Koneksi berhasil! Tersinkron: ${res.menuCount} menu, ${res.promoCount} promo, ${res.txCount} transaksi${
          res.syncedPendingCount > 0
            ? ` (+${res.syncedPendingCount} transaksi offline berhasil dikirim)`
            : ''
        }.`,
      });
    } catch (err) {
      setSyncMessage({
        type: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Gagal menghubungi Web App URL. Pastikan deploy Access = Anyone.',
      });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSaveStore = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingStore(true);
    setStoreFeedback(null);
    try {
      const next: StoreSettings = {
        Logo_URL: logoUrlInput.trim(),
        Owner_PIN: ownerPinInput.trim() || '1234',
        Alamat_Toko: alamatInput.trim() || 'Coffee B · Jam Operasional 08.00 - 22.00 WIB',
        Footer_Struk: footerInput.trim() || 'Terima kasih telah berkunjung ke Coffee B!',
      };
      const res = await onSaveSettings(next);
      setStoreFeedback(
        res.synced
          ? 'Pengaturan toko & logo kustom tersimpan dan otomatis tersinkron ke semua perangkat kasir.'
          : 'Pengaturan toko disimpan di browser.'
      );
    } finally {
      setIsSavingStore(false);
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(GAS_CODE_GS);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2500);
    } catch {
      setShowCodePreview(true);
    }
  };

  return (
    <div className="space-y-5 max-w-5xl">
      {/* Header */}
      <div className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#2C1E16]">
            Pengaturan & Koneksi Google Sheets
          </h1>
          <p className="text-sm text-[#6E5647] mt-0.5">
            Hubungkan Google Apps Script Web App URL, atur logo kustom struk, dan kelola PIN Owner.
          </p>
        </div>

        <button
          type="button"
          onClick={onLockOwner}
          className="px-3.5 py-2 rounded-xl border border-[#E4D8C5] text-xs font-semibold text-[#6E5647] hover:text-[#2C1E16] hover:bg-[#F7F1E5] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <Lock className="w-3.5 h-3.5" />
          <span>Kunci Owner</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* GAS URL Connection */}
        <form
          onSubmit={handleTestSync}
          className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center gap-2.5">
            <Link2 className="w-5 h-5 text-[#B07D4F]" />
            <h2 className="font-display font-bold text-lg text-[#2C1E16]">
              Endpoint Google Apps Script
            </h2>
          </div>

          <div>
            <label
              htmlFor="gas-url-input"
              className="block text-xs font-semibold text-[#2C1E16] mb-1.5"
            >
              URL Web App Google Apps Script
            </label>
            <input
              id="gas-url-input"
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://script.google.com/macros/s/AKfycb.../exec"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E4D8C5] font-mono text-xs text-[#2C1E16] focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
            />
            <p className="text-[11px] text-[#6E5647] mt-1.5">
              URL tersimpan otomatis untuk seluruh perangkat Owner & Kasir. Jika kosong atau offline, transaksi tetap tersimpan aman dan dapat disinkronkan kapan saja.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6E5647] py-2 px-3 rounded-xl bg-[#F7F1E5]/70 border border-[#E4D8C5]">
            <span>
              Antrean offline:{' '}
              <strong className="font-mono text-[#2C1E16]">{pendingCount}</strong>
            </span>
            <span className="font-mono text-[11px]">
              {lastSync
                ? `Sync terakhir: ${new Date(lastSync).toLocaleString('id-ID')}`
                : 'Belum pernah sinkronisasi'}
            </span>
          </div>

          {syncMessage && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-start gap-2 ${
                syncMessage.type === 'ok'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              {syncMessage.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{syncMessage.text}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={isTesting}
            className="w-full py-3 px-4 rounded-xl bg-[#B07D4F] hover:bg-[#94653B] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-4 h-4 ${isTesting ? 'animate-spin' : ''}`} />
            <span>
              {isTesting ? 'Menghubungkan...' : 'Tes Koneksi & Sinkronisasi'}
            </span>
          </button>
        </form>

        {/* Store Branding, Custom Logo & PIN */}
        <form
          onSubmit={handleSaveStore}
          className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-lg text-[#2C1E16]">
              Identitas Struk, Logo & PIN Owner
            </h2>
          </div>

          <div className="flex items-center gap-4 p-3 rounded-xl bg-[#F7F1E5]/70 border border-[#E4D8C5]">
            <BrandLogo customLogoUrl={logoUrlInput} variant="header" />
            <span className="text-[11px] text-[#6E5647]">
              Pratinjau logo header & struk 58mm
            </span>
          </div>

          <div>
            <label
              htmlFor="custom-logo-url"
              className="block text-xs font-semibold text-[#2C1E16] mb-1.5"
            >
              URL Logo Kustom (Opsional)
            </label>
            <input
              id="custom-logo-url"
              type="url"
              value={logoUrlInput}
              onChange={(e) => setLogoUrlInput(e.target.value)}
              placeholder="Kosongkan untuk pakai logo resmi Coffee B bawaan"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E4D8C5] text-xs text-[#2C1E16] focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="owner-pin-setting"
                className="block text-xs font-semibold text-[#2C1E16] mb-1.5"
              >
                PIN Owner (Default: 1234)
              </label>
              <input
                id="owner-pin-setting"
                type="text"
                inputMode="numeric"
                value={ownerPinInput}
                onChange={(e) => setOwnerPinInput(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E4D8C5] font-mono text-sm text-[#2C1E16] focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
              />
            </div>

            <div>
              <label
                htmlFor="store-address"
                className="block text-xs font-semibold text-[#2C1E16] mb-1.5"
              >
                Subjudul / Alamat di Struk
              </label>
              <input
                id="store-address"
                type="text"
                value={alamatInput}
                onChange={(e) => setAlamatInput(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E4D8C5] text-xs text-[#2C1E16] focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="receipt-footer"
              className="block text-xs font-semibold text-[#2C1E16] mb-1.5"
            >
              Catatan Footer Struk
            </label>
            <input
              id="receipt-footer"
              type="text"
              value={footerInput}
              onChange={(e) => setFooterInput(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E4D8C5] text-xs text-[#2C1E16] focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
            />
          </div>

          {storeFeedback && (
            <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2.5">
              {storeFeedback}
            </p>
          )}

          <button
            type="submit"
            disabled={isSavingStore}
            className="w-full py-3 px-4 rounded-xl bg-[#2C1E16] hover:bg-[#3E2B20] text-[#F7F1E5] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{isSavingStore ? 'Menyimpan...' : 'Simpan Pengaturan Toko'}</span>
          </button>
        </form>
      </div>

      {/* Multi-Device Owner Gmail Access */}
      <div className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-5 h-5 text-[#B07D4F]" />
          <div>
            <h2 className="font-display font-bold text-lg text-[#2C1E16]">
              Akun Gmail Owner (Multi-Perangkat)
            </h2>
            <p className="text-xs text-[#6E5647]">
              Tambahkan email Gmail lain yang diizinkan mengubah Menu, Promo, dan Pengaturan dari HP mana pun. Perubahan langsung tersinkron real-time ke semua kasir.
            </p>
          </div>
        </div>

        <form onSubmit={handleAddOwnerSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="email"
            value={newOwnerEmail}
            onChange={(e) => setNewOwnerEmail(e.target.value)}
            placeholder="contoh: partner.coffeeb@gmail.com"
            className="flex-1 px-3.5 py-2.5 rounded-xl bg-white border border-[#E4D8C5] text-sm text-[#2C1E16] focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
          />
          <button
            type="submit"
            disabled={isAddingOwner}
            className="px-4 py-2.5 rounded-xl bg-[#2C1E16] hover:bg-[#3E2B20] text-[#F7F1E5] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            <UserPlus className="w-4 h-4" />
            <span>{isAddingOwner ? 'Menambahkan...' : 'Tambah Gmail Owner'}</span>
          </button>
        </form>

        {ownerEmailMsg && (
          <p className="text-xs text-[#2C1E16] bg-[#F7F1E5] border border-[#E4D8C5] rounded-xl px-3 py-2">
            {ownerEmailMsg}
          </p>
        )}

        <div className="divide-y divide-[#E4D8C5] border border-[#E4D8C5] rounded-xl overflow-hidden bg-white">
          <div className="px-3.5 py-2.5 flex items-center justify-between text-xs">
            <span className="font-mono font-semibold text-[#2C1E16]">{rootOwnerEmail}</span>
            <span className="text-[#6E5647]">Owner Utama</span>
          </div>
          {ownerEmails
            .filter((e) => e.email !== rootOwnerEmail)
            .map((entry) => (
              <div
                key={entry.email}
                className="px-3.5 py-2.5 flex items-center justify-between text-xs"
              >
                <span className="font-mono text-[#2C1E16]">{entry.email}</span>
                <button
                  type="button"
                  onClick={() => onRemoveOwnerEmail(entry.email)}
                  className="p-1.5 rounded-lg text-[#6E5647] hover:text-red-700 hover:bg-red-50 cursor-pointer"
                  aria-label={`Hapus akses ${entry.email}`}
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
        </div>
      </div>

      {/* Built-in Setup Guide & Code.gs */}
      <div className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Code2 className="w-5 h-5 text-[#B07D4F]" />
            <div>
              <h2 className="font-display font-bold text-lg text-[#2C1E16]">
                Panduan Setup Google Sheets & Code.gs
              </h2>
              <p className="text-xs text-[#6E5647]">
                Salin kode Google Apps Script di bawah ini untuk membuat API database di Google Sheets Anda.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowCodePreview((v) => !v)}
              className="px-3.5 py-2 rounded-xl border border-[#E4D8C5] text-xs font-semibold text-[#2C1E16] hover:bg-[#F7F1E5] cursor-pointer"
            >
              {showCodePreview ? 'Sembunyikan Kode' : 'Lihat Code.gs'}
            </button>
            <button
              type="button"
              onClick={handleCopyCode}
              className="px-4 py-2 rounded-xl bg-[#2C1E16] hover:bg-[#3E2B20] text-[#F7F1E5] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedCode ? 'Tersalin!' : 'Salin Code.gs'}</span>
            </button>
          </div>
        </div>

        <ol className="list-decimal list-inside text-xs text-[#2C1E16] space-y-1.5 leading-relaxed bg-[#F7F1E5]/60 p-4 rounded-xl border border-[#E4D8C5]">
          <li>
            Buat Google Sheets baru, lalu buka menu <strong>Extensions &gt; Apps Script</strong>.
          </li>
          <li>
            Hapus kode bawaan di editor, tempel kode <strong>Code.gs</strong>, lalu simpan (Ctrl+S).
          </li>
          <li>
            Pilih fungsi <strong>setupSheet</strong> pada toolbar atas lalu klik <strong>Run</strong> (setujui izin akses) untuk membuat 4 tab otomatis (Menu + 8 data awal Coffee B, Promo, Transaksi, Pengaturan).
          </li>
          <li>
            Klik <strong>Deploy &gt; New deployment &gt; Web app</strong>. Pilih <em>Execute as: Me</em> dan <em>Who has access: Anyone</em>.
          </li>
          <li>
            Salin <strong>Web App URL</strong> yang dihasilkan, tempel ke kolom Endpoint di atas, lalu klik <strong>Tes Koneksi &amp; Sinkronisasi</strong>.
          </li>
        </ol>

        {showCodePreview && (
          <pre className="p-4 rounded-xl bg-[#2C1E16] text-[#F7F1E5] font-mono text-[11px] overflow-x-auto max-h-96 leading-relaxed">
            <code>{GAS_CODE_GS}</code>
          </pre>
        )}
      </div>
    </div>
  );
};
