import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { COFFEE_B_LOGO_PATH } from './BrandLogo';

interface PWAInstallButtonProps {
  variant?: 'sidebar' | 'compact';
  customLogoUrl?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'sidebar',
  customLogoUrl,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuideModal, setShowGuideModal] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuideModal(true);
  };

  const previewLogo =
    customLogoUrl && customLogoUrl.trim().length > 0
      ? customLogoUrl.trim()
      : COFFEE_B_LOGO_PATH;

  return (
    <>
      {variant === 'sidebar' ? (
        <button
          type="button"
          onClick={handleClick}
          className="w-full px-3.5 py-2.5 rounded-xl bg-[#B07D4F] hover:bg-[#94653B] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap shadow-xs"
        >
          <Download className="w-4 h-4 shrink-0" />
          <span>Download Aplikasi</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className="px-2.5 py-1.5 rounded-lg bg-[#B07D4F] hover:bg-[#94653B] text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          <span>Install</span>
        </button>
      )}

      {showGuideModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2C1E16]/65 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Panduan Install Aplikasi Coffee B"
        >
          <div className="w-full max-w-sm rounded-2xl bg-[#FFFDF9] border border-[#E4D8C5] text-[#2C1E16] p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-xl bg-white border border-[#E4D8C5] overflow-hidden shrink-0 flex items-center justify-center">
                  <img
                    src={previewLogo}
                    alt="Ikon Aplikasi Coffee B"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover scale-110"
                  />
                </div>
                <div>
                  <h3 className="font-display font-bold text-base text-[#2C1E16]">
                    Install Coffee B POS
                  </h3>
                  <p className="text-xs text-[#6E5647]">
                    Pasang sebagai aplikasi kasir di perangkat Anda
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="p-1.5 rounded-lg text-[#6E5647] hover:text-[#2C1E16] hover:bg-[#F7F1E5] cursor-pointer"
                aria-label="Tutup panduan install"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <div className="p-3.5 rounded-xl bg-[#F7F1E5]/75 border border-[#E4D8C5] text-xs space-y-2 leading-relaxed">
                <div className="font-semibold flex items-center gap-1.5 text-[#2C1E16]">
                  <Smartphone className="w-4 h-4 text-[#B07D4F]" />
                  <span>Cara Install di iPhone / iPad (Safari):</span>
                </div>
                <ol className="list-decimal list-inside space-y-1 text-[#6E5647]">
                  <li>
                    Ketuk tombol <strong>Share</strong> (ikon kotak panah ke atas) di toolbar Safari.
                  </li>
                  <li>
                    Gulir ke bawah dan pilih <strong>Add to Home Screen / Tambah ke Layar Utama</strong>.
                  </li>
                  <li>
                    Ketuk <strong>Add / Tambah</strong>. Ikon logo Coffee B akan muncul di layar utama.
                  </li>
                </ol>
              </div>
            ) : (
              <div className="p-3.5 rounded-xl bg-[#F7F1E5]/75 border border-[#E4D8C5] text-xs space-y-2 leading-relaxed">
                <div className="font-semibold flex items-center gap-1.5 text-[#2C1E16]">
                  <Download className="w-4 h-4 text-[#B07D4F]" />
                  <span>Cara Download Aplikasi (Chrome / Edge / Android):</span>
                </div>
                <ol className="list-decimal list-inside space-y-1 text-[#6E5647]">
                  <li>
                    Buka web ini di tab browser utama (bukan mode iframe/pratinjau) menggunakan Chrome atau Edge.
                  </li>
                  <li>
                    Klik ikon <strong>Install App</strong> di ujung kanan address bar, atau buka menu browser &rarr; <strong>Install Coffee B / Add to Home Screen</strong>.
                  </li>
                  <li>
                    Aplikasi akan terpasang dengan ikon logo resmi <strong>Coffee B</strong> dan berjalan penuh layar.
                  </li>
                </ol>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuideModal(false)}
              className="w-full py-2.5 px-4 rounded-xl bg-[#2C1E16] hover:bg-[#3E2B20] text-[#F7F1E5] text-xs font-semibold transition-colors cursor-pointer"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </>
  );
};
