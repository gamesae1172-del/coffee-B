import React, { useState } from 'react';
import { KeyRound, ShieldCheck, User, ArrowRight, Ban } from 'lucide-react';
import { AccountId, AccountProfile, AuthAccountSession, StoreSettings } from '../types/pos';
import { serverLoginAccount, ServerSnapshot } from '../services/sheetsApi';
import { BrandLogo } from './BrandLogo';

interface AccountLoginGateProps {
  settings: StoreSettings;
  onLoginSuccess: (session: AuthAccountSession, snapshot?: ServerSnapshot) => void;
}

const ACCOUNT_ORDER: AccountId[] = ['owner', 'kasir1', 'kasir2'];

export const AccountLoginGate: React.FC<AccountLoginGateProps> = ({
  settings,
  onLoginSuccess,
}) => {
  const [selectedId, setSelectedId] = useState<AccountId>('owner');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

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

  return (
    <div className="min-h-screen bg-[#F7F1E5] text-[#2C1E16] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
        <div className="flex flex-col items-center text-center">
          <BrandLogo customLogoUrl={settings.Logo_URL} variant="header" />
          <h1 className="font-display text-2xl font-bold text-[#2C1E16] mt-3">
            Masuk Akun Coffee B
          </h1>
          <p className="text-xs text-[#6E5647] mt-1">
            Pilih salah satu dari 3 akun terdaftar untuk mulai bekerja.
          </p>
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
                placeholder={`Masukkan PIN (default: ${
                  selectedId === 'owner'
                    ? '1234'
                    : selectedId === 'kasir1'
                    ? '1111'
                    : '2222'
                })`}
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
      </div>
    </div>
  );
};
