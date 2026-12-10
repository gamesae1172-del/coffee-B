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
  Bluetooth,
  Printer,
  Unplug,
} from 'lucide-react';
import { StoreSettings } from '../types/pos';
import { GAS_CODE_GS } from '../utils/gasScript';
import { useBluetoothPrinter } from '../utils/bluetoothPrinter';
import { BrandLogo } from './BrandLogo';

interface SettingsViewProps {
  gasUrl: string;
  lastSync: string;
  pendingCount: number;
  pendingMasterCount: number;
  settings: StoreSettings;
  isOwnerAccount: boolean;
  onSaveGasUrl: (url: string) => void;
  onTestAndSync: (urlToTest: string) => Promise<{
    syncedPendingCount: number;
    menuCount: number;
    promoCount: number;
    txCount: number;
  }>;
  onForcePullFromSheets: (urlToPull: string) => Promise<{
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
  pendingMasterCount,
  settings,
  isOwnerAccount,
  onSaveGasUrl,
  onTestAndSync,
  onForcePullFromSheets,
  onSaveSettings,
  onLockOwner,
}) => {
  const bt = useBluetoothPrinter();

  const [urlInput, setUrlInput] = useState(gasUrl);
  const [isUrlDirty, setIsUrlDirty] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [isPulling, setIsPulling] = useState(false);
  const [syncMessage, setSyncMessage] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);

  // Full receipt & store settings state
  const [namaTokoInput, setNamaTokoInput] = useState(settings.Nama_Toko || 'COFFEE B');
  const [logoUrlInput, setLogoUrlInput] = useState(settings.Logo_URL);
  const [ownerPinInput, setOwnerPinInput] = useState(settings.Owner_PIN || '1234');
  const [alamatInput, setAlamatInput] = useState(settings.Alamat_Toko);
  const [kontakInput, setKontakInput] = useState(settings.Kontak_Toko || '');
  const [headerStrukInput, setHeaderStrukInput] = useState(settings.Header_Struk || '');
  const [footerInput, setFooterInput] = useState(settings.Footer_Struk);
  const [footer2Input, setFooter2Input] = useState(settings.Footer_Baris_2 || '');
  const [showLogoInput, setShowLogoInput] = useState(settings.Tampilkan_Logo);
  const [showKasirInput, setShowKasirInput] = useState(settings.Tampilkan_Kasir);
  const [showPelangganInput, setShowPelangganInput] = useState(settings.Tampilkan_Pelanggan);
  const [paperWidthInput, setPaperWidthInput] = useState<'58mm' | '80mm'>(
    settings.Lebar_Kertas || '58mm'
  );
  const [autoPrintBtInput, setAutoPrintBtInput] = useState(settings.Auto_Print_Bluetooth);
  const [isStoreDirty, setIsStoreDirty] = useState(false);

  const [isSavingStore, setIsSavingStore] = useState(false);
  const [storeFeedback, setStoreFeedback] = useState<string | null>(null);
  const [btTestMsg, setBtTestMsg] = useState<string | null>(null);

  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedPhoneLink, setCopiedPhoneLink] = useState(false);
  const [showCodePreview, setShowCodePreview] = useState(false);

  useEffect(() => {
    if (!isUrlDirty) {
      setUrlInput(gasUrl);
    }
  }, [gasUrl, isUrlDirty]);

  useEffect(() => {
    if (isStoreDirty) return;
    setNamaTokoInput(settings.Nama_Toko || 'COFFEE B');
    setLogoUrlInput(settings.Logo_URL);
    setOwnerPinInput(settings.Owner_PIN || '1234');
    setAlamatInput(settings.Alamat_Toko);
    setKontakInput(settings.Kontak_Toko || '');
    setHeaderStrukInput(settings.Header_Struk || '');
    setFooterInput(settings.Footer_Struk);
    setFooter2Input(settings.Footer_Baris_2 || '');
    setShowLogoInput(settings.Tampilkan_Logo);
    setShowKasirInput(settings.Tampilkan_Kasir);
    setShowPelangganInput(settings.Tampilkan_Pelanggan);
    setPaperWidthInput(settings.Lebar_Kertas || '58mm');
    setAutoPrintBtInput(settings.Auto_Print_Bluetooth);
  }, [settings, isStoreDirty]);

  const handleTestSync = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = urlInput.trim();
    if (!cleaned) {
      onSaveGasUrl('');
      setIsUrlDirty(false);
      setSyncMessage({
        type: 'err',
        text: 'URL Web App Google Apps Script dikosongkan. Aplikasi berjalan dalam mode server lokal.',
      });
      return;
    }

    setIsTesting(true);
    setSyncMessage(null);
    try {
      const res = await onTestAndSync(cleaned);
      setIsUrlDirty(false);
      setSyncMessage({
        type: 'ok',
        text: `Sinkronisasi berhasil! Data terbaru telah diperbarui & disebarkan ke semua akun: ${res.menuCount} menu, ${res.promoCount} promo, ${res.txCount} transaksi${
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

  const handleForcePull = async () => {
    const cleaned = urlInput.trim();
    if (!cleaned) {
      setSyncMessage({
        type: 'err',
        text: 'Isi URL Web App Google Apps Script terlebih dahulu.',
      });
      return;
    }
    setIsPulling(true);
    setSyncMessage(null);
    try {
      const res = await onForcePullFromSheets(cleaned);
      setIsUrlDirty(false);
      setIsStoreDirty(false);
      setSyncMessage({
        type: 'ok',
        text: `Berhasil menarik data terbaru dari Google Sheets (${res.menuCount} menu, ${res.promoCount} promo, ${res.txCount} transaksi) ke semua akun.`,
      });
    } catch (err) {
      setSyncMessage({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menarik data dari Google Sheets.',
      });
    } finally {
      setIsPulling(false);
    }
  };

  const handleSaveStore = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingStore(true);
    setStoreFeedback(null);
    try {
      const nextPin = ownerPinInput.trim() || '1234';
      const next: StoreSettings = {
        ...settings,
        Nama_Toko: namaTokoInput.trim() || 'COFFEE B',
        Logo_URL: logoUrlInput.trim(),
        Owner_PIN: isOwnerAccount ? nextPin : settings.Owner_PIN,
        Alamat_Toko: alamatInput.trim(),
        Kontak_Toko: kontakInput.trim(),
        Header_Struk: headerStrukInput.trim(),
        Footer_Struk: footerInput.trim(),
        Footer_Baris_2: footer2Input.trim(),
        Tampilkan_Logo: showLogoInput,
        Tampilkan_Kasir: showKasirInput,
        Tampilkan_Pelanggan: showPelangganInput,
        Lebar_Kertas: paperWidthInput,
        Auto_Print_Bluetooth: autoPrintBtInput,
        accounts: isOwnerAccount
          ? {
              ...settings.accounts,
              owner: {
                ...settings.accounts.owner,
                pin: nextPin,
              },
            }
          : settings.accounts,
      };
      const res = await onSaveSettings(next);
      setIsStoreDirty(false);
      setStoreFeedback(
        res.synced
          ? 'Template struk & pengaturan tersimpan ke Google Sheets serta otomatis tersinkron ke semua perangkat.'
          : 'Pengaturan disimpan di server & perangkat. Klik Sinkronisasi jika ingin mengirim ke Google Sheets.'
      );
    } catch (err) {
      setStoreFeedback(
        err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.'
      );
    } finally {
      setIsSavingStore(false);
    }
  };

  const handleSaveBluetoothPrefs = async (
    nextWidth: '58mm' | '80mm',
    nextAutoPrint: boolean
  ) => {
    setPaperWidthInput(nextWidth);
    setAutoPrintBtInput(nextAutoPrint);
    try {
      await onSaveSettings({
        ...settings,
        Lebar_Kertas: nextWidth,
        Auto_Print_Bluetooth: nextAutoPrint,
      });
    } catch {
      // Ignore if offline
    }
  };

  const handleTestBluetoothPrint = async () => {
    setBtTestMsg(null);
    try {
      await bt.printTestPage({
        ...settings,
        Nama_Toko: namaTokoInput.trim() || 'COFFEE B',
        Alamat_Toko: alamatInput.trim() || settings.Alamat_Toko,
        Kontak_Toko: kontakInput.trim(),
        Footer_Struk: footerInput.trim() || settings.Footer_Struk,
        Lebar_Kertas: paperWidthInput,
      });
      setBtTestMsg('Halaman tes berhasil dikirim ke printer Bluetooth!');
    } catch (err) {
      setBtTestMsg(
        err instanceof Error ? err.message : 'Gagal mencetak tes ke printer Bluetooth.'
      );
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

  const activeGasUrl = (urlInput || gasUrl).trim();
  const phoneSyncUrl =
    activeGasUrl && typeof window !== 'undefined'
      ? `${window.location.origin}/?gas=${encodeURIComponent(activeGasUrl)}`
      : '';

  const handleCopyPhoneLink = async () => {
    if (!phoneSyncUrl) return;
    try {
      await navigator.clipboard.writeText(phoneSyncUrl);
      setCopiedPhoneLink(true);
      setTimeout(() => setCopiedPhoneLink(false), 2500);
    } catch {
      // Fallback: focus input or show message
    }
  };

  return (
    <div className="space-y-5 max-w-5xl">
      {/* Header */}
      <div className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#2C1E16]">
            Pengaturan Printer, Struk &amp; Google Sheets
          </h1>
          <p className="text-sm text-[#6E5647] mt-0.5">
            Sambungkan printer thermal Bluetooth, edit template struk pembayaran secara penuh, dan kelola koneksi Google Sheets.
          </p>
        </div>

        <button
          type="button"
          onClick={onLockOwner}
          className="px-3.5 py-2 rounded-xl border border-[#E4D8C5] text-xs font-semibold text-[#6E5647] hover:text-[#2C1E16] hover:bg-[#F7F1E5] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
        >
          <Lock className="w-3.5 h-3.5" />
          <span>Kunci Sesi</span>
        </button>
      </div>

      {/* Bluetooth Printer Settings Card */}
      <div className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#2C1E16] text-[#F7F1E5] flex items-center justify-center shrink-0">
              <Bluetooth className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-bold text-lg text-[#2C1E16]">
                Penyambungan Printer Bluetooth (Thermal ESC/POS)
              </h2>
              <p className="text-xs text-[#6E5647]">
                Sambungkan langsung ke printer thermal 58mm atau 80mm via Bluetooth (Chrome Android / Desktop).
              </p>
            </div>
          </div>

          <span
            className={`px-3 py-1 rounded-lg text-xs font-semibold border ${
              bt.connected
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-[#F7F1E5] border-[#E4D8C5] text-[#6E5647]'
            }`}
          >
            {bt.connected ? `Tersambung: ${bt.deviceName}` : 'Belum Tersambung'}
          </span>
        </div>

        {!bt.supported && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
            Browser ini belum mendukung Web Bluetooth API. Untuk cetak langsung via Bluetooth, buka aplikasi menggunakan <strong>Google Chrome</strong> di Android atau Desktop. Mode cetak browser (58mm/80mm) tetap selalu tersedia.
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
          <div>
            <label className="block text-xs font-semibold text-[#2C1E16] mb-1.5">
              Ukuran Kertas Printer Thermal
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(['58mm', '80mm'] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => handleSaveBluetoothPrefs(w, autoPrintBtInput)}
                  className={`py-2.5 px-3 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                    paperWidthInput === w
                      ? 'bg-[#B07D4F] text-white border-[#B07D4F]'
                      : 'bg-white text-[#2C1E16] border-[#E4D8C5] hover:bg-[#F7F1E5]'
                  }`}
                >
                  Kertas {w}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center justify-between p-3 rounded-xl bg-[#F7F1E5]/70 border border-[#E4D8C5]">
            <div>
              <div className="text-xs font-semibold text-[#2C1E16]">
                Otomatis Cetak Bluetooth Setelah Bayar
              </div>
              <div className="text-[11px] text-[#6E5647]">
                Langsung mencetak jika printer Bluetooth tersambung
              </div>
            </div>
            <input
              type="checkbox"
              checked={autoPrintBtInput}
              onChange={(e) =>
                handleSaveBluetoothPrefs(paperWidthInput, e.target.checked)
              }
              className="w-4 h-4 accent-[#B07D4F] cursor-pointer"
            />
          </div>
        </div>

        {(bt.error || btTestMsg) && (
          <div
            className={`p-3 rounded-xl border text-xs ${
              bt.error
                ? 'bg-red-50 border-red-200 text-red-800'
                : 'bg-emerald-50 border-emerald-200 text-emerald-800'
            }`}
          >
            {bt.error || btTestMsg}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => bt.connect()}
            disabled={bt.connecting || !bt.supported}
            className="px-4 py-2.5 rounded-xl bg-[#B07D4F] hover:bg-[#94653B] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Bluetooth className="w-4 h-4" />
            <span>
              {bt.connecting
                ? 'Mencari Printer...'
                : bt.connected
                ? 'Ganti Printer Bluetooth'
                : 'Hubungkan Printer Bluetooth'}
            </span>
          </button>

          {bt.connected && (
            <>
              <button
                type="button"
                onClick={handleTestBluetoothPrint}
                disabled={bt.printing}
                className="px-4 py-2.5 rounded-xl bg-[#2C1E16] hover:bg-[#3E2B20] text-[#F7F1E5] text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Printer className="w-4 h-4" />
                <span>{bt.printing ? 'Mencetak...' : 'Tes Cetak Struk'}</span>
              </button>

              <button
                type="button"
                onClick={() => bt.disconnect()}
                className="px-3.5 py-2.5 rounded-xl border border-[#E4D8C5] text-xs font-semibold text-red-700 hover:bg-red-50 flex items-center gap-1.5 cursor-pointer"
              >
                <Unplug className="w-4 h-4" />
                <span>Putuskan</span>
              </button>
            </>
          )}
        </div>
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
              onChange={(e) => {
                setUrlInput(e.target.value);
                setIsUrlDirty(true);
              }}
              placeholder="https://script.google.com/macros/s/AKfycb.../exec"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E4D8C5] font-mono text-xs text-[#2C1E16] focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
            />
            <p className="text-[11px] text-[#6E5647] mt-1.5">
              URL tersimpan otomatis untuk seluruh akun (Owner, Kasir 1, Kasir 2) dan disinkronkan real-time ke semua perangkat.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#6E5647] py-2 px-3 rounded-xl bg-[#F7F1E5]/70 border border-[#E4D8C5]">
            <span>
              Pending Transaksi:{' '}
              <strong className="font-mono text-[#2C1E16]">{pendingCount}</strong>
              {pendingMasterCount > 0 && (
                <span className="ml-2 text-amber-800 font-semibold">
                  · {pendingMasterCount} perubahan Owner menunggu sinkron
                </span>
              )}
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

          <div className="space-y-2">
            <button
              type="submit"
              disabled={isTesting || isPulling}
              className="w-full py-3 px-4 rounded-xl bg-[#B07D4F] hover:bg-[#94653B] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${isTesting ? 'animate-spin' : ''}`} />
              <span>
                {isTesting
                  ? 'Menghubungkan & Menyinkronkan...'
                  : 'Tes Koneksi & Sinkronkan ke Semua Akun'}
              </span>
            </button>

            <button
              type="button"
              onClick={handleForcePull}
              disabled={isTesting || isPulling || !urlInput.trim()}
              className="w-full py-2.5 px-4 rounded-xl border border-[#E4D8C5] bg-white hover:bg-[#F7F1E5] text-[#2C1E16] text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isPulling ? 'animate-spin' : ''}`} />
              <span>
                {isPulling
                  ? 'Menarik Data Google Sheets...'
                  : 'Tarik Data Langsung dari Google Sheets (Timpa Data Lokal)'}
              </span>
            </button>
          </div>

          {phoneSyncUrl && (
            <div className="p-3.5 rounded-xl bg-[#F7F1E5] border border-[#E4D8C5] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#2C1E16]">
                  Hubungkan HP / Perangkat Kasir Lain
                </span>
                <button
                  type="button"
                  onClick={handleCopyPhoneLink}
                  className="px-2.5 py-1 rounded-lg bg-[#2C1E16] hover:bg-[#3E2B20] text-[#F7F1E5] text-[11px] font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                >
                  {copiedPhoneLink ? (
                    <>
                      <Check className="w-3 h-3" />
                      <span>Tersalin!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>Salin Link HP</span>
                    </>
                  )}
                </button>
              </div>
              <p className="text-[11px] text-[#6E5647]">
                Buka link ini di HP (atau tempel URL Google Apps Script di layar masuk HP) agar HP langsung memakai database, menu, dan PIN terbaru dari Google Sheets.
              </p>
              <input
                type="text"
                readOnly
                value={phoneSyncUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#E4D8C5] font-mono text-[10px] text-[#6E5647]"
              />
            </div>
          )}
        </form>

        {/* Full Editable Receipt Template & Store Branding */}
        <form
          onSubmit={handleSaveStore}
          className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-5 space-y-4"
        >
          <div>
            <h2 className="font-display font-bold text-lg text-[#2C1E16]">
              Editor Template Struk Pembayaran (Full)
            </h2>
            <p className="text-xs text-[#6E5647]">
              Atur seluruh tampilan header, logo, informasi kasir/pelanggan, dan footer struk.
            </p>
          </div>

          <div className="flex items-center gap-4 p-3 rounded-xl bg-[#F7F1E5]/70 border border-[#E4D8C5]">
            <BrandLogo customLogoUrl={logoUrlInput} variant="header" />
            <div className="text-[11px] text-[#6E5647]">
              <div className="font-semibold text-[#2C1E16]">{namaTokoInput || 'COFFEE B'}</div>
              <div>Pratinjau logo header &amp; struk {paperWidthInput}</div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-[#2C1E16] mb-1">
                Nama Toko (Judul Struk)
              </label>
              <input
                type="text"
                value={namaTokoInput}
                onChange={(e) => {
                  setNamaTokoInput(e.target.value);
                  setIsStoreDirty(true);
                }}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#E4D8C5] text-xs text-[#2C1E16] focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2C1E16] mb-1">
                Kontak / IG / WhatsApp
              </label>
              <input
                type="text"
                value={kontakInput}
                onChange={(e) => {
                  setKontakInput(e.target.value);
                  setIsStoreDirty(true);
                }}
                placeholder="WA: 0812... / IG @coffeeb"
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#E4D8C5] text-xs text-[#2C1E16] focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="custom-logo-url"
              className="block text-xs font-semibold text-[#2C1E16] mb-1"
            >
              URL Logo Kustom (Opsional)
            </label>
            <input
              id="custom-logo-url"
              type="url"
              value={logoUrlInput}
              onChange={(e) => {
                setLogoUrlInput(e.target.value);
                setIsStoreDirty(true);
              }}
              placeholder="Kosongkan untuk pakai logo resmi Coffee B bawaan"
              className="w-full px-3 py-2 rounded-xl bg-white border border-[#E4D8C5] text-xs text-[#2C1E16] focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="store-address"
                className="block text-xs font-semibold text-[#2C1E16] mb-1"
              >
                Alamat / Subjudul Struk
              </label>
              <input
                id="store-address"
                type="text"
                value={alamatInput}
                onChange={(e) => {
                  setAlamatInput(e.target.value);
                  setIsStoreDirty(true);
                }}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#E4D8C5] text-xs text-[#2C1E16] focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
              />
            </div>

            <div>
              <label
                htmlFor="owner-pin-setting"
                className="block text-xs font-semibold text-[#2C1E16] mb-1"
              >
                PIN Owner (Default: 1234)
              </label>
              <input
                id="owner-pin-setting"
                type="text"
                inputMode="numeric"
                disabled={!isOwnerAccount}
                value={ownerPinInput}
                onChange={(e) => {
                  setOwnerPinInput(e.target.value);
                  setIsStoreDirty(true);
                }}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#E4D8C5] font-mono text-xs text-[#2C1E16] focus:outline-none focus:ring-2 focus:ring-[#B07D4F] disabled:opacity-60"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#2C1E16] mb-1">
              Header Tambahan Struk (Opsional)
            </label>
            <input
              type="text"
              value={headerStrukInput}
              onChange={(e) => {
                setHeaderStrukInput(e.target.value);
                setIsStoreDirty(true);
              }}
              placeholder="Contoh: Free WiFi: Coffeeb2026"
              className="w-full px-3 py-2 rounded-xl bg-white border border-[#E4D8C5] text-xs text-[#2C1E16] focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="receipt-footer"
                className="block text-xs font-semibold text-[#2C1E16] mb-1"
              >
                Footer Struk Baris 1
              </label>
              <input
                id="receipt-footer"
                type="text"
                value={footerInput}
                onChange={(e) => {
                  setFooterInput(e.target.value);
                  setIsStoreDirty(true);
                }}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#E4D8C5] text-xs text-[#2C1E16] focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#2C1E16] mb-1">
                Footer Struk Baris 2 (Opsional)
              </label>
              <input
                type="text"
                value={footer2Input}
                onChange={(e) => {
                  setFooter2Input(e.target.value);
                  setIsStoreDirty(true);
                }}
                placeholder="Contoh: Kritik & Saran: @coffeeb"
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#E4D8C5] text-xs text-[#2C1E16] focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-4 p-3 rounded-xl bg-[#F7F1E5]/60 border border-[#E4D8C5] text-xs">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={showLogoInput}
                onChange={(e) => {
                  setShowLogoInput(e.target.checked);
                  setIsStoreDirty(true);
                }}
                className="accent-[#B07D4F]"
              />
              <span>Tampilkan Logo</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={showKasirInput}
                onChange={(e) => {
                  setShowKasirInput(e.target.checked);
                  setIsStoreDirty(true);
                }}
                className="accent-[#B07D4F]"
              />
              <span>Tampilkan Kasir &amp; Shift</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={showPelangganInput}
                onChange={(e) => {
                  setShowPelangganInput(e.target.checked);
                  setIsStoreDirty(true);
                }}
                className="accent-[#B07D4F]"
              />
              <span>Tampilkan Atas Nama</span>
            </label>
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
            <span>
              {isSavingStore ? 'Menyimpan...' : 'Simpan Template Struk & Pengaturan'}
            </span>
          </button>
        </form>
      </div>

      {/* Built-in Setup Guide & Code.gs */}
      <div className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Code2 className="w-5 h-5 text-[#B07D4F]" />
            <div>
              <h2 className="font-display font-bold text-lg text-[#2C1E16]">
                Panduan Setup Google Sheets &amp; Code.gs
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
            Salin <strong>Web App URL</strong> yang dihasilkan (berakhiran <code>/exec</code>), tempel ke kolom Endpoint di atas, lalu klik <strong>Tes Koneksi &amp; Sinkronisasi</strong>.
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
