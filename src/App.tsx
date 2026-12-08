import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Store,
  SlidersHorizontal,
  BarChart3,
  Settings,
  Menu as MenuIcon,
  X,
} from 'lucide-react';
import {
  AppTab,
  CashierSession,
  MenuItem,
  MenuStatus,
  PromoItem,
  PromoStatus,
  StoreSettings,
  TransactionRecord,
} from './types/pos';
import {
  apiAddTransaction,
  apiDeleteMenu,
  apiDeletePromo,
  apiSaveMenu,
  apiSavePromo,
  apiSaveSettings,
  apiToggleMenuStatus,
  apiTogglePromoStatus,
  getLastSyncTime,
  getSavedGasUrl,
  loadLocalMenu,
  loadLocalPromo,
  loadLocalSettings,
  loadLocalTransactions,
  loadPendingTransactions,
  saveGasUrl,
  saveLocalMenu,
  saveLocalPromo,
  saveLocalTransactions,
  subscribeCrossTabSync,
  testAndSyncAll,
} from './services/sheetsApi';
import { BrandLogo } from './components/BrandLogo';
import { CashierPOS } from './components/CashierPOS';
import { MenuPromoManager } from './components/MenuPromoManager';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import { OwnerPinGate } from './components/OwnerPinGate';
import { ReceiptModal } from './components/ReceiptModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';

const CASHIER_SESSION_KEY = 'coffeeb_cashier_session';
const AUTO_SYNC_INTERVAL_MS = 8000;

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('pos');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [menu, setMenu] = useState<MenuItem[]>(() => loadLocalMenu());
  const [promos, setPromos] = useState<PromoItem[]>(() => loadLocalPromo());
  const [transactions, setTransactions] = useState<TransactionRecord[]>(() =>
    loadLocalTransactions()
  );
  const [settings, setSettings] = useState<StoreSettings>(() => loadLocalSettings());
  const [gasUrl, setGasUrl] = useState<string>(() => getSavedGasUrl());
  const [lastSync, setLastSync] = useState<string>(() => getLastSyncTime());
  const [pendingCount, setPendingCount] = useState<number>(
    () => loadPendingTransactions().length
  );

  const [isOwnerUnlocked, setIsOwnerUnlocked] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [receiptTransaction, setReceiptTransaction] =
    useState<TransactionRecord | null>(null);

  const isSyncingRef = useRef(false);
  const activeMutationsRef = useRef(0);
  const mutationGuardUntilRef = useRef(0);

  const [cashierSession, setCashierSession] = useState<CashierSession | null>(() => {
    try {
      const raw = sessionStorage.getItem(CASHIER_SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  const reloadFromLocalStorage = useCallback(() => {
    setMenu(loadLocalMenu());
    setPromos(loadLocalPromo());
    setTransactions(loadLocalTransactions());
    setSettings(loadLocalSettings());
    setGasUrl(getSavedGasUrl());
    setLastSync(getLastSyncTime());
    setPendingCount(loadPendingTransactions().length);
  }, []);

  const syncFromSheets = useCallback(
    async (urlOverride?: string, options?: { background?: boolean }) => {
      const targetUrl = (urlOverride ?? getSavedGasUrl()).trim();
      if (!targetUrl) {
        if (options?.background) return null;
        throw new Error('URL Web App Google Apps Script belum diisi.');
      }

      if (options?.background) {
        if (
          isSyncingRef.current ||
          activeMutationsRef.current > 0 ||
          Date.now() < mutationGuardUntilRef.current
        ) {
          return null;
        }
      }

      isSyncingRef.current = true;
      setIsSyncing(true);
      try {
        const { bundle, syncedPendingCount } = await testAndSyncAll(targetUrl);
        // If an owner mutation started while we were fetching, skip overwriting local state
        if (
          options?.background &&
          (activeMutationsRef.current > 0 || Date.now() < mutationGuardUntilRef.current)
        ) {
          return null;
        }
        setMenu(bundle.menu);
        setPromos(bundle.promo);
        setTransactions(bundle.transaksi);
        setSettings(bundle.pengaturan);
        setLastSync(getLastSyncTime());
        setPendingCount(loadPendingTransactions().length);
        return {
          syncedPendingCount,
          menuCount: bundle.menu.length,
          promoCount: bundle.promo.length,
          txCount: bundle.transaksi.length,
        };
      } finally {
        isSyncingRef.current = false;
        setIsSyncing(false);
      }
    },
    []
  );

  const handleStartCashierSession = (session: CashierSession) => {
    setCashierSession(session);
    sessionStorage.setItem(CASHIER_SESSION_KEY, JSON.stringify(session));
    if (getSavedGasUrl()) {
      syncFromSheets(undefined, { background: true }).catch(() => {});
    }
  };

  const handleClearCashierSession = () => {
    setCashierSession(null);
    sessionStorage.removeItem(CASHIER_SESSION_KEY);
  };

  // Auto-sync on mount, window focus, visibility change, and periodic 8s polling
  useEffect(() => {
    const triggerBackgroundSync = () => {
      if (getSavedGasUrl() && document.visibilityState === 'visible') {
        syncFromSheets(undefined, { background: true }).catch(() => {});
      }
    };

    if (getSavedGasUrl()) {
      syncFromSheets(undefined, { background: true }).catch(() => {});
    }

    const intervalId = window.setInterval(triggerBackgroundSync, AUTO_SYNC_INTERVAL_MS);
    const handleFocus = () => triggerBackgroundSync();
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        triggerBackgroundSync();
      }
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);

    // Cross-tab instant sync on the same browser (BroadcastChannel + storage event)
    const unsubscribeCrossTab = subscribeCrossTabSync(() => {
      if (activeMutationsRef.current === 0) {
        reloadFromLocalStorage();
      }
    });

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
      unsubscribeCrossTab();
    };
  }, [syncFromSheets, reloadFromLocalStorage]);

  const withMutationGuard = async <T,>(fn: () => Promise<T>): Promise<T> => {
    activeMutationsRef.current += 1;
    mutationGuardUntilRef.current = Date.now() + 4000;
    try {
      return await fn();
    } finally {
      activeMutationsRef.current = Math.max(0, activeMutationsRef.current - 1);
      mutationGuardUntilRef.current = Date.now() + 2500;
    }
  };

  // Cashier Transaction Submission (Add-Only)
  const handleSubmitTransaction = async (tx: TransactionRecord) => {
    const { synced } = await apiAddTransaction(tx);
    const storedTx: TransactionRecord = { ...tx, syncPending: !synced };
    const updatedList = [storedTx, ...transactions];
    setTransactions(updatedList);
    saveLocalTransactions(updatedList);
    setPendingCount(loadPendingTransactions().length);
    setReceiptTransaction(storedTx);
  };

  // Owner Menu Actions
  const handleSaveMenu = async (item: MenuItem) => {
    return withMutationGuard(async () => {
      const res = await apiSaveMenu(item);
      const saved = res.item;
      setMenu((prev) => {
        const exists = prev.some((m) => m.ID_Menu === saved.ID_Menu);
        const next = exists
          ? prev.map((m) => (m.ID_Menu === saved.ID_Menu ? saved : m))
          : [...prev, saved];
        saveLocalMenu(next);
        return next;
      });
      return { synced: res.synced };
    });
  };

  const handleToggleMenuStatus = async (id: string, nextStatus: MenuStatus) => {
    return withMutationGuard(async () => {
      setMenu((prev) => {
        const next = prev.map((m) =>
          m.ID_Menu === id ? { ...m, Status_Aktif: nextStatus } : m
        );
        saveLocalMenu(next);
        return next;
      });
      return apiToggleMenuStatus(id, nextStatus);
    });
  };

  const handleDeleteMenu = async (id: string) => {
    return withMutationGuard(async () => {
      setMenu((prev) => {
        const next = prev.filter((m) => m.ID_Menu !== id);
        saveLocalMenu(next);
        return next;
      });
      return apiDeleteMenu(id);
    });
  };

  // Owner Promo Actions
  const handleSavePromo = async (item: PromoItem) => {
    return withMutationGuard(async () => {
      const res = await apiSavePromo(item);
      const saved = res.item;
      setPromos((prev) => {
        const exists = prev.some((p) => p.ID_Promo === saved.ID_Promo);
        const next = exists
          ? prev.map((p) => (p.ID_Promo === saved.ID_Promo ? saved : p))
          : [...prev, saved];
        saveLocalPromo(next);
        return next;
      });
      return { synced: res.synced };
    });
  };

  const handleTogglePromoStatus = async (id: string, nextStatus: PromoStatus) => {
    return withMutationGuard(async () => {
      setPromos((prev) => {
        const next = prev.map((p) =>
          p.ID_Promo === id ? { ...p, Status_Aktif: nextStatus } : p
        );
        saveLocalPromo(next);
        return next;
      });
      return apiTogglePromoStatus(id, nextStatus);
    });
  };

  const handleDeletePromo = async (id: string) => {
    return withMutationGuard(async () => {
      setPromos((prev) => {
        const next = prev.filter((p) => p.ID_Promo !== id);
        saveLocalPromo(next);
        return next;
      });
      return apiDeletePromo(id);
    });
  };

  // Settings Actions
  const handleSaveGasUrl = (url: string) => {
    saveGasUrl(url);
    setGasUrl(url.trim());
  };

  const handleSaveSettings = async (nextSettings: StoreSettings) => {
    return withMutationGuard(async () => {
      setSettings(nextSettings);
      return apiSaveSettings(nextSettings);
    });
  };

  const navItems: Array<{
    id: AppTab;
    label: string;
    ownerProtected: boolean;
    Icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'pos', label: 'Kasir POS', ownerProtected: false, Icon: Store },
    {
      id: 'menu-promo',
      label: 'Kelola Menu & Promo',
      ownerProtected: true,
      Icon: SlidersHorizontal,
    },
    { id: 'laporan', label: 'Laporan', ownerProtected: true, Icon: BarChart3 },
    { id: 'pengaturan', label: 'Pengaturan', ownerProtected: true, Icon: Settings },
  ];

  const handleTabSelect = (id: AppTab) => {
    setActiveTab(id);
    setMobileNavOpen(false);
    if (getSavedGasUrl()) {
      syncFromSheets(undefined, { background: true }).catch(() => {});
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F1E5] text-[#2C1E16] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-[#2C1E16] text-[#F7F1E5] border-r border-[#3E2B20] z-30">
        <div className="px-5 py-5 border-b border-[#3E2B20]">
          <BrandLogo customLogoUrl={settings.Logo_URL} variant="sidebar" />
        </div>

        <nav className="flex-1 p-3.5 space-y-1.5" aria-label="Navigasi Utama">
          {navItems.map(({ id, label, ownerProtected, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleTabSelect(id)}
                className={`w-full px-3.5 py-3 rounded-xl text-sm font-medium flex items-center justify-between gap-2 transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#B07D4F] text-white font-semibold shadow-sm'
                    : 'text-[#F7F1E5]/80 hover:bg-[#3E2B20] hover:text-[#F7F1E5]'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{label}</span>
                </span>
                {ownerProtected && !isOwnerUnlocked && (
                  <span className="text-[10px] opacity-70 shrink-0">PIN</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#3E2B20] space-y-3">
          <PWAInstallButton variant="sidebar" customLogoUrl={settings.Logo_URL} />
          <div className="text-xs text-[#F7F1E5]/70 space-y-1">
            <div className="font-semibold text-[#F7F1E5]">Coffee B POS</div>
            <div>
              {gasUrl
                ? pendingCount > 0
                  ? `${pendingCount} transaksi menunggu sync`
                  : 'Google Sheets terkonfigurasi'
                : 'Mode lokal (Sheets belum diatur)'}
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="lg:hidden sticky top-0 z-30 bg-[#2C1E16] text-[#F7F1E5] px-4 py-3 flex items-center justify-between border-b border-[#3E2B20]">
        <BrandLogo customLogoUrl={settings.Logo_URL} variant="sidebar" />
        <div className="flex items-center gap-2">
          <PWAInstallButton variant="compact" customLogoUrl={settings.Logo_URL} />
          <button
            type="button"
            onClick={() => setMobileNavOpen((v) => !v)}
            className="p-2 rounded-lg text-[#F7F1E5] hover:bg-[#3E2B20]"
            aria-label="Toggle Menu"
          >
            {mobileNavOpen ? <X className="w-5 h-5" /> : <MenuIcon className="w-5 h-5" />}
          </button>
        </div>
      </header>

      {/* Mobile Nav Drawer */}
      {mobileNavOpen && (
        <div className="lg:hidden bg-[#2C1E16] text-[#F7F1E5] px-4 pb-4 pt-1 border-b border-[#3E2B20] space-y-1">
          {navItems.map(({ id, label, ownerProtected, Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleTabSelect(id)}
                className={`w-full px-3.5 py-2.5 rounded-xl text-sm font-medium flex items-center justify-between cursor-pointer ${
                  active
                    ? 'bg-[#B07D4F] text-white font-semibold'
                    : 'text-[#F7F1E5]/85 hover:bg-[#3E2B20]'
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="w-4 h-4" />
                  <span>{label}</span>
                </span>
                {ownerProtected && !isOwnerUnlocked && (
                  <span className="text-[10px] opacity-75">PIN</span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* Main Content Viewport */}
      <main className="flex-1 lg:pl-64 min-w-0">
        <div className="p-4 sm:p-6 max-w-[1440px] mx-auto">
          {activeTab === 'pos' && (
            <CashierPOS
              menu={menu}
              promos={promos}
              settings={settings}
              cashierSession={cashierSession}
              onStartSession={handleStartCashierSession}
              onClearSession={handleClearCashierSession}
              onSubmitTransaction={handleSubmitTransaction}
              isSyncing={isSyncing}
              onRefreshData={() => {
                syncFromSheets().catch(() => {});
              }}
            />
          )}

          {activeTab === 'menu-promo' &&
            (isOwnerUnlocked ? (
              <MenuPromoManager
                menu={menu}
                promos={promos}
                onSaveMenu={handleSaveMenu}
                onToggleMenuStatus={handleToggleMenuStatus}
                onDeleteMenu={handleDeleteMenu}
                onSavePromo={handleSavePromo}
                onTogglePromoStatus={handleTogglePromoStatus}
                onDeletePromo={handleDeletePromo}
                onLockOwner={() => setIsOwnerUnlocked(false)}
              />
            ) : (
              <OwnerPinGate
                expectedPin={settings.Owner_PIN}
                sectionLabel="Kelola Menu & Promo"
                onUnlock={() => setIsOwnerUnlocked(true)}
              />
            ))}

          {activeTab === 'laporan' &&
            (isOwnerUnlocked ? (
              <ReportsView
                transactions={transactions}
                isSyncing={isSyncing}
                onRefresh={async () => {
                  await syncFromSheets().catch(() => {});
                }}
                onLockOwner={() => setIsOwnerUnlocked(false)}
              />
            ) : (
              <OwnerPinGate
                expectedPin={settings.Owner_PIN}
                sectionLabel="Rekap Laporan Penjualan"
                onUnlock={() => setIsOwnerUnlocked(true)}
              />
            ))}

          {activeTab === 'pengaturan' &&
            (isOwnerUnlocked ? (
              <SettingsView
                gasUrl={gasUrl}
                lastSync={lastSync}
                pendingCount={pendingCount}
                settings={settings}
                onSaveGasUrl={handleSaveGasUrl}
                onTestAndSync={async (url) => {
                  const res = await syncFromSheets(url);
                  if (!res) {
                    throw new Error('Sinkronisasi sedang berjalan, coba sesaat lagi.');
                  }
                  return res;
                }}
                onSaveSettings={handleSaveSettings}
                onLockOwner={() => setIsOwnerUnlocked(false)}
              />
            ) : (
              <OwnerPinGate
                expectedPin={settings.Owner_PIN}
                sectionLabel="Pengaturan & Koneksi Sheets"
                onUnlock={() => setIsOwnerUnlocked(true)}
              />
            ))}
        </div>
      </main>

      {/* 58mm Thermal Receipt Preview Modal */}
      <ReceiptModal
        transaction={receiptTransaction}
        settings={settings}
        onClose={() => setReceiptTransaction(null)}
      />

      {/* Offline Status Toast */}
      <OfflineIndicator />
    </div>
  );
}
