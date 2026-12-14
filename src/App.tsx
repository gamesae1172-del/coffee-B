import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Store,
  SlidersHorizontal,
  BarChart3,
  Settings,
  Menu as MenuIcon,
  X,
  ShieldCheck,
  LogOut,
  RefreshCw,
  Bluetooth,
  Wallet,
  GraduationCap,
} from 'lucide-react';
import {
  AccountsConfig,
  AppTab,
  AuthAccountSession,
  CashierSession,
  ExpenseRecord,
  MemberItem,
  MenuItem,
  MenuStatus,
  PromoItem,
  PromoStatus,
  StoreSettings,
  TransactionRecord,
} from './types/pos';
import {
  apiAddExpense,
  apiAddTransaction,
  apiBootstrapSheets,
  apiConnectSheetsFromUrl,
  apiDeleteExpense,
  apiDeleteMember,
  apiDeleteMenu,
  apiDeletePromo,
  apiForcePullFromSheets,
  apiHydrateServerState,
  apiResetMemberPoints,
  apiSaveAccounts,
  apiSaveExpense,
  apiSaveMember,
  apiSaveMenu,
  apiSavePromo,
  apiSaveSettings,
  apiSetGasUrl,
  apiSyncOwnerUpdates,
  apiToggleMenuStatus,
  apiTogglePromoStatus,
  AuthHeadersContext,
  DevicePrinterPrefs,
  fetchServerState,
  flushOfflineQueues,
  getLastSyncTime,
  getSavedGasUrl,
  hasLocalMasterEdits,
  loadDevicePrinterPrefs,
  loadLocalExpenses,
  loadLocalMembers,
  loadLocalMenu,
  loadLocalPromo,
  loadLocalSettings,
  loadLocalTransactions,
  loadPendingExpenses,
  loadPendingTransactions,
  persistSnapshotLocally,
  saveDevicePrinterPrefs,
  saveGasUrl,
  saveLocalExpenses,
  saveLocalMembers,
  saveLocalMenu,
  saveLocalPromo,
  saveLocalSettings,
  saveLocalTransactions,
  serverSyncAll,
  ServerSnapshot,
  setHasLocalMasterEdits,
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
import { MembersManager } from './components/MembersManager';
import { ExpensesManager } from './components/ExpensesManager';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import { PrinterSettingsPanel } from './components/PrinterSettingsPanel';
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
  const [members, setMembers] = useState<MemberItem[]>(() => loadLocalMembers());
  const [expenses, setExpenses] = useState<ExpenseRecord[]>(() => loadLocalExpenses());
  const [settings, setSettings] = useState<StoreSettings>(() => loadLocalSettings());
  const [gasUrl, setGasUrl] = useState<string>(() => getSavedGasUrl());
  const [lastSync, setLastSync] = useState<string>(() => getLastSyncTime());
  const [pendingCount, setPendingCount] = useState<number>(
    () => loadPendingTransactions().length + loadPendingExpenses().length
  );

  const [pendingMasterCount, setPendingMasterCount] = useState<number>(() =>
    hasLocalMasterEdits() ? 1 : 0
  );
  const [devicePrinterPrefs, setDevicePrinterPrefs] =
    useState<DevicePrinterPrefs | null>(() => loadDevicePrinterPrefs());
  const [sidebarSyncFeedback, setSidebarSyncFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const bootstrappedRef = useRef(false);
  const lastSnapshotMetaRef = useRef<{ bootId?: string; version: number }>({
    version: 0,
  });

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
    const savedUrl = getSavedGasUrl();
    if (snap.initialized === false && (hasLocalMasterEdits() || Boolean(savedUrl))) {
      // Never overwrite local Owner edits or connected Google Sheets config with uninitialized server defaults
      if (savedUrl && !hasLocalMasterEdits() && !bootstrappedRef.current) {
        bootstrappedRef.current = true;
        apiBootstrapSheets(savedUrl)
          .then((bootSnap) => {
            if (bootSnap?.initialized) {
              applyServerSnapshot(bootSnap);
            }
          })
          .catch(() => {
            bootstrappedRef.current = false;
          });
      }
      return;
    }

    if (
      snap.serverBootId &&
      lastSnapshotMetaRef.current.bootId === snap.serverBootId &&
      snap.version < lastSnapshotMetaRef.current.version
    ) {
      return;
    }
    lastSnapshotMetaRef.current = {
      bootId: snap.serverBootId,
      version: snap.version,
    };

    persistSnapshotLocally(snap);
    setMenu(Array.isArray(snap.menu) ? snap.menu : []);
    setPromos(Array.isArray(snap.promo) ? snap.promo : []);
    setTransactions(Array.isArray(snap.transaksi) ? snap.transaksi : []);
    if (Array.isArray(snap.members)) {
      setMembers(snap.members);
    }
    if (Array.isArray(snap.pengeluaran)) {
      setExpenses(snap.pengeluaran);
    }
    if (snap.pengaturan) {
      setSettings(snap.pengaturan);
    }
    setGasUrl(snap.gasUrl || '');
    if (snap.lastSync) {
      setLastSync(snap.lastSync);
    }
    setPendingCount(loadPendingTransactions().length + loadPendingExpenses().length);
    const serverPending =
      typeof snap.pendingMasterSyncCount === 'number' ? snap.pendingMasterSyncCount : 0;
    setPendingMasterCount(
      serverPending > 0 ? serverPending : hasLocalMasterEdits() ? 1 : 0
    );
  }, []);

  const refreshFromServer = useCallback(async () => {
    try {
      await flushOfflineQueues();
      const snap = await fetchServerState(true);
      applyServerSnapshot(snap);
      setStreamConnected(true);
    } catch {
      setStreamConnected(false);
    }
  }, [applyServerSnapshot]);

  // Real-time SSE sync across all connected devices & the 3 accounts
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const gasParam = params.get('gas')?.trim() || '';
    if (gasParam) {
      params.delete('gas');
      const cleanQuery = params.toString();
      const cleanUrl = `${window.location.pathname}${cleanQuery ? `?${cleanQuery}` : ''}${window.location.hash}`;
      window.history.replaceState({}, '', cleanUrl);
      setIsSyncing(true);
      apiConnectSheetsFromUrl(gasParam)
        .then((snap) => {
          applyServerSnapshot(snap);
        })
        .catch(() => {})
        .finally(() => {
          setIsSyncing(false);
        });
    }

    const unsubscribeStream = subscribeServerStream(
      applyServerSnapshot,
      (connected) => setStreamConnected(connected)
    );
    if (!gasParam) {
      refreshFromServer();
    }

    const unsubscribeCrossTab = subscribeCrossTabSync(() => {
      setMenu(loadLocalMenu());
      setPromos(loadLocalPromo());
      setTransactions(loadLocalTransactions());
      setMembers(loadLocalMembers());
      setExpenses(loadLocalExpenses());
      setSettings(loadLocalSettings());
      setGasUrl(getSavedGasUrl());
      setLastSync(getLastSyncTime());
      setPendingCount(loadPendingTransactions().length + loadPendingExpenses().length);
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
    const isUninitializedProtected =
      (!snap || snap.initialized === false) &&
      (hasLocalMasterEdits() || Boolean(getSavedGasUrl()));

    if (snap && !isUninitializedProtected) {
      applyServerSnapshot(snap);
    } else if (isUninitializedProtected && session.accountId === 'owner') {
      apiHydrateServerState({ accountSession: session })
        .then((hydratedSnap) => {
          if (hydratedSnap) {
            applyServerSnapshot(hydratedSnap);
          }
        })
        .catch(() => {});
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

  const handleOwnerSyncUpdates = useCallback(async () => {
    setIsSyncing(true);
    setSidebarSyncFeedback(null);
    try {
      const res = await apiSyncOwnerUpdates({ accountSession, ownerPinOverride });
      applyServerSnapshot(res.snapshot);
      setSidebarSyncFeedback(
        res.synced
          ? {
              type: 'ok',
              text: 'Tersinkron ke Google Sheets & semua perangkat',
            }
          : {
              type: 'err',
              text: 'URL Google Sheets belum terhubung. Atur di menu Pengaturan agar HP ikut terupdate.',
            }
      );
      setTimeout(() => setSidebarSyncFeedback(null), 5000);
      return { synced: res.synced };
    } catch (err) {
      setSidebarSyncFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal sinkronisasi',
      });
      setTimeout(() => setSidebarSyncFeedback(null), 5000);
      throw err;
    } finally {
      setIsSyncing(false);
    }
  }, [accountSession, ownerPinOverride, applyServerSnapshot]);

  const handleManualRefreshState = useCallback(async () => {
    setIsSyncing(true);
    try {
      await flushOfflineQueues().catch(() => 0);
      const snap = await fetchServerState(true);
      applyServerSnapshot(snap);
      setStreamConnected(true);
    } finally {
      setIsSyncing(false);
    }
  }, [applyServerSnapshot]);

  const handleConnectSheets = useCallback(
    async (urlToConnect: string) => {
      setIsSyncing(true);
      try {
        const snap = await apiConnectSheetsFromUrl(urlToConnect);
        applyServerSnapshot(snap);
      } finally {
        setIsSyncing(false);
      }
    },
    [applyServerSnapshot]
  );

  const handleForcePullFromSheets = useCallback(
    async (urlToPull: string) => {
      setIsSyncing(true);
      try {
        const res = await apiForcePullFromSheets(urlToPull, {
          accountSession,
          ownerPinOverride,
        });
        applyServerSnapshot(res.snapshot);
        return {
          syncedPendingCount: res.syncedPendingCount,
          menuCount: res.snapshot.menu.length,
          promoCount: res.snapshot.promo.length,
          txCount: res.snapshot.transaksi.length,
        };
      } finally {
        setIsSyncing(false);
      }
    },
    [accountSession, ownerPinOverride, applyServerSnapshot]
  );

  const effectiveSettings = useMemo<StoreSettings>(() => {
    if (!devicePrinterPrefs) return settings;
    return {
      ...settings,
      Lebar_Kertas: devicePrinterPrefs.paperWidth,
      Auto_Print_Bluetooth: devicePrinterPrefs.autoPrint,
    };
  }, [settings, devicePrinterPrefs]);

  // Cashier Transaction Submission (Add-Only + real-time broadcast + Google Sheets + optional Auto Bluetooth Print)
  const handleSubmitTransaction = async (
    tx: TransactionRecord
  ): Promise<{ synced: boolean; syncError?: string; updatedMember?: MemberItem | null }> => {
    const res = await apiAddTransaction(tx);
    let resolvedMember: MemberItem | null = res.member ?? null;

    if (res.data) {
      applyServerSnapshot(res.data);
      if (!resolvedMember && tx.Tipe_Pelanggan === 'Member' && Array.isArray(res.data.members)) {
        const targetIdLower = String(tx.ID_Member || '').trim().toLowerCase();
        const targetNameLower = String(tx.Nama_Member || '').trim().toLowerCase();
        resolvedMember =
          res.data.members.find(
            (m) =>
              (targetIdLower && m.ID_Member.trim().toLowerCase() === targetIdLower) ||
              (targetNameLower &&
                targetNameLower !== '-' &&
                m.Nama_Guru.trim().toLowerCase() === targetNameLower)
          ) || null;
      }
    } else {
      const nextTx: TransactionRecord = { ...tx, syncPending: !res.synced };
      const updated = [nextTx, ...transactions];
      setTransactions(updated);
      saveLocalTransactions(updated);
      if (tx.Tipe_Pelanggan === 'Member') {
        const targetIdLower = String(tx.ID_Member || '').trim().toLowerCase();
        const targetNameLower = String(tx.Nama_Member || '').trim().toLowerCase();
        const claimed = Boolean(tx.Catatan_Reward && tx.Catatan_Reward.trim() !== '');
        const paidCups = Math.max(0, Number(tx.Jumlah_Cup_Member) || 0);
        const updatedMembers = members.map((m) => {
          const matchId = targetIdLower && m.ID_Member.trim().toLowerCase() === targetIdLower;
          const matchName =
            targetNameLower &&
            targetNameLower !== '-' &&
            m.Nama_Guru.trim().toLowerCase() === targetNameLower;
          if (!matchId && !matchName) return m;
          const nextCups = Math.max(0, (m.Akumulasi_Cup || 0) + paidCups - (claimed ? 10 : 0));
          const nextObj: MemberItem = {
            ...m,
            Akumulasi_Cup: nextCups,
            Total_Reward_Diklaim: (m.Total_Reward_Diklaim || 0) + (claimed ? 1 : 0),
            Total_Transaksi: (m.Total_Transaksi || 0) + 1,
            Total_Cup_Terbeli: (m.Total_Cup_Terbeli || 0) + paidCups,
            Total_Belanja:
              (m.Total_Belanja || 0) + Math.max(0, Math.round(Number(tx.Total_Akhir || 0))),
            Total_Diskon_Member:
              (m.Total_Diskon_Member || 0) +
              Math.max(0, Math.round(Number(tx.Total_Potongan_Member || 0))),
            Terakhir_Beli: `${tx.Tanggal} ${tx.Jam}`.trim() || m.Terakhir_Beli || '',
          };
          resolvedMember = nextObj;
          return nextObj;
        });
        setMembers(updatedMembers);
        saveLocalMembers(updatedMembers);
      }
      setPendingCount(loadPendingTransactions().length + loadPendingExpenses().length);
    }

    const finalTx: TransactionRecord = res.transaction
      ? {
          ...tx,
          ...res.transaction,
          itemsSnapshot: tx.itemsSnapshot,
          promoDiscountAmount: tx.promoDiscountAmount,
          manualDiscountAmount: tx.manualDiscountAmount,
          syncPending: !res.synced,
        }
      : { ...tx, syncPending: !res.synced };
    setReceiptTransaction(finalTx);

    if (effectiveSettings.Auto_Print_Bluetooth && bt.connected) {
      printReceiptViaBluetooth(finalTx, effectiveSettings).catch(() => {});
    }

    return {
      synced: res.synced,
      syncError: res.syncError,
      updatedMember: resolvedMember,
    };
  };

  // Member Guru Actions (Owner Only)
  const handleSaveMember = async (item: MemberItem) => {
    setHasLocalMasterEdits(true);
    const targetIdLower = item.ID_Member.trim().toLowerCase();
    const updated = members.some((m) => m.ID_Member.trim().toLowerCase() === targetIdLower)
      ? members.map((m) => (m.ID_Member.trim().toLowerCase() === targetIdLower ? item : m))
      : [...members, item];
    setMembers(updated);
    saveLocalMembers(updated);
    const res = await apiSaveMember(item, authHeadersContext);
    if (res.data) {
      applyServerSnapshot(res.data);
    } else if (!res.synced) {
      setPendingMasterCount((c) => Math.max(1, c));
    }
    return { synced: res.synced, syncError: res.syncError };
  };

  const handleDeleteMember = async (id: string) => {
    setHasLocalMasterEdits(true);
    const targetId = id.trim();
    const updated = members.filter(
      (m) => m.ID_Member.trim().toLowerCase() !== targetId.toLowerCase()
    );
    setMembers(updated);
    saveLocalMembers(updated);
    const res = await apiDeleteMember(targetId, authHeadersContext);
    if (res.data) {
      applyServerSnapshot(res.data);
    } else if (!res.synced) {
      setPendingMasterCount((c) => Math.max(1, c));
    }
    return { synced: res.synced, syncError: res.syncError };
  };

  const handleResetMemberPoints = async (
    id: string,
    akumulasiCup: number,
    totalReward?: number
  ) => {
    setHasLocalMasterEdits(true);
    const targetIdLower = id.trim().toLowerCase();
    const updated = members.map((m) => {
      if (m.ID_Member.trim().toLowerCase() !== targetIdLower) return m;
      return {
        ...m,
        Akumulasi_Cup: Math.max(0, akumulasiCup),
        Total_Reward_Diklaim:
          totalReward !== undefined ? Math.max(0, totalReward) : m.Total_Reward_Diklaim,
      };
    });
    setMembers(updated);
    saveLocalMembers(updated);
    const res = await apiResetMemberPoints(id, akumulasiCup, totalReward, authHeadersContext);
    if (res.data) {
      applyServerSnapshot(res.data);
    } else if (!res.synced) {
      setPendingMasterCount((c) => Math.max(1, c));
    }
    return { synced: res.synced, syncError: res.syncError };
  };

  // Expense (Uang Keluar) Actions
  const handleAddExpense = async (expense: ExpenseRecord) => {
    const res = await apiAddExpense(expense, authHeadersContext);
    if (res.data) {
      applyServerSnapshot(res.data);
    } else {
      const nextExp: ExpenseRecord = { ...expense, syncPending: !res.synced };
      const updated = [nextExp, ...expenses];
      setExpenses(updated);
      saveLocalExpenses(updated);
      setPendingCount(loadPendingTransactions().length + loadPendingExpenses().length);
    }
    return { synced: res.synced };
  };

  const handleSaveExpense = async (expense: ExpenseRecord) => {
    setHasLocalMasterEdits(true);
    const updated = expenses.some((e) => e.ID_Pengeluaran === expense.ID_Pengeluaran)
      ? expenses.map((e) => (e.ID_Pengeluaran === expense.ID_Pengeluaran ? expense : e))
      : [expense, ...expenses];
    setExpenses(updated);
    saveLocalExpenses(updated);
    const res = await apiSaveExpense(expense, authHeadersContext);
    if (res.data) {
      applyServerSnapshot(res.data);
    } else if (!res.synced) {
      setPendingMasterCount((c) => Math.max(1, c));
    }
    return { synced: res.synced };
  };

  const handleDeleteExpense = async (id: string) => {
    setHasLocalMasterEdits(true);
    const updated = expenses.filter((e) => e.ID_Pengeluaran !== id);
    setExpenses(updated);
    saveLocalExpenses(updated);
    const res = await apiDeleteExpense(id, authHeadersContext);
    if (res.data) {
      applyServerSnapshot(res.data);
    } else if (!res.synced) {
      setPendingMasterCount((c) => Math.max(1, c));
    }
    return { synced: res.synced };
  };

  const handleSaveModalAwalLaci = async (amount: number) => {
    return handleSaveSettings({
      ...settings,
      Modal_Awal_Laci: Math.max(0, Math.round(amount)),
    });
  };

  // Menu Actions
  const handleSaveMenu = async (item: MenuItem) => {
    const prevMenu = menu;
    const prevHasEdits = hasLocalMasterEdits();
    const targetId = item.ID_Menu.trim();
    setHasLocalMasterEdits(true);
    const updated = menu.some((m) => m.ID_Menu.trim() === targetId)
      ? menu.map((m) => (m.ID_Menu.trim() === targetId ? item : m))
      : [...menu, item];
    setMenu(updated);
    saveLocalMenu(updated);
    try {
      const res = await apiSaveMenu(item, authHeadersContext);
      if (res.data) {
        applyServerSnapshot(res.data);
      } else if (!res.synced) {
        setPendingMasterCount((c) => Math.max(1, c));
      }
      return { synced: res.synced, syncError: res.syncError };
    } catch (err) {
      setMenu(prevMenu);
      saveLocalMenu(prevMenu);
      setHasLocalMasterEdits(prevHasEdits);
      throw err;
    }
  };

  const handleToggleMenuStatus = async (id: string, nextStatus: MenuStatus) => {
    const prevMenu = menu;
    const prevHasEdits = hasLocalMasterEdits();
    const targetId = id.trim();
    setHasLocalMasterEdits(true);
    const updated = menu.map((m) =>
      m.ID_Menu.trim() === targetId ? { ...m, Status_Aktif: nextStatus } : m
    );
    setMenu(updated);
    saveLocalMenu(updated);
    try {
      const res = await apiToggleMenuStatus(targetId, nextStatus, authHeadersContext);
      if (res.data) {
        applyServerSnapshot(res.data);
      } else if (!res.synced) {
        setPendingMasterCount((c) => Math.max(1, c));
      }
      return { synced: res.synced, syncError: res.syncError };
    } catch (err) {
      setMenu(prevMenu);
      saveLocalMenu(prevMenu);
      setHasLocalMasterEdits(prevHasEdits);
      throw err;
    }
  };

  const handleDeleteMenu = async (id: string) => {
    const prevMenu = menu;
    const prevHasEdits = hasLocalMasterEdits();
    const targetId = id.trim();
    setHasLocalMasterEdits(true);
    const updated = menu.filter((m) => m.ID_Menu.trim() !== targetId);
    setMenu(updated);
    saveLocalMenu(updated);
    try {
      const res = await apiDeleteMenu(targetId, authHeadersContext);
      if (res.data) {
        applyServerSnapshot(res.data);
      } else if (!res.synced) {
        setPendingMasterCount((c) => Math.max(1, c));
      }
      return { synced: res.synced, syncError: res.syncError };
    } catch (err) {
      setMenu(prevMenu);
      saveLocalMenu(prevMenu);
      setHasLocalMasterEdits(prevHasEdits);
      throw err;
    }
  };

  // Promo Actions
  const handleSavePromo = async (item: PromoItem) => {
    const prevPromos = promos;
    const prevHasEdits = hasLocalMasterEdits();
    const targetId = item.ID_Promo.trim();
    setHasLocalMasterEdits(true);
    const updated = promos.some((p) => p.ID_Promo.trim() === targetId)
      ? promos.map((p) => (p.ID_Promo.trim() === targetId ? item : p))
      : [...promos, item];
    setPromos(updated);
    saveLocalPromo(updated);
    try {
      const res = await apiSavePromo(item, authHeadersContext);
      if (res.data) {
        applyServerSnapshot(res.data);
      } else if (!res.synced) {
        setPendingMasterCount((c) => Math.max(1, c));
      }
      return { synced: res.synced, syncError: res.syncError };
    } catch (err) {
      setPromos(prevPromos);
      saveLocalPromo(prevPromos);
      setHasLocalMasterEdits(prevHasEdits);
      throw err;
    }
  };

  const handleTogglePromoStatus = async (id: string, nextStatus: PromoStatus) => {
    const prevPromos = promos;
    const prevHasEdits = hasLocalMasterEdits();
    const targetId = id.trim();
    setHasLocalMasterEdits(true);
    const updated = promos.map((p) =>
      p.ID_Promo.trim() === targetId ? { ...p, Status_Aktif: nextStatus } : p
    );
    setPromos(updated);
    saveLocalPromo(updated);
    try {
      const res = await apiTogglePromoStatus(targetId, nextStatus, authHeadersContext);
      if (res.data) {
        applyServerSnapshot(res.data);
      } else if (!res.synced) {
        setPendingMasterCount((c) => Math.max(1, c));
      }
      return { synced: res.synced, syncError: res.syncError };
    } catch (err) {
      setPromos(prevPromos);
      saveLocalPromo(prevPromos);
      setHasLocalMasterEdits(prevHasEdits);
      throw err;
    }
  };

  const handleDeletePromo = async (id: string) => {
    const prevPromos = promos;
    const prevHasEdits = hasLocalMasterEdits();
    const targetId = id.trim();
    setHasLocalMasterEdits(true);
    const updated = promos.filter((p) => p.ID_Promo.trim() !== targetId);
    setPromos(updated);
    saveLocalPromo(updated);
    try {
      const res = await apiDeletePromo(targetId, authHeadersContext);
      if (res.data) {
        applyServerSnapshot(res.data);
      } else if (!res.synced) {
        setPendingMasterCount((c) => Math.max(1, c));
      }
      return { synced: res.synced, syncError: res.syncError };
    } catch (err) {
      setPromos(prevPromos);
      saveLocalPromo(prevPromos);
      setHasLocalMasterEdits(prevHasEdits);
      throw err;
    }
  };

  // Settings & Hak Akses Actions
  const handleSaveGasUrl = (url: string) => {
    const cleaned = url.trim();
    saveGasUrl(cleaned);
    setGasUrl(cleaned);
    if (canSettings) {
      apiSetGasUrl(cleaned, authHeadersContext)
        .then((res) => {
          if (res.data) applyServerSnapshot(res.data);
        })
        .catch(() => {});
    }
  };

  const handleSaveSettings = async (nextSettings: StoreSettings) => {
    setHasLocalMasterEdits(true);
    setSettings(nextSettings);
    saveLocalSettings(nextSettings);
    const res = await apiSaveSettings(nextSettings, authHeadersContext);
    if (res.data) {
      applyServerSnapshot(res.data);
    } else if (!res.synced) {
      setPendingMasterCount((c) => Math.max(1, c));
    }
    if (isOwnerAccount && nextSettings.Owner_PIN && accountSession) {
      setAccountSession({ ...accountSession, pin: nextSettings.Owner_PIN });
    } else if (ownerPinOverride && nextSettings.Owner_PIN) {
      setOwnerPinOverride(nextSettings.Owner_PIN);
    }
    return { synced: res.synced };
  };

  const handleSavePrinterPrefs = async (
    nextWidth: '58mm' | '80mm',
    nextAutoPrint: boolean
  ) => {
    const prefs: DevicePrinterPrefs = {
      paperWidth: nextWidth,
      autoPrint: nextAutoPrint,
    };
    setDevicePrinterPrefs(prefs);
    saveDevicePrinterPrefs(prefs);
    if (canSettings) {
      try {
        await handleSaveSettings({
          ...settings,
          Lebar_Kertas: nextWidth,
          Auto_Print_Bluetooth: nextAutoPrint,
        });
      } catch {
        // Device printer prefs are already saved locally
      }
    }
  };

  const handleSaveAccounts = async (nextAccounts: AccountsConfig) => {
    setHasLocalMasterEdits(true);
    const nextSettings: StoreSettings = {
      ...settings,
      Owner_PIN: nextAccounts.owner.pin,
      accounts: nextAccounts,
    };
    setSettings(nextSettings);
    saveLocalSettings(nextSettings);
    const res = await apiSaveAccounts(nextAccounts, authHeadersContext);
    if (res.data) {
      applyServerSnapshot(res.data);
    } else if (!res.synced) {
      setPendingMasterCount((c) => Math.max(1, c));
    }
    if (isOwnerAccount && accountSession) {
      setAccountSession({ ...accountSession, pin: nextAccounts.owner.pin });
    } else if (ownerPinOverride) {
      setOwnerPinOverride(nextAccounts.owner.pin);
    }
    return { synced: res.synced };
  };

  const handleLockOwner = () => {
    if (ownerPinOverride) {
      setOwnerPinOverride('');
    } else {
      handleLogoutAccount();
    }
  };

  const defaultExpenseRecorder = useMemo(() => {
    if (hasOwnerElevation) return 'Owner';
    if (cashierSession) {
      const shortShift = cashierSession.shift.split(' (')[0];
      return `Kasir - ${shortShift} (${cashierSession.cashierName})`;
    }
    return `Kasir (${activeAccountProfile?.nama || 'Kasir'})`;
  }, [hasOwnerElevation, cashierSession, activeAccountProfile?.nama]);

  if (!accountSession || !activeAccountProfile) {
    return (
      <AccountLoginGate
        settings={settings}
        gasUrl={gasUrl}
        lastSync={lastSync}
        isSyncing={isSyncing}
        onRefreshState={handleManualRefreshState}
        onConnectSheets={handleConnectSheets}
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
      id: 'uang-keluar',
      label: 'Uang Keluar',
      unlocked: true,
      Icon: Wallet,
    },
    {
      id: 'printer',
      label: 'Printer Bluetooth',
      unlocked: true,
      Icon: Bluetooth,
    },
    {
      id: 'menu-promo',
      label: 'Kelola Menu & Promo',
      unlocked: canMenuPromo,
      Icon: SlidersHorizontal,
    },
    {
      id: 'member',
      label: 'Data Member Guru',
      unlocked: true,
      Icon: GraduationCap,
    },
    { id: 'laporan', label: 'Laporan', unlocked: canReports, Icon: BarChart3 },
    {
      id: 'pengaturan',
      label: 'Pengaturan Toko & Struk',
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
          {(canMenuPromo || canSettings || hasOwnerElevation) && (
            <div className="space-y-1">
              <button
                type="button"
                onClick={() => {
                  handleOwnerSyncUpdates().catch(() => {});
                }}
                disabled={isSyncing}
                className="w-full py-2.5 px-3 rounded-xl bg-[#B07D4F] hover:bg-[#94653B] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 shrink-0 ${isSyncing ? 'animate-spin' : ''}`}
                />
                <span className="truncate">
                  {pendingMasterCount > 0
                    ? `Sinkronkan (${pendingMasterCount})`
                    : 'Sinkronkan Semua Akun'}
                </span>
              </button>
              {sidebarSyncFeedback && (
                <p
                  className={`text-[11px] leading-snug px-1 ${
                    sidebarSyncFeedback.type === 'ok'
                      ? 'text-emerald-300'
                      : 'text-amber-300'
                  }`}
                >
                  {sidebarSyncFeedback.text}
                </p>
              )}
            </div>
          )}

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
          {(canMenuPromo || canSettings || hasOwnerElevation) && (
            <button
              type="button"
              onClick={() => {
                handleOwnerSyncUpdates().catch(() => {});
              }}
              disabled={isSyncing}
              className="w-full py-2.5 px-3 rounded-xl bg-[#B07D4F] hover:bg-[#94653B] text-white text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 shrink-0 ${isSyncing ? 'animate-spin' : ''}`}
              />
              <span>
                {pendingMasterCount > 0
                  ? `Sinkronkan Perubahan Owner (${pendingMasterCount})`
                  : 'Sinkronkan Semua Akun'}
              </span>
            </button>
          )}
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
              members={members}
              settings={effectiveSettings}
              defaultCashierName={activeAccountProfile.nama}
              allowManualDiscount={canManualDiscount}
              gasConnected={Boolean(gasUrl)}
              cashierSession={cashierSession}
              onStartSession={handleStartCashierSession}
              onClearSession={handleClearCashierSession}
              onSubmitTransaction={handleSubmitTransaction}
              isSyncing={isSyncing}
              onRefreshData={() => {
                syncWithSheets().catch(() => {});
              }}
              onOpenPrinterSettings={() => setActiveTab('printer')}
              onOpenExpenses={() => setActiveTab('uang-keluar')}
              onOpenMembers={() => setActiveTab('member')}
            />
          )}

          {activeTab === 'uang-keluar' && (
            <ExpensesManager
              expenses={expenses}
              transactions={transactions}
              modalAwalLaci={settings.Modal_Awal_Laci || 0}
              isOwner={hasOwnerElevation}
              defaultRecorderLabel={defaultExpenseRecorder}
              isSyncing={isSyncing}
              onRefresh={async () => {
                await syncWithSheets().catch(() => {});
              }}
              onAddExpense={handleAddExpense}
              onSaveExpense={hasOwnerElevation ? handleSaveExpense : undefined}
              onDeleteExpense={hasOwnerElevation ? handleDeleteExpense : undefined}
              onSaveModalAwalLaci={hasOwnerElevation ? handleSaveModalAwalLaci : undefined}
              onLockOwner={hasOwnerElevation ? handleLockOwner : undefined}
            />
          )}

          {activeTab === 'printer' && (
            <div className="space-y-5 max-w-4xl">
              <div className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h1 className="font-display text-2xl font-bold text-[#2C1E16]">
                    Pengaturan Printer Bluetooth
                  </h1>
                  <p className="text-sm text-[#6E5647] mt-0.5">
                    Dapat diakses langsung oleh setiap akun ({activeAccountProfile.label}) tanpa memerlukan PIN Owner.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveTab('pos')}
                  className="px-4 py-2 rounded-xl bg-[#2C1E16] hover:bg-[#3E2B20] text-[#F7F1E5] text-xs font-semibold cursor-pointer"
                >
                  Kembali ke Kasir
                </button>
              </div>

              <PrinterSettingsPanel
                settings={effectiveSettings}
                onSavePrinterPrefs={handleSavePrinterPrefs}
              />
            </div>
          )}

          {activeTab === 'menu-promo' &&
            (canMenuPromo ? (
              <MenuPromoManager
                menu={menu}
                promos={promos}
                isSyncing={isSyncing}
                pendingMasterCount={pendingMasterCount}
                onSyncAll={handleOwnerSyncUpdates}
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
                sectionLabel="Kelola Menu, HPP, Harga Member & Promo"
                onUnlock={(pin) => setOwnerPinOverride(pin)}
              />
            ))}

          {activeTab === 'member' && (
            <MembersManager
              members={members}
              transactions={transactions}
              canManageMembers={hasOwnerElevation}
              isSyncing={isSyncing}
              pendingMasterCount={pendingMasterCount}
              onSyncAll={hasOwnerElevation ? handleOwnerSyncUpdates : undefined}
              onRefresh={async () => {
                await syncWithSheets().catch(() => {});
              }}
              onSaveMember={handleSaveMember}
              onDeleteMember={handleDeleteMember}
              onResetMemberPoints={handleResetMemberPoints}
              onLockOwner={hasOwnerElevation ? handleLockOwner : undefined}
            />
          )}

          {activeTab === 'laporan' &&
            (canReports ? (
              <ReportsView
                transactions={transactions}
                expenses={expenses}
                menu={menu}
                modalAwalLaci={settings.Modal_Awal_Laci || 0}
                hasOwnerElevation={hasOwnerElevation}
                isSyncing={isSyncing}
                onRefresh={async () => {
                  await syncWithSheets().catch(() => {});
                }}
                onLockOwner={handleLockOwner}
              />
            ) : (
              <OwnerPinGate
                expectedPin={settings.Owner_PIN}
                sectionLabel="Rekap Laporan Penjualan & Margin"
                onUnlock={(pin) => setOwnerPinOverride(pin)}
              />
            ))}

          {activeTab === 'pengaturan' &&
            (canSettings ? (
              <SettingsView
                gasUrl={gasUrl}
                lastSync={lastSync}
                pendingCount={pendingCount}
                pendingMasterCount={pendingMasterCount}
                settings={effectiveSettings}
                isOwnerAccount={hasOwnerElevation}
                onSaveGasUrl={handleSaveGasUrl}
                onTestAndSync={syncWithSheets}
                onForcePullFromSheets={handleForcePullFromSheets}
                onSaveSettings={handleSaveSettings}
                onSavePrinterPrefs={handleSavePrinterPrefs}
                onLockOwner={handleLockOwner}
              />
            ) : (
              <OwnerPinGate
                expectedPin={settings.Owner_PIN}
                sectionLabel="Pengaturan Toko, Struk & Sheets"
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
        settings={effectiveSettings}
        canEditReceipt={canEditReceipt}
        onClose={() => setReceiptTransaction(null)}
      />

      {/* Offline Status Toast */}
      <OfflineIndicator />
    </div>
  );
}
