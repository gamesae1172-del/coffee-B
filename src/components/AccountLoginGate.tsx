import React, { useEffect, useState } from 'react';
import {
  KeyRound,
  ShieldCheck,
  User,
  ArrowRight,
  Ban,
  RefreshCw,
  Link2,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { AccountId, AccountProfile, AuthAccountSession, StoreSettings } from '../types/pos';
import { serverLoginAccount, ServerSnapshot } from '../services/sheetsApi';
import { BrandLogo } from './BrandLogo';

interface AccountLoginGateProps {
  settings: StoreSettings;
  gasUrl: string;
  lastSync: string;
  isSyncing: boolean;
  onRefreshState: () => Promise<void>;
  onConnectSheets: (gasUrl: string) => Promise<void>;
  onLoginSuccess: (session: AuthAccountSession, snapshot?: ServerSnapshot) => void;
}

const ACCOUNT_ORDER: AccountId[] = ['owner', 'kasir1', 'kasir2'];

export const AccountLoginGate: React.FC<AccountLoginGateProps> = ({
  settings,
  gasUrl,
  lastSync,
  isSyncing,
  onRefreshState,
  onConnectSheets,
  onLoginSuccess,
}) => {
  const [selectedId, setSelectedId] = useState<AccountId>('owner');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [showSheetsConnect, setShowSheetsConnect] = useState(false);
  const [sheetsUrlInput, setSheetsUrlInput] = useState(gasUrl);
  const [sheetsStatus, setSheetsStatus] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const [isConnectingSheets, setIsConnectingSheets] = useState(false);

  useEffect(() => {
    if (gasUrl && !sheetsUrlInput) {
      setSheetsUrlInput(gasUrl);
    }
  }, [gasUrl, sheetsUrlInput]);

  const selectedAccount: AccountProfile = settings.accounts[selectedId];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedAccount.aktif) {
      setError(`${selectedAccount.label} sedang dinonaktifkan oleh Owner.`);
      return;
    }
    const cleanPin = pin.trim();
    if (!cleanPin) {
      setError('Masukkan PIN akun terlebih dahulu.');
      return;
    }

    setIsSubmitting(true);
    setError('');
    try {
      const res = await serverLoginAccount(selectedId, cleanPin, settings);
      if (res.ok) {
        onLoginSuccess(
          {
            accountId: selectedId,
            pin: cleanPin,
            loggedInAt: new Date().toISOString(),
          },
          res.snapshot
        );
      } else {
        setError(res.message || 'PIN salah.');
        setPin('');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRefreshClick = async () => {
    setSheetsStatus(null);
    try {
      await onRefreshState();
      setSheetsStatus({
        type: 'ok',
        text: 'Data & PIN terbaru berhasil diperbarui.',
      });
    } catch (err) {
      setSheetsStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menyegarkan data.',
      });
    }
  };

  const handleConnectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = sheetsUrlInput.trim();
    if (!cleaned) {
      setSheetsStatus({
        type: 'err',
        text: 'Tempel URL Web App Google Apps Script dari Laptop Owner terlebih dahulu.',
      });
      return;
    }
    setIsConnectingSheets(true);
    setSheetsStatus(null);
    setError('');
    try {
      await onConnectSheets(cleaned);
      setSheetsStatus({
        type: 'ok',
        text: 'Berhasil! Data & PIN terbaru dari Google Sheets sudah aktif di perangkat ini.',
      });
      setShowSheetsConnect(false);
    } catch (err) {
      setSheetsStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal menghubungkan ke Google Sheets.',
      });
    } finally {
      setIsConnectingSheets(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F1E5] text-[#2C1E16] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-6 sm:p-8 shadow-sm space-y-5">
        <div className="flex flex-col items-center text-center">
          <BrandLogo customLogoUrl={settings.Logo_URL} variant="header" />
          <h1 className="font-display text-2xl font-bold text-[#2C1E16] mt-3">
            Masuk Akun {settings.Nama_Toko || 'Coffee B'}
          </h1>
          <p className="text-xs text-[#6E5647] mt-1">
            Pilih salah satu dari 3 akun terdaftar untuk mulai bekerja.
          </p>
        </div>

        {/* Sync Status Bar */}
        <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#F7F1E5] border border-[#E4D8C5] text-[11px]">
          <div className="min-w-0">
            <span className="font-semibold text-[#2C1E16] block truncate">
              {gasUrl ? 'Terhubung Google Sheets' : 'Mode Server Lokal'}
            </span>
            {lastSync && (
              <span className="text-[#6E5647] block truncate">
                Update: {new Date(lastSync).toLocaleTimeString('id-ID')}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={handleRefreshClick}
            disabled={isSyncing}
            className="px-2.5 py-1.5 rounded-lg bg-white border border-[#E4D8C5] text-[#2C1E16] font-semibold flex items-center gap-1.5 hover:bg-[#EFE7D8] cursor-pointer disabled:opacity-50 shrink-0"
          >
            <RefreshCw className={`w-3 h-3 ${isSyncing ? 'animate-spin' : ''}`} />
            <span>Segarkan</span>
          </button>
        </div>

        <div className="space-y-2">
          <span className="block text-xs font-semibold text-[#6E5647]">
            Pilih Akun (3 Akun Resmi)
          </span>
          <div className="grid grid-cols-1 gap-2.5">
            {ACCOUNT_ORDER.map((id, idx) => {
              const acc = settings.accounts[id];
              const isSelected = selectedId === id;
              const isOwner = id === 'owner';
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setSelectedId(id);
                    setError('');
                    setPin('');
                  }}
                  className={`w-full p-3.5 rounded-xl border text-left transition-all flex items-center justify-between gap-3 cursor-pointer ${
                    isSelected
                      ? 'bg-[#2C1E16] text-[#F7F1E5] border-[#2C1E16] shadow-xs'
                      : 'bg-[#F7F1E5]/60 text-[#2C1E16] border-[#E4D8C5] hover:border-[#B07D4F]'
                  } ${!acc.aktif ? 'opacity-65' : ''}`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'bg-[#B07D4F] text-white'
                          : 'bg-[#EFE7D8] text-[#2C1E16]'
                      }`}
                    >
                      {isOwner ? (
                        <ShieldCheck className="w-4 h-4" />
                      ) : (
                        <User className="w-4 h-4" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-sm truncate">
                        {idx + 1}. {acc.label}
                      </div>
                      <div
                        className={`text-xs truncate ${
                          isSelected ? 'text-[#F7F1E5]/75' : 'text-[#6E5647]'
                        }`}
                      >
                        {acc.nama}
                      </div>
                    </div>
                  </div>

                  {!acc.aktif ? (
                    <span className="text-[11px] font-semibold text-red-600 flex items-center gap-1 shrink-0">
                      <Ban className="w-3.5 h-3.5" />
                      Nonaktif
                    </span>
                  ) : (
                    <span
                      className={`text-[11px] font-medium shrink-0 ${
                        isSelected ? 'text-[#B07D4F]' : 'text-[#6E5647]'
                      }`}
                    >
                      {isOwner ? 'Akses Penuh' : 'Kasir'}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="account-login-pin"
              className="block text-xs font-semibold text-[#2C1E16] mb-1.5"
            >
              PIN {selectedAccount.label}
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-[#6E5647] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="account-login-pin"
                type="password"
                inputMode="numeric"
                maxLength={12}
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="Masukkan PIN akun..."
                className="w-full pl-10 pr-4 py-3 rounded-xl bg-white border border-[#E4D8C5] font-mono text-base tracking-widest text-[#2C1E16] focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
                autoFocus
              />
            </div>
          </div>

          {error && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={isSubmitting || !selectedAccount.aktif}
            className="w-full py-3.5 px-4 rounded-xl bg-[#B07D4F] hover:bg-[#94653B] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
          >
            <span>
              {isSubmitting ? 'Memeriksa PIN...' : `Masuk sebagai ${selectedAccount.label}`}
            </span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        </form>

        {/* Direct Google Sheets connect helper for HP / new device */}
        <div className="pt-3 border-t border-[#E4D8C5] space-y-2.5">
          <button
            type="button"
            onClick={() => setShowSheetsConnect((v) => !v)}
            className="w-full text-xs font-semibold text-[#94653B] hover:text-[#2C1E16] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Link2 className="w-3.5 h-3.5" />
            <span>
              {showSheetsConnect
                ? 'Tutup Pengaturan Sinkronisasi HP'
                : 'PIN / data di HP masih lama? Hubungkan Google Sheets'}
            </span>
          </button>

          {sheetsStatus && (
            <div
              className={`p-2.5 rounded-xl text-xs flex items-start gap-2 ${
                sheetsStatus.type === 'ok'
                  ? 'bg-emerald-50 border border-emerald-200 text-emerald-800'
                  : 'bg-red-50 border border-red-200 text-red-800'
              }`}
            >
              {sheetsStatus.type === 'ok' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{sheetsStatus.text}</span>
            </div>
          )}

          {showSheetsConnect && (
            <form
              onSubmit={handleConnectSubmit}
              className="p-3 rounded-xl bg-[#F7F1E5] border border-[#E4D8C5] space-y-2.5"
            >
              <label
                htmlFor="login-gas-url"
                className="block text-[11px] font-semibold text-[#2C1E16]"
              >
                URL Web App Google Apps Script (dari Pengaturan Laptop)
              </label>
              <input
                id="login-gas-url"
                type="url"
                value={sheetsUrlInput}
                onChange={(e) => setSheetsUrlInput(e.target.value)}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="w-full px-3 py-2 rounded-lg bg-white border border-[#E4D8C5] text-xs font-mono text-[#2C1E16] focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
              />
              <button
                type="submit"
                disabled={isConnectingSheets}
                className="w-full py-2 px-3 rounded-lg bg-[#2C1E16] hover:bg-[#3E2B20] text-[#F7F1E5] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isConnectingSheets ? 'animate-spin' : ''}`}
                />
                <span>
                  {isConnectingSheets
                    ? 'Menarik Data & PIN...'
                    : 'Tarik Data & PIN Terbaru'}
                </span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

