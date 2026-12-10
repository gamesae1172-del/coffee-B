import React, { useCallback, useEffect, useState } from 'react';
import {
  Store,
  SlidersHorizontal,
  BarChart3,
  Settings,
  Menu as MenuIcon,
  X,
  ShieldCheck,
  LogOut,
} from 'lucide-react';
import {
  AccountsConfig,
  AppTab,
  AuthAccountSession,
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
  apiSaveAccounts,
  apiSaveMenu,
  apiSavePromo,
  apiSaveSettings,
  apiSetGasUrl,
  apiToggleMenuStatus,
  apiTogglePromoStatus,
  AuthHeadersContext,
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
import {
  printReceiptViaBluetooth,
  useBluetoothPrinter,
} from './utils/bluetoothPrinter';
import { BrandLogo } from './components/BrandLogo';
import { AccountLoginGate } from './components/AccountLoginGate';
import { CashierPOS } from './components/CashierPOS';
import { MenuPromoManager } from './components/MenuPromoManager';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import { AccessControlView } from './components/AccessControlView';
import { OwnerPinGate } from './components/OwnerPinGate';
import { ReceiptModal } from './components/ReceiptModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';

const CASHIER_SESSION_KEY = 'coffeeb_cashier_session';

export default function App() {
  const bt = useBluetoothPrinter();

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

  // Active logged-in account (only 3: owner, kasir1, kasir2) in memory
  const [accountSession, setAccountSession] = useState<AuthAccountSession | null>(null);
  // Temporary Owner PIN elevation when logged in as Kasir 1/2
  const [ownerPinOverride, setOwnerPinOverride] = useState<string>('');
  const [streamConnected, setStreamConnected] = useState<boolean>(true);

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
      setStreamConnected(true);
    } catch {
      setStreamConnected(false);
    }
  }, [applyServerSnapshot]);

  // Real-time SSE sync across all connected devices & the 3 accounts
  useEffect(() => {
    const unsubscribeStream = subscribeServerStream(
      applyServerSnapshot,
      (connected) => setStreamConnected(connected)
    );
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

  // Fallback Google Sheets polling ONLY when SSE backend is unreachable & GAS URL is set
  useEffect(() => {
    if (streamConnected || !gasUrl) return;
    const timer = setInterval(() => {
      serverSyncAll()
        .then((res) => applyServerSnapshot(res.snapshot))
        .catch(() => {});
    }, 6000);
    return () => clearInterval(timer);
  }, [streamConnected, gasUrl, applyServerSnapshot]);

  // Live enforcement: if Owner disables Kasir 1 or Kasir 2 in real time, log them out immediately
  useEffect(() => {
    if (!accountSession) return;
    const profile = settings.accounts[accountSession.accountId];
    if (!profile || !profile.aktif) {
      setAccountSession(null);
      setOwnerPinOverride('');
      setCashierSession(null);
      sessionStorage.removeItem(CASHIER_SESSION_KEY);
      setActiveTab('pos');
    }
  }, [accountSession, settings.accounts]);

  const activeAccountProfile = accountSession
    ? settings.accounts[accountSession.accountId]
    : null;
  const isOwnerAccount = accountSession?.accountId === 'owner';
  const hasOwnerElevation = isOwnerAccount || ownerPinOverride !== '';

  const canMenuPromo =
    hasOwnerElevation || Boolean(activeAccountProfile?.permissions.kelolaMenuPromo);
  const canReports =
    hasOwnerElevation || Boolean(activeAccountProfile?.permissions.lihatLaporan);
  const canSettings =
    hasOwnerElevation || Boolean(activeAccountProfile?.permissions.aksesPengaturan);
  const canAccessControl = hasOwnerElevation;
  const canManualDiscount =
    hasOwnerElevation || Boolean(activeAccountProfile?.permissions.diskonManual);
  const canEditReceipt =
    hasOwnerElevation || Boolean(activeAccountProfile?.permissions.editStruk);

  const authHeadersContext: AuthHeadersContext = {
    accountSession,
    ownerPinOverride,
  };

  const handleLoginSuccess = (
    session: AuthAccountSession,
    snap?: ServerSnapshot
  ) => {
    if (snap) {
      applyServerSnapshot(snap);
    }
    setAccountSession(session);
    setOwnerPinOverride('');
    setActiveTab('pos');
    // Reset shift gate if switched to another account
    setCashierSession(null);
    sessionStorage.removeItem(CASHIER_SESSION_KEY);
  };

  const handleLogoutAccount = () => {
    setAccountSession(null);
    setOwnerPinOverride('');
    setCashierSession(null);
    sessionStorage.removeItem(CASHIER_SESSION_KEY);
    setActiveTab('pos');
  };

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
            ? {
                gasUrl: urlOverride,
                auth: { accountSession, ownerPinOverride },
              }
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
    [applyServerSnapshot, accountSession, ownerPinOverride]
  );

  // Cashier Transaction Submission (Add-Only + real-time broadcast + Google Sheets + optional Auto Bluetooth Print)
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
    const finalTx = { ...tx, syncPending: !res.synced };
    setReceiptTransaction(finalTx);

    if (settings.Auto_Print_Bluetooth && bt.connected) {
      printReceiptViaBluetooth(finalTx, settings).catch(() => {});
    }
  };

  // Menu Actions
  const handleSaveMenu = async (item: MenuItem) => {
    const updated = menu.some((m) => m.ID_Menu === item.ID_Menu)
      ? menu.map((m) => (m.ID_Menu === item.ID_Menu ? item : m))
      : [...menu, item];
    setMenu(updated);
    saveLocalMenu(updated);
    return apiSaveMenu(item, authHeadersContext);
  };

  const handleToggleMenuStatus = async (id: string, nextStatus: MenuStatus) => {
    const updated = menu.map((m) =>
      m.ID_Menu === id ? { ...m, Status_Aktif: nextStatus } : m
    );
    setMenu(updated);
    saveLocalMenu(updated);
    return apiToggleMenuStatus(id, nextStatus, authHeadersContext);
  };

  const handleDeleteMenu = async (id: string) => {
    const targetId = id.trim();
    const updated = menu.filter((m) => m.ID_Menu.trim() !== targetId);
    setMenu(updated);
    saveLocalMenu(updated);
    return apiDeleteMenu(targetId, authHeadersContext);
  };

  // Promo Actions
  const handleSavePromo = async (item: PromoItem) => {
    const updated = promos.some((p) => p.ID_Promo === item.ID_Promo)
      ? promos.map((p) => (p.ID_Promo === item.ID_Promo ? item : p))
      : [...promos, item];
    setPromos(updated);
    saveLocalPromo(updated);
    return apiSavePromo(item, authHeadersContext);
  };

  const handleTogglePromoStatus = async (id: string, nextStatus: PromoStatus) => {
    const updated = promos.map((p) =>
      p.ID_Promo === id ? { ...p, Status_Aktif: nextStatus } : p
    );
    setPromos(updated);
    saveLocalPromo(updated);
    return apiTogglePromoStatus(id, nextStatus, authHeadersContext);
  };

  const handleDeletePromo = async (id: string) => {
    const targetId = id.trim();
    const updated = promos.filter((p) => p.ID_Promo.trim() !== targetId);
    setPromos(updated);
    saveLocalPromo(updated);
    return apiDeletePromo(targetId, authHeadersContext);
  };

  // Settings & Hak Akses Actions
  const handleSaveGasUrl = (url: string) => {
    const cleaned = url.trim();
    saveGasUrl(cleaned);
    setGasUrl(cleaned);
    if (canSettings) {
      apiSetGasUrl(cleaned, authHeadersContext).catch(() => {});
    }
  };

  const handleSaveSettings = async (nextSettings: StoreSettings) => {
    setSettings(nextSettings);
    saveLocalSettings(nextSettings);
    const res = await apiSaveSettings(nextSettings, authHeadersContext);
    if (isOwnerAccount && nextSettings.Owner_PIN && accountSession) {
      setAccountSession({ ...accountSession, pin: nextSettings.Owner_PIN });
    } else if (ownerPinOverride && nextSettings.Owner_PIN) {
      setOwnerPinOverride(nextSettings.Owner_PIN);
    }
    return res;
  };

  const handleSaveAccounts = async (nextAccounts: AccountsConfig) => {
    const nextSettings: StoreSettings = {
      ...settings,
      Owner_PIN: nextAccounts.owner.pin,
      accounts: nextAccounts,
    };
    setSettings(nextSettings);
    saveLocalSettings(nextSettings);
    const res = await apiSaveAccounts(nextAccounts, authHeadersContext);
    if (isOwnerAccount && accountSession) {
      setAccountSession({ ...accountSession, pin: nextAccounts.owner.pin });
    } else if (ownerPinOverride) {
      setOwnerPinOverride(nextAccounts.owner.pin);
    }
    return res;
  };

  const handleLockOwner = () => {
    if (ownerPinOverride) {
      setOwnerPinOverride('');
    } else {
      handleLogoutAccount();
    }
  };

  if (!accountSession || !activeAccountProfile) {
    return (
      <AccountLoginGate
        settings={settings}
        onLoginSuccess={handleLoginSuccess}
      />
    );
  }

  const navItems: Array<{
    id: AppTab;
    label: string;
    unlocked: boolean;
    Icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'pos', label: 'Kasir POS', unlocked: true, Icon: Store },
    {
      id: 'menu-promo',
      label: 'Kelola Menu & Promo',
      unlocked: canMenuPromo,
      Icon: SlidersHorizontal,
    },
    { id: 'laporan', label: 'Laporan', unlocked: canReports, Icon: BarChart3 },
    {
      id: 'pengaturan',
      label: 'Pengaturan & Printer',
      unlocked: canSettings,
      Icon: Settings,
    },
    {
      id: 'hak-akses',
      label: 'Hak Akses Akun',
      unlocked: canAccessControl,
      Icon: ShieldCheck,
    },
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
          {navItems.map(({ id, label, unlocked, Icon }) => {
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
                {!unlocked && (
                  <span className="text-[10px] opacity-70 shrink-0">Owner</span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#3E2B20] space-y-3">
          <PWAInstallButton variant="sidebar" customLogoUrl={settings.Logo_URL} />

          <div className="p-2.5 rounded-xl bg-[#3E2B20]/80 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[#F7F1E5] truncate">
                {activeAccountProfile.label}
              </span>
              <span className="text-[10px] text-[#B07D4F] font-semibold shrink-0">
                {isOwnerAccount ? 'Full' : 'Kasir'}
              </span>
            </div>
            <div className="text-[11px] text-[#F7F1E5]/70 truncate">
              {activeAccountProfile.nama}
            </div>
            <button
              type="button"
              onClick={handleLogoutAccount}
              className="w-full mt-1 py-1.5 px-2.5 rounded-lg bg-[#2C1E16] hover:bg-[#1E140E] text-[11px] text-[#F7F1E5]/90 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3 h-3" />
              <span>Ganti Akun / Keluar</span>
            </button>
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
          {navItems.map(({ id, label, unlocked, Icon }) => {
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
                {!unlocked && (
                  <span className="text-[10px] opacity-75">Owner</span>
                )}
              </button>
            );
          })}
          <div className="pt-2 border-t border-[#3E2B20] flex items-center justify-between text-xs">
            <span className="text-[#F7F1E5]/80 truncate">
              {activeAccountProfile.label} ({activeAccountProfile.nama})
            </span>
            <button
              type="button"
              onClick={handleLogoutAccount}
              className="px-2.5 py-1.5 rounded-lg bg-[#3E2B20] text-[#F7F1E5] text-xs cursor-pointer"
            >
              Ganti Akun
            </button>
          </div>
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
              defaultCashierName={activeAccountProfile.nama}
              allowManualDiscount={canManualDiscount}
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
            (canMenuPromo ? (
              <MenuPromoManager
                menu={menu}
                promos={promos}
                onSaveMenu={handleSaveMenu}
                onToggleMenuStatus={handleToggleMenuStatus}
                onDeleteMenu={handleDeleteMenu}
                onSavePromo={handleSavePromo}
                onTogglePromoStatus={handleTogglePromoStatus}
                onDeletePromo={handleDeletePromo}
                onLockOwner={handleLockOwner}
              />
            ) : (
              <OwnerPinGate
                expectedPin={settings.Owner_PIN}
                sectionLabel="Kelola Menu & Promo"
                onUnlock={(pin) => setOwnerPinOverride(pin)}
              />
            ))}

          {activeTab === 'laporan' &&
            (canReports ? (
              <ReportsView
                transactions={transactions}
                isSyncing={isSyncing}
                onRefresh={async () => {
                  await syncWithSheets().catch(() => {});
                }}
                onLockOwner={handleLockOwner}
              />
            ) : (
              <OwnerPinGate
                expectedPin={settings.Owner_PIN}
                sectionLabel="Rekap Laporan Penjualan"
                onUnlock={(pin) => setOwnerPinOverride(pin)}
              />
            ))}

          {activeTab === 'pengaturan' &&
            (canSettings ? (
              <SettingsView
                gasUrl={gasUrl}
                lastSync={lastSync}
                pendingCount={pendingCount}
                settings={settings}
                isOwnerAccount={hasOwnerElevation}
                onSaveGasUrl={handleSaveGasUrl}
                onTestAndSync={syncWithSheets}
                onSaveSettings={handleSaveSettings}
                onLockOwner={handleLockOwner}
              />
            ) : (
              <OwnerPinGate
                expectedPin={settings.Owner_PIN}
                sectionLabel="Pengaturan Printer, Struk & Sheets"
                onUnlock={(pin) => setOwnerPinOverride(pin)}
              />
            ))}

          {activeTab === 'hak-akses' &&
            (canAccessControl ? (
              <AccessControlView
                accounts={settings.accounts}
                onSaveAccounts={handleSaveAccounts}
                onLockOwner={handleLockOwner}
              />
            ) : (
              <OwnerPinGate
                expectedPin={settings.Owner_PIN}
                sectionLabel="Hak Akses 3 Akun (Khusus Owner)"
                onUnlock={(pin) => setOwnerPinOverride(pin)}
              />
            ))}
        </div>
      </main>

      {/* Thermal Receipt Preview & Full Editor Modal */}
      <ReceiptModal
        transaction={receiptTransaction}
        settings={settings}
        canEditReceipt={canEditReceipt}
        onClose={() => setReceiptTransaction(null)}
      />

      {/* Offline Status Toast */}
      <OfflineIndicator />
    </div>
  );
}
