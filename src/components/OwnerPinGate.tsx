import React, { useState } from 'react';
import { Lock, KeyRound, ShieldAlert, LogIn } from 'lucide-react';
import { signInWithGoogle } from '../firebase';

interface OwnerPinGateProps {
  expectedPin: string;
  sectionLabel: string;
  isOwnerAccount: boolean;
  currentEmail: string;
  onUnlock: () => void;
}

export const OwnerPinGate: React.FC<OwnerPinGateProps> = ({
  expectedPin,
  sectionLabel,
  isOwnerAccount,
  currentEmail,
  onUnlock,
}) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [switching, setSwitching] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const targetPin = (expectedPin || '1234').trim();
    if (pin.trim() === targetPin) {
      setError('');
      onUnlock();
    } else {
      setError('PIN Owner salah. Default PIN adalah 1234.');
      setPin('');
    }
  };

  const handleSwitchAccount = async () => {
    setSwitching(true);
    try {
      await signInWithGoogle();
    } catch {
      // Ignore user cancellation
    } finally {
      setSwitching(false);
    }
  };

  if (!isOwnerAccount) {
    return (
      <div className="min-h-[65vh] flex items-center justify-center p-4">
        <div className="w-full max-w-md bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-6 sm:p-8 shadow-sm space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-[#2C1E16]">
                Khusus Akun Owner
              </h2>
              <p className="text-xs text-[#6E5647]">
                Halaman {sectionLabel} hanya dapat diubah oleh akun Gmail Owner.
              </p>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-[#F7F1E5]/70 border border-[#E4D8C5] text-xs text-[#6E5647] space-y-1">
            <div>
              Akun aktif saat ini:{' '}
              <strong className="text-[#2C1E16]">{currentEmail}</strong> (Kasir)
            </div>
            <div>
              Silakan masuk dengan akun Gmail Owner atau minta Owner menambahkan email Anda di menu Pengaturan &gt; Daftar Akun Owner.
            </div>
          </div>

          <button
            type="button"
            onClick={handleSwitchAccount}
            disabled={switching}
            className="w-full py-3 px-4 rounded-xl bg-[#2C1E16] hover:bg-[#3E2B20] text-[#F7F1E5] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50"
          >
            <LogIn className="w-4 h-4 shrink-0" />
            <span>{switching ? 'Memproses...' : 'Ganti ke Akun Gmail Owner'}</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[65vh] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-6 sm:p-8 shadow-sm">
        <div className="flex items-center gap-3 mb-4">
          <div className="w-11 h-11 rounded-xl bg-[#2C1E16] text-[#F7F1E5] flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <div>
            <h2 className="font-display text-xl font-bold text-[#2C1E16]">
              Akses Mode Owner
            </h2>
            <p className="text-xs text-[#6E5647]">
              Masukkan PIN Owner untuk membuka {sectionLabel}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 mt-5">
          <div>
            <label
              htmlFor="owner-pin-input"
              className="block text-xs font-semibold text-[#2C1E16] mb-1.5"
            >
              PIN Owner
            </label>
            <div className="relative">
              <KeyRound className="w-4 h-4 text-[#6E5647] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                id="owner-pin-input"
                type="password"
                inputMode="numeric"
                maxLength={12}
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="Masukkan PIN (default: 1234)"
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
            className="w-full py-3 px-4 rounded-xl bg-[#2C1E16] hover:bg-[#3E2B20] text-[#F7F1E5] text-sm font-semibold transition-colors cursor-pointer"
          >
            Buka Akses Owner
          </button>
        </form>
      </div>
    </div>
  );
};
