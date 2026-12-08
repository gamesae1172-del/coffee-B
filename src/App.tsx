import React, { useCallback, useEffect, useState } from 'react';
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
  apiSetGasUrl,
  apiToggleMenuStatus,
  apiTogglePromoStatus,
  fetchServerState,
  flushOfflineQueues,
  getLastSyncTime,
  getSavedGasUrl,
  loadLocalMenu,
  loadLocalPromo,
  loadLocalSettings,
  loadLocalTransactions,
  loadPendingTransactions,
  persistSnapshotLocally,
  saveGasUrl,
  saveLocalMenu,
  saveLocalPromo,
  saveLocalSettings,
  saveLocalTransactions,
  serverSyncAll,
  ServerSnapshot,
  subscribeCrossTabSync,
  subscribeServerStream,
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

  // Store verified Owner PIN in memory only while Owner Mode is unlocked
  const [ownerPin, setOwnerPin] = useState<string>('');
  const isOwnerUnlocked = ownerPin !== '';

  const [isSyncing, setIsSyncing] = useState(false);
  const [receiptTransaction, setReceiptTransaction] =
    useState<TransactionRecord | null>(null);

  const [cashierSession, setCashierSession] = useState<CashierSession | null>(() => {
    try {
      const raw = sessionStorage.getItem(CASHIER_SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  const applyServerSnapshot = useCallback((snap: ServerSnapshot) => {
    persistSnapshotLocally(snap);
    setMenu(Array.isArray(snap.menu) ? snap.menu : []);
    setPromos(Array.isArray(snap.promo) ? snap.promo : []);
    setTransactions(Array.isArray(snap.transaksi) ? snap.transaksi : []);
    if (snap.pengaturan) {
      setSettings(snap.pengaturan);
    }
    setGasUrl(snap.gasUrl || '');
    if (snap.lastSync) {
      setLastSync(snap.lastSync);
    }
    setPendingCount(loadPendingTransactions().length);
  }, []);

  const refreshFromServer = useCallback(async () => {
    try {
      await flushOfflineQueues();
      const snap = await fetchServerState();
      applyServerSnapshot(snap);
    } catch {
      // Keep local cache when offline
    }
  }, [applyServerSnapshot]);

  // Real-time SSE sync across all connected devices & accounts
  useEffect(() => {
    const unsubscribeStream = subscribeServerStream(applyServerSnapshot);
    refreshFromServer();

    const unsubscribeCrossTab = subscribeCrossTabSync(() => {
      setMenu(loadLocalMenu());
      setPromos(loadLocalPromo());
      setTransactions(loadLocalTransactions());
      setSettings(loadLocalSettings());
      setGasUrl(getSavedGasUrl());
      setLastSync(getLastSyncTime());
      setPendingCount(loadPendingTransactions().length);
    });

    const handleWakeOrOnline = () => {
      if (document.visibilityState === 'visible') {
        refreshFromServer();
      }
    };

    window.addEventListener('online', refreshFromServer);
    window.addEventListener('focus', refreshFromServer);
    document.addEventListener('visibilitychange', handleWakeOrOnline);

    return () => {
      unsubscribeStream();
      unsubscribeCrossTab();
      window.removeEventListener('online', refreshFromServer);
      window.removeEventListener('focus', refreshFromServer);
      document.removeEventListener('visibilitychange', handleWakeOrOnline);
    };
  }, [applyServerSnapshot, refreshFromServer]);

  const handleStartCashierSession = (session: CashierSession) => {
    setCashierSession(session);
    sessionStorage.setItem(CASHIER_SESSION_KEY, JSON.stringify(session));
  };

  const handleClearCashierSession = () => {
    setCashierSession(null);
    sessionStorage.removeItem(CASHIER_SESSION_KEY);
  };

  const syncWithSheets = useCallback(
    async (urlOverride?: string) => {
      setIsSyncing(true);
      try {
        const result = await serverSyncAll(
          urlOverride !== undefined
            ? { gasUrl: urlOverride, ownerPin }
            : undefined
        );
        applyServerSnapshot(result.snapshot);
        return {
          syncedPendingCount: result.syncedPendingCount,
          menuCount: result.snapshot.menu.length,
          promoCount: result.snapshot.promo.length,
          txCount: result.snapshot.transaksi.length,
        };
      } finally {
        setIsSyncing(false);
      }
    },
    [applyServerSnapshot, ownerPin]
  );

  // Cashier Transaction Submission (Add-Only + real-time broadcast + Google Sheets)
  const handleSubmitTransaction = async (tx: TransactionRecord) => {
    const res = await apiAddTransaction(tx);
    if (res.data) {
      applyServerSnapshot(res.data);
    } else {
      const nextTx: TransactionRecord = { ...tx, syncPending: !res.synced };
      const updated = [nextTx, ...transactions];
      setTransactions(updated);
      saveLocalTransactions(updated);
      setPendingCount(loadPendingTransactions().length);
    }
    setReceiptTransaction({ ...tx, syncPending: !res.synced });
  };

  // Owner Menu Actions (real-time broadcast + Google Sheets)
  const handleSaveMenu = async (item: MenuItem) => {
    const updated = menu.some((m) => m.ID_Menu === item.ID_Menu)
      ? menu.map((m) => (m.ID_Menu === item.ID_Menu ? item : m))
      : [...menu, item];
    setMenu(updated);
    saveLocalMenu(updated);
    return apiSaveMenu(item, ownerPin);
  };

  const handleToggleMenuStatus = async (id: string, nextStatus: MenuStatus) => {
    const updated = menu.map((m) =>
      m.ID_Menu === id ? { ...m, Status_Aktif: nextStatus } : m
    );
    setMenu(updated);
    saveLocalMenu(updated);
    return apiToggleMenuStatus(id, nextStatus, ownerPin);
  };

  const handleDeleteMenu = async (id: string) => {
    const targetId = id.trim();
    const updated = menu.filter((m) => m.ID_Menu.trim() !== targetId);
    setMenu(updated);
    saveLocalMenu(updated);
    return apiDeleteMenu(targetId, ownerPin);
  };

  // Owner Promo Actions
  const handleSavePromo = async (item: PromoItem) => {
    const updated = promos.some((p) => p.ID_Promo === item.ID_Promo)
      ? promos.map((p) => (p.ID_Promo === item.ID_Promo ? item : p))
      : [...promos, item];
    setPromos(updated);
    saveLocalPromo(updated);
    return apiSavePromo(item, ownerPin);
  };

  const handleTogglePromoStatus = async (id: string, nextStatus: PromoStatus) => {
    const updated = promos.map((p) =>
      p.ID_Promo === id ? { ...p, Status_Aktif: nextStatus } : p
    );
    setPromos(updated);
    saveLocalPromo(updated);
    return apiTogglePromoStatus(id, nextStatus, ownerPin);
  };

  const handleDeletePromo = async (id: string) => {
    const targetId = id.trim();
    const updated = promos.filter((p) => p.ID_Promo.trim() !== targetId);
    setPromos(updated);
    saveLocalPromo(updated);
    return apiDeletePromo(targetId, ownerPin);
  };

  // Settings Actions
  const handleSaveGasUrl = (url: string) => {
    const cleaned = url.trim();
    saveGasUrl(cleaned);
    setGasUrl(cleaned);
    if (ownerPin) {
      apiSetGasUrl(cleaned, ownerPin).catch(() => {});
    }
  };

  const handleSaveSettings = async (nextSettings: StoreSettings) => {
    setSettings(nextSettings);
    saveLocalSettings(nextSettings);
    const res = await apiSaveSettings(nextSettings, ownerPin);
    if (nextSettings.Owner_PIN) {
      setOwnerPin(nextSettings.Owner_PIN);
    }
    return res;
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
          <div className="text-[11px] text-[#F7F1E5]/65 leading-relaxed">
            <div className="font-semibold text-[#F7F1E5]/90">Coffee B POS</div>
            <div>08.00 – 22.00 WIB · Sinkron Real-Time</div>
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
        <div className="lg:hidden bg-[#2C1E16] text-[#F7F1E5] px-4 pb-4 pt-1 border-b border-[#3E2B20] space-y-1.5">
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
                syncWithSheets().catch(() => {});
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
                onLockOwner={() => setOwnerPin('')}
              />
            ) : (
              <OwnerPinGate
                expectedPin={settings.Owner_PIN}
                sectionLabel="Kelola Menu & Promo"
                onUnlock={(pin) => setOwnerPin(pin)}
              />
            ))}

          {activeTab === 'laporan' &&
            (isOwnerUnlocked ? (
              <ReportsView
                transactions={transactions}
                isSyncing={isSyncing}
                onRefresh={async () => {
                  await syncWithSheets().catch(() => {});
                }}
                onLockOwner={() => setOwnerPin('')}
              />
            ) : (
              <OwnerPinGate
                expectedPin={settings.Owner_PIN}
                sectionLabel="Rekap Laporan Penjualan"
                onUnlock={(pin) => setOwnerPin(pin)}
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
                onTestAndSync={syncWithSheets}
                onSaveSettings={handleSaveSettings}
                onLockOwner={() => setOwnerPin('')}
              />
            ) : (
              <OwnerPinGate
                expectedPin={settings.Owner_PIN}
                sectionLabel="Pengaturan & Koneksi Sheets"
                onUnlock={(pin) => setOwnerPin(pin)}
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
