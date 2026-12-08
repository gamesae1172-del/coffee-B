import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWAInstall';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      className="fixed bottom-4 left-4 z-40 flex items-center gap-2 rounded-xl bg-[#2C1E16] border border-[#B07D4F] px-3.5 py-2 text-xs font-medium text-[#F7F1E5] shadow-lg"
      role="status"
    >
      <WifiOff className="w-4 h-4 text-[#B07D4F] shrink-0" />
      <span>Mode Offline — Data tersimpan di perangkat</span>
    </div>
  );
};
