import React, { useState } from 'react';

export const COFFEE_B_LOGO_PATH = '/assets/aistudio/Menu_Coffee_Shop_Elegan__1__f97e74b4.png';

interface BrandLogoProps {
  customLogoUrl?: string;
  variant?: 'sidebar' | 'header' | 'receipt';
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  customLogoUrl,
  variant = 'sidebar',
  className = '',
}) => {
  const [customFailed, setCustomFailed] = useState(false);

  const hasCustom = Boolean(customLogoUrl && customLogoUrl.trim().length > 0 && !customFailed);
  const logoSrc = hasCustom ? customLogoUrl!.trim() : COFFEE_B_LOGO_PATH;

  if (variant === 'receipt') {
    return (
      <div className={`flex flex-col items-center justify-center ${className}`}>
        <img
          src={logoSrc}
          alt="Logo Coffee B"
          referrerPolicy="no-referrer"
          onError={() => {
            if (hasCustom) setCustomFailed(true);
          }}
          className={
            hasCustom
              ? 'h-14 w-auto max-w-[140px] object-contain grayscale contrast-125 mb-1'
              : 'h-24 w-auto max-w-[160px] object-contain -my-3 grayscale contrast-125'
          }
        />
        {hasCustom && (
          <span className="font-bold tracking-[0.22em] text-sm uppercase text-black mt-1">
            COFFEE B
          </span>
        )}
      </div>
    );
  }

  const isSidebar = variant === 'sidebar';

  return (
    <div className={`flex items-center gap-3 shrink-0 ${className}`}>
      <div
        className={`w-11 h-11 rounded-xl flex items-center justify-center overflow-hidden shrink-0 bg-white ${
          isSidebar
            ? 'border border-[#B07D4F]/45 shadow-xs'
            : 'border border-[#E4D8C5]'
        }`}
      >
        <img
          src={logoSrc}
          alt="Logo Coffee B"
          referrerPolicy="no-referrer"
          onError={() => {
            if (hasCustom) setCustomFailed(true);
          }}
          className={
            hasCustom
              ? 'w-full h-full object-contain p-1'
              : 'w-full h-full object-cover object-center scale-125'
          }
        />
      </div>
      <div className="min-w-0">
        <span
          className={`font-display font-bold tracking-[0.14em] text-lg whitespace-nowrap block leading-tight ${
            isSidebar ? 'text-[#F7F1E5]' : 'text-[#2C1E16]'
          }`}
        >
          COFFEE B
        </span>
      </div>
    </div>
  );
};
