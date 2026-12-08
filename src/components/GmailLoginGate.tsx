import React, { useState } from 'react';
import { LogIn, ShieldCheck } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { signInWithGoogle } from '../firebase';

interface GmailLoginGateProps {
  customLogoUrl?: string;
}

export const GmailLoginGate: React.FC<GmailLoginGateProps> = ({ customLogoUrl }) => {
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');

  const handleGoogleLogin = async () => {
    setError('');
    setIsLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('popup-closed-by-user')) {
        setError('Login dibatalkan. Silakan pilih akun Gmail Anda untuk melanjutkan.');
      } else if (msg.includes('popup-blocked')) {
        setError('Popup login diblokir browser. Izinkan popup untuk situs ini lalu coba lagi.');
      } else {
        setError('Gagal masuk dengan akun Google/Gmail. Silakan coba lagi.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F1E5] text-[#2C1E16] flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-6 sm:p-8 shadow-sm space-y-6">
        <div className="flex flex-col items-center text-center space-y-3">
          <BrandLogo customLogoUrl={customLogoUrl} variant="header" />
          <div>
            <h1 className="font-display text-2xl font-bold text-[#2C1E16]">
              Masuk ke Coffee B POS
            </h1>
            <p className="text-sm text-[#6E5647] mt-1">
              Login menggunakan akun Gmail untuk sinkronisasi otomatis real-time di semua perangkat kasir dan owner.
            </p>
          </div>
        </div>

        <div className="p-3.5 rounded-xl bg-[#F7F1E5]/75 border border-[#E4D8C5] flex items-start gap-2.5 text-xs text-[#6E5647]">
          <ShieldCheck className="w-4 h-4 text-[#B07D4F] shrink-0 mt-0.5" />
          <span>
            Setiap perubahan menu, harga, status habis, promo, atau pengaturan oleh Owner langsung tampil otomatis di semua HP kasir.
          </span>
        </div>

        {error && (
          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5">
            {error}
          </p>
        )}

        <button
          type="button"
          onClick={handleGoogleLogin}
          disabled={isLoading}
          className="w-full py-3.5 px-4 rounded-xl bg-[#2C1E16] hover:bg-[#3E2B20] disabled:opacity-60 text-[#F7F1E5] font-semibold text-sm flex items-center justify-center gap-2.5 transition-colors cursor-pointer"
        >
          <LogIn className="w-4 h-4 shrink-0" />
          <span>{isLoading ? 'Menghubungkan ke Google...' : 'Masuk dengan Akun Gmail'}</span>
        </button>
      </div>
    </div>
  );
};
