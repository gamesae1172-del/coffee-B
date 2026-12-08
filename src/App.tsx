import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  Store,
  SlidersHorizontal,
  BarChart3,
  Settings,
  Menu as MenuIcon,
  X,
  LogOut,
} from 'lucide-react';
import {
  AppTab,
  CashierSession,
  MenuItem,
  MenuStatus,
  OwnerEmailEntry,
  PromoItem,
  PromoStatus,
  StoreSettings,
  TransactionRecord,
} from './types/pos';
import { auth, signOutGoogle } from './firebase';
import {
  checkIsOwnerAccount,
  ensureUserProfile,
  fsAddOwnerEmail,
  fsAddTransaction,
  fsDeleteMenu,
  fsDeletePromo,
  fsRemoveOwnerEmail,
  fsSaveMenu,
  fsSavePromo,
  fsSaveStoreSettings,
  fsToggleMenuStatus,
  fsTogglePromoStatus,
  ROOT_OWNER_EMAIL,
  seedInitialCatalogIfNeeded,
  subscribeMenus,
  subscribeOwnerEmails,
  subscribePromos,
  subscribeStoreSettings,
  subscribeTransactions,
} from './services/firestoreSync';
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
  saveLocalSettings,
  saveLocalTransactions,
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
import { GmailLoginGate } from './components/GmailLoginGate';

const CASHIER_SESSION_KEY = 'coffeeb_cashier_session';

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('pos');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isOwnerAccount, setIsOwnerAccount] = useState(false);
  const [ownerEmails, setOwnerEmails] = useState<OwnerEmailEntry[]>([]);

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
  const [realtimeError, setRealtimeError] = useState<string | null>(null);

  const [cashierSession, setCashierSession] = useState<CashierSession | null>(() => {
    try {
      const raw = sessionStorage.getItem(CASHIER_SESSION_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  });

  // Subscribe to Firebase Google Auth
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setIsOwnerAccount(false);
        setIsOwnerUnlocked(false);
        setOwnerEmails([]);
        setAuthReady(true);
        return;
      }

      try {
        const ownerStatus = await checkIsOwnerAccount(user);
        setIsOwnerAccount(ownerStatus);
        if (!ownerStatus) {
          setIsOwnerUnlocked(false);
        }

        // Clear stale cashier session if another Gmail signed in
        setCashierSession((prev) => {
          if (prev && prev.uid !== user.uid) {
            sessionStorage.removeItem(CASHIER_SESSION_KEY);
            return null;
          }
          return prev;
        });

        await ensureUserProfile(user, ownerStatus);
        if (ownerStatus) {
          await seedInitialCatalogIfNeeded(user.uid);
        }
      } catch (err) {
        setRealtimeError(err instanceof Error ? err.message : String(err));
      } finally {
        setAuthReady(true);
      }
    });

    return unsubscribe;
  }, []);

  // Subscribe to real-time Firestore collections once authenticated
  useEffect(() => {
    if (!authReady || !firebaseUser) return;

    const handleSnapError = (err: Error) => {
      setRealtimeError(err.message);
    };

    const unsubMenus = subscribeMenus((items) => {
      setMenu(items);
      saveLocalMenu(items);
    }, handleSnapError);

    const unsubPromos = subscribePromos((items) => {
      setPromos(items);
      saveLocalPromo(items);
    }, handleSnapError);

    const unsubSettings = subscribeStoreSettings((remoteSettings) => {
      setSettings(remoteSettings);
      saveLocalSettings(remoteSettings);
      if (remoteSettings.GAS_URL !== undefined) {
        const trimmedUrl = (remoteSettings.GAS_URL || '').trim();
        saveGasUrl(trimmedUrl);
        setGasUrl(trimmedUrl);
      }
    }, handleSnapError);

    const unsubTx = subscribeTransactions(
      firebaseUser.uid,
      isOwnerAccount,
      (items) => {
        setTransactions(items);
        saveLocalTransactions(items);
      },
      handleSnapError
    );

    let unsubOwnerEmails: (() => void) | undefined;
    if (isOwnerAccount) {
      unsubOwnerEmails = subscribeOwnerEmails(
        (list) => setOwnerEmails(list),
        handleSnapError
      );
    }

    return () => {
      unsubMenus();
      unsubPromos();
      unsubSettings();
      unsubTx();
      if (unsubOwnerEmails) unsubOwnerEmails();
    };
  }, [authReady, firebaseUser, isOwnerAccount]);

  const handleStartCashierSession = (session: CashierSession) => {
    setCashierSession(session);
    sessionStorage.setItem(CASHIER_SESSION_KEY, JSON.stringify(session));
  };

  const handleClearCashierSession = () => {
    setCashierSession(null);
    sessionStorage.removeItem(CASHIER_SESSION_KEY);
  };

  const handleSwitchGmailAccount = async () => {
    handleClearCashierSession();
    setIsOwnerUnlocked(false);
    await signOutGoogle();
  };

  const syncFromSheets = useCallback(async (urlOverride?: string) => {
    const targetUrl = (urlOverride ?? getSavedGasUrl()).trim();
    if (!targetUrl) {
      throw new Error('URL Web App Google Apps Script belum diisi.');
    }
    setIsSyncing(true);
    try {
      const { bundle, syncedPendingCount } = await testAndSyncAll(targetUrl);
      setLastSync(getLastSyncTime());
      setPendingCount(loadPendingTransactions().length);
      return {
        syncedPendingCount,
        menuCount: bundle.menu.length,
        promoCount: bundle.promo.length,
        txCount: bundle.transaksi.length,
      };
    } finally {
      setIsSyncing(false);
    }
  }, []);

  // Cashier Transaction Submission (Add-Only to Firestore + optional Google Sheets mirror)
  const handleSubmitTransaction = async (tx: TransactionRecord) => {
    if (!firebaseUser || !firebaseUser.email) {
      throw new Error('Sesi akun Gmail tidak ditemukan. Silakan login kembali.');
    }

    await fsAddTransaction(tx, firebaseUser.uid, firebaseUser.email);

    // Mirror to Google Sheets in background if GAS URL is configured
    let sheetSynced = true;
    if (getSavedGasUrl()) {
      const mirror = await apiAddTransaction(tx);
      sheetSynced = mirror.synced;
      setPendingCount(loadPendingTransactions().length);
    }

    const storedTx: TransactionRecord = {
      ...tx,
      cashierUid: firebaseUser.uid,
      cashierEmail: firebaseUser.email,
      syncPending: !sheetSynced,
    };
    setReceiptTransaction(storedTx);
  };

  // Owner Menu Actions (Firestore real-time + optional Google Sheets mirror)
  const handleSaveMenu = async (item: MenuItem) => {
    if (!firebaseUser) return { synced: false };
    await fsSaveMenu(item, firebaseUser.uid);
    if (getSavedGasUrl()) {
      await apiSaveMenu(item);
    }
    return { synced: true };
  };

  const handleToggleMenuStatus = async (id: string, nextStatus: MenuStatus) => {
    if (!firebaseUser) return { synced: false };
    await fsToggleMenuStatus(id, nextStatus, firebaseUser.uid);
    if (getSavedGasUrl()) {
      await apiToggleMenuStatus(id, nextStatus);
    }
    return { synced: true };
  };

  const handleDeleteMenu = async (id: string) => {
    await fsDeleteMenu(id);
    if (getSavedGasUrl()) {
      await apiDeleteMenu(id);
    }
    return { synced: true };
  };

  // Owner Promo Actions
  const handleSavePromo = async (item: PromoItem) => {
    if (!firebaseUser) return { synced: false };
    await fsSavePromo(item, firebaseUser.uid);
    if (getSavedGasUrl()) {
      await apiSavePromo(item);
    }
    return { synced: true };
  };

  const handleTogglePromoStatus = async (id: string, nextStatus: PromoStatus) => {
    if (!firebaseUser) return { synced: false };
    await fsTogglePromoStatus(id, nextStatus, firebaseUser.uid);
    if (getSavedGasUrl()) {
      await apiTogglePromoStatus(id, nextStatus);
    }
    return { synced: true };
  };

  const handleDeletePromo = async (id: string) => {
    await fsDeletePromo(id);
    if (getSavedGasUrl()) {
      await apiDeletePromo(id);
    }
    return { synced: true };
  };

  // Settings Actions
  const handleSaveGasUrl = (url: string) => {
    const cleaned = url.trim();
    saveGasUrl(cleaned);
    setGasUrl(cleaned);
    if (firebaseUser && isOwnerAccount) {
      fsSaveStoreSettings(settings, cleaned, firebaseUser.uid).catch(() => {});
    }
  };

  const handleSaveSettings = async (nextSettings: StoreSettings) => {
    if (!firebaseUser) return { synced: false };
    await fsSaveStoreSettings(nextSettings, gasUrl, firebaseUser.uid);
    setSettings({ ...nextSettings, GAS_URL: gasUrl });
    if (getSavedGasUrl()) {
      await apiSaveSettings(nextSettings);
    }
    return { synced: true };
  };

  const handleAddOwnerEmail = async (email: string) => {
    if (!firebaseUser) return;
    await fsAddOwnerEmail(email, firebaseUser.uid);
  };

  const handleRemoveOwnerEmail = async (email: string) => {
    await fsRemoveOwnerEmail(email);
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F7F1E5] text-[#2C1E16] flex items-center justify-center p-4">
        <div className="flex flex-col items-center gap-3">
          <BrandLogo customLogoUrl={settings.Logo_URL} variant="header" />
          <p className="text-xs text-[#6E5647]">Memuat akun dan sinkronisasi Coffee B...</p>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return <GmailLoginGate customLogoUrl={settings.Logo_URL} />;
  }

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

  const authUserInfo = {
    uid: firebaseUser.uid,
    email: firebaseUser.email || '',
    displayName: firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'Kasir',
    photoURL: firebaseUser.photoURL || undefined,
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
                  <span className="text-[10px] opacity-70 shrink-0">
                    {isOwnerAccount ? 'PIN' : 'Owner'}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#3E2B20] space-y-3">
          <PWAInstallButton variant="sidebar" customLogoUrl={settings.Logo_URL} />

          <div className="p-2.5 rounded-xl bg-[#3E2B20]/70 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-[#F7F1E5] truncate">
                {authUserInfo.displayName}
              </span>
              <span className="text-[10px] text-[#B07D4F] font-semibold shrink-0">
                {isOwnerAccount ? 'Owner' : 'Kasir'}
              </span>
            </div>
            <div className="text-[10px] font-mono text-[#F7F1E5]/70 truncate">
              {authUserInfo.email}
            </div>
            <button
              type="button"
              onClick={handleSwitchGmailAccount}
              className="w-full mt-1 py-1.5 px-2.5 rounded-lg bg-[#2C1E16] hover:bg-[#1E140E] text-[11px] text-[#F7F1E5]/90 flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3 h-3" />
              <span>Keluar / Ganti Akun</span>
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
                  <span className="text-[10px] opacity-75">
                    {isOwnerAccount ? 'PIN' : 'Owner'}
                  </span>
                )}
              </button>
            );
          })}
          <div className="pt-2 border-t border-[#3E2B20] flex items-center justify-between text-xs">
            <span className="font-mono text-[#F7F1E5]/75 truncate max-w-[200px]">
              {authUserInfo.email}
            </span>
            <button
              type="button"
              onClick={handleSwitchGmailAccount}
              className="px-2.5 py-1.5 rounded-lg bg-[#3E2B20] text-[#F7F1E5] text-xs cursor-pointer"
            >
              Ganti Akun
            </button>
          </div>
        </div>
      )}

      {/* Main Content Viewport */}
      <main className="flex-1 lg:pl-64 min-w-0">
        <div className="p-4 sm:p-6 max-w-[1440px] mx-auto space-y-4">
          {realtimeError && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-center justify-between gap-2">
              <span className="truncate">{realtimeError}</span>
              <button
                type="button"
                onClick={() => setRealtimeError(null)}
                className="font-semibold underline shrink-0 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          )}

          {activeTab === 'pos' && (
            <CashierPOS
              menu={menu}
              promos={promos}
              settings={settings}
              authUser={authUserInfo}
              cashierSession={cashierSession}
              onStartSession={handleStartCashierSession}
              onClearSession={handleClearCashierSession}
              onSwitchGmailAccount={handleSwitchGmailAccount}
              onSubmitTransaction={handleSubmitTransaction}
              isSyncing={isSyncing}
              onRefreshData={() => {
                if (getSavedGasUrl()) {
                  syncFromSheets().catch(() => {});
                }
              }}
            />
          )}

          {activeTab === 'menu-promo' &&
            (isOwnerAccount && isOwnerUnlocked ? (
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
                isOwnerAccount={isOwnerAccount}
                currentEmail={authUserInfo.email}
                onUnlock={() => setIsOwnerUnlocked(true)}
              />
            ))}

          {activeTab === 'laporan' &&
            (isOwnerAccount && isOwnerUnlocked ? (
              <ReportsView
                transactions={transactions}
                isSyncing={isSyncing}
                onRefresh={async () => {
                  if (getSavedGasUrl()) {
                    await syncFromSheets().catch(() => {});
                  }
                }}
                onLockOwner={() => setIsOwnerUnlocked(false)}
              />
            ) : (
              <OwnerPinGate
                expectedPin={settings.Owner_PIN}
                sectionLabel="Rekap Laporan Penjualan"
                isOwnerAccount={isOwnerAccount}
                currentEmail={authUserInfo.email}
                onUnlock={() => setIsOwnerUnlocked(true)}
              />
            ))}

          {activeTab === 'pengaturan' &&
            (isOwnerAccount && isOwnerUnlocked ? (
              <SettingsView
                gasUrl={gasUrl}
                lastSync={lastSync}
                pendingCount={pendingCount}
                settings={settings}
                ownerEmails={ownerEmails}
                rootOwnerEmail={ROOT_OWNER_EMAIL}
                onAddOwnerEmail={handleAddOwnerEmail}
                onRemoveOwnerEmail={handleRemoveOwnerEmail}
                onSaveGasUrl={handleSaveGasUrl}
                onTestAndSync={syncFromSheets}
                onSaveSettings={handleSaveSettings}
                onLockOwner={() => setIsOwnerUnlocked(false)}
              />
            ) : (
              <OwnerPinGate
                expectedPin={settings.Owner_PIN}
                sectionLabel="Pengaturan & Koneksi Sheets"
                isOwnerAccount={isOwnerAccount}
                currentEmail={authUserInfo.email}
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
