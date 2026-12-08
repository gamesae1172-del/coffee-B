import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Minus,
  Trash2,
  UserCheck,
  Clock,
  Coffee,
  UtensilsCrossed,
  ShoppingBag,
  Tag,
  Banknote,
  QrCode,
  Building2,
  Printer,
  StickyNote,
  RefreshCw,
  LogOut,
  Mail,
} from 'lucide-react';
import {
  CartItem,
  CashierSession,
  DINE_IN_TABLES,
  MenuCategory,
  MenuItem,
  OrderType,
  PaymentMethod,
  PromoItem,
  SHIFTS,
  ShiftName,
  StoreSettings,
  TransactionRecord,
} from '../types/pos';
import {
  calculatePromoDiscount,
  formatRupiah,
  generateInvoiceNumber,
  getSuggestedShift,
  getWIBDateParts,
} from '../utils/formatters';

interface AuthUserInfo {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
}

interface CashierPOSProps {
  menu: MenuItem[];
  promos: PromoItem[];
  settings: StoreSettings;
  authUser: AuthUserInfo;
  cashierSession: CashierSession | null;
  onStartSession: (session: CashierSession) => void;
  onClearSession: () => void;
  onSwitchGmailAccount: () => void;
  onSubmitTransaction: (tx: TransactionRecord) => Promise<void>;
  isSyncing: boolean;
  onRefreshData: () => void;
}

const QUICK_NOTES = ['Less Ice', 'No Ice', 'Less Sugar', 'Normal Sugar', 'Hot'];
const QUICK_CASH = [20000, 50000, 100000];

export const CashierPOS: React.FC<CashierPOSProps> = ({
  menu,
  promos,
  authUser,
  cashierSession,
  onStartSession,
  onClearSession,
  onSwitchGmailAccount,
  onSubmitTransaction,
  isSyncing,
  onRefreshData,
}) => {
  // Shift login form state
  const [shiftInput, setShiftInput] = useState<ShiftName>(() => getSuggestedShift());
  const [cashierNameInput, setCashierNameInput] = useState(
    () => authUser.displayName || authUser.email.split('@')[0] || ''
  );
  const [sessionError, setSessionError] = useState('');

  useEffect(() => {
    setCashierNameInput(authUser.displayName || authUser.email.split('@')[0] || '');
  }, [authUser.uid, authUser.displayName, authUser.email]);

  // Catalog filter state
  const [selectedCategory, setSelectedCategory] = useState<'Semua' | MenuCategory>('Semua');
  const [searchQuery, setSearchQuery] = useState('');

  // Order & Cart state
  const [orderType, setOrderType] = useState<OrderType>('Dine-In');
  const [selectedTable, setSelectedTable] = useState<string>(DINE_IN_TABLES[0]);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [expandedNoteKey, setExpandedNoteKey] = useState<string | null>(null);

  // Discount & Payment state
  const [selectedPromoId, setSelectedPromoId] = useState<string>('');
  const [manualDiscountInput, setManualDiscountInput] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Tunai');
  const [cashPaidInput, setCashPaidInput] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [cartSyncNotice, setCartSyncNotice] = useState('');

  const activePromos = useMemo(
    () => promos.filter((p) => p.Status_Aktif === 'Aktif'),
    [promos]
  );

  const selectedPromo = useMemo(
    () => activePromos.find((p) => p.ID_Promo === selectedPromoId) || null,
    [activePromos, selectedPromoId]
  );

  // Reconcile cart items and selected promo whenever live menu/promos update
  useEffect(() => {
    const menuMap = new Map<string, MenuItem>(menu.map((m) => [m.ID_Menu, m]));
    setCart((prev) => {
      if (prev.length === 0) return prev;
      const removedNames: string[] = [];
      let changed = false;
      const nextCart: CartItem[] = [];

      for (const item of prev) {
        const live = menuMap.get(item.menu.ID_Menu);
        if (!live || live.Status_Aktif === 'Habis') {
          removedNames.push(item.menu.Nama_Menu);
          changed = true;
          continue;
        }
        if (
          live.Nama_Menu !== item.menu.Nama_Menu ||
          live.Harga !== item.menu.Harga ||
          live.Kategori !== item.menu.Kategori
        ) {
          changed = true;
          nextCart.push({ ...item, menu: live });
        } else {
          nextCart.push(item);
        }
      }

      if (removedNames.length > 0) {
        setCartSyncNotice(
          `Menu ${removedNames.join(', ')} dihapus atau habis oleh Owner dan otomatis dikeluarkan dari keranjang.`
        );
      }

      return changed ? nextCart : prev;
    });
  }, [menu]);

  useEffect(() => {
    if (selectedPromoId && !activePromos.some((p) => p.ID_Promo === selectedPromoId)) {
      setSelectedPromoId('');
    }
  }, [activePromos, selectedPromoId]);

  const filteredMenu = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menu.filter((item) => {
      const matchCategory = selectedCategory === 'Semua' || item.Kategori === selectedCategory;
      const matchQuery = !q || item.Nama_Menu.toLowerCase().includes(q);
      return matchCategory && matchQuery;
    });
  }, [menu, selectedCategory, searchQuery]);

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.menu.Harga * item.qty, 0),
    [cart]
  );

  const totalQty = useMemo(
    () => cart.reduce((sum, item) => sum + item.qty, 0),
    [cart]
  );

  const promoDiscount = useMemo(
    () => calculatePromoDiscount(subtotal, selectedPromo),
    [subtotal, selectedPromo]
  );

  const manualDiscount = useMemo(() => {
    const num = Number(manualDiscountInput.replace(/\D/g, '')) || 0;
    return Math.min(Math.max(0, subtotal - promoDiscount), num);
  }, [manualDiscountInput, subtotal, promoDiscount]);

  const totalDiscount = promoDiscount + manualDiscount;
  const totalAkhir = Math.max(0, subtotal - totalDiscount);

  const cashPaidNumber = useMemo(() => {
    if (paymentMethod !== 'Tunai') return totalAkhir;
    return Number(cashPaidInput.replace(/\D/g, '')) || 0;
  }, [paymentMethod, cashPaidInput, totalAkhir]);

  const kembalian = paymentMethod === 'Tunai' ? Math.max(0, cashPaidNumber - totalAkhir) : 0;

  const handleStartSession = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = cashierNameInput.trim();
    if (!trimmed) {
      setSessionError('Masukkan nama kasir terlebih dahulu sebelum bertugas.');
      return;
    }
    setSessionError('');
    onStartSession({
      uid: authUser.uid,
      email: authUser.email,
      photoURL: authUser.photoURL,
      cashierName: trimmed,
      shift: shiftInput,
      startedAt: new Date().toISOString(),
    });
  };

  const handleAddToCart = (item: MenuItem) => {
    if (item.Status_Aktif === 'Habis') return;
    setCheckoutError('');

    setCart((prev) => {
      const existingIdx = prev.findIndex(
        (c) => c.menu.ID_Menu === item.ID_Menu && c.note === ''
      );
      if (existingIdx >= 0) {
        const updated = [...prev];
        updated[existingIdx] = {
          ...updated[existingIdx],
          qty: updated[existingIdx].qty + 1,
        };
        return updated;
      }
      return [
        ...prev,
        {
          cartKey: `${item.ID_Menu}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          menu: item,
          qty: 1,
          note: '',
        },
      ];
    });
  };

  const handleUpdateQty = (cartKey: string, delta: number) => {
    setCheckoutError('');
    setCart((prev) =>
      prev
        .map((c) => (c.cartKey === cartKey ? { ...c, qty: c.qty + delta } : c))
        .filter((c) => c.qty > 0)
    );
  };

  const handleUpdateNote = (cartKey: string, note: string) => {
    setCart((prev) =>
      prev.map((c) => (c.cartKey === cartKey ? { ...c, note } : c))
    );
  };

  const handleToggleQuickNote = (cartKey: string, quickTag: string) => {
    setCart((prev) =>
      prev.map((c) => {
        if (c.cartKey !== cartKey) return c;
        const currentTags = c.note
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean);
        const exists = currentTags.includes(quickTag);
        const nextTags = exists
          ? currentTags.filter((t) => t !== quickTag)
          : [...currentTags, quickTag];
        return { ...c, note: nextTags.join(', ') };
      })
    );
  };

  const handleRemoveCartItem = (cartKey: string) => {
    setCart((prev) => prev.filter((c) => c.cartKey !== cartKey));
  };

  const handleCheckout = async () => {
    if (!cashierSession) return;
    if (cart.length === 0) {
      setCheckoutError('Keranjang masih kosong. Pilih menu terlebih dahulu.');
      return;
    }
    if (paymentMethod === 'Tunai' && cashPaidNumber < totalAkhir) {
      setCheckoutError('Uang bayar tunai kurang dari total pembayaran.');
      return;
    }

    setCheckoutError('');
    setIsSubmitting(true);
    try {
      const now = new Date();
      const { tanggal, jam } = getWIBDateParts(now);

      const detailItemStr = cart
        .map((c) => {
          const notePart = c.note.trim() ? ` (${c.note.trim()})` : '';
          return `${c.qty}x ${c.menu.Nama_Menu}${notePart}`;
        })
        .join(', ');

      const promoLabelParts: string[] = [];
      if (selectedPromo && promoDiscount > 0) {
        promoLabelParts.push(selectedPromo.Nama_Promo);
      }
      if (manualDiscount > 0) {
        promoLabelParts.push('Diskon Manual');
      }

      const tx: TransactionRecord = {
        No_Invoice: generateInvoiceNumber(now),
        Tanggal: tanggal,
        Jam: jam,
        Shift: cashierSession.shift,
        Nama_Kasir: cashierSession.cashierName,
        Tipe_Pesanan: orderType,
        Meja_Area: orderType === 'Dine-In' ? selectedTable : 'Take Away',
        Detail_Item: detailItemStr,
        Total_Qty: totalQty,
        Subtotal: subtotal,
        Nama_Promo: promoLabelParts.length > 0 ? promoLabelParts.join(' + ') : '-',
        Nilai_Diskon: totalDiscount,
        Total_Akhir: totalAkhir,
        Metode_Bayar: paymentMethod,
        Uang_Bayar: paymentMethod === 'Tunai' ? cashPaidNumber : totalAkhir,
        Kembalian: paymentMethod === 'Tunai' ? kembalian : 0,
        itemsSnapshot: cart.map((c) => ({
          nama: c.menu.Nama_Menu,
          qty: c.qty,
          harga: c.menu.Harga,
          note: c.note.trim() || undefined,
          subtotal: c.menu.Harga * c.qty,
        })),
        promoDiscountAmount: promoDiscount,
        manualDiscountAmount: manualDiscount,
      };

      await onSubmitTransaction(tx);

      // Reset cart for next customer
      setCart([]);
      setSelectedPromoId('');
      setManualDiscountInput('');
      setCashPaidInput('');
      setExpandedNoteKey(null);
    } catch (err) {
      setCheckoutError(
        err instanceof Error ? err.message : 'Gagal memproses transaksi.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // Shift Gate if cashier hasn't checked in yet
  if (!cashierSession) {
    return (
      <div className="min-h-[calc(100vh-5rem)] flex items-center justify-center p-4">
        <div className="w-full max-w-lg bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-6 sm:p-8 shadow-sm">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-10 h-10 rounded-xl bg-[#2C1E16] text-[#F7F1E5] flex items-center justify-center shrink-0">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display text-2xl font-bold text-[#2C1E16]">
                Mulai Tugas Kasir
              </h2>
              <p className="text-sm text-[#6E5647]">
                Jam operasional Coffee B · 08.00 – 22.00 WIB
              </p>
            </div>
          </div>

          <div className="mt-4 p-3.5 rounded-xl bg-[#F7F1E5]/75 border border-[#E4D8C5] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {authUser.photoURL ? (
                <img
                  src={authUser.photoURL}
                  alt={authUser.displayName}
                  referrerPolicy="no-referrer"
                  className="w-9 h-9 rounded-full object-cover border border-[#E4D8C5] shrink-0"
                />
              ) : (
                <div className="w-9 h-9 rounded-full bg-[#2C1E16] text-[#F7F1E5] flex items-center justify-center shrink-0">
                  <Mail className="w-4 h-4" />
                </div>
              )}
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#2C1E16] truncate">
                  {authUser.displayName || 'Kasir Coffee B'}
                </div>
                <div className="text-[11px] font-mono text-[#6E5647] truncate">
                  {authUser.email}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onSwitchGmailAccount}
              className="px-2.5 py-1.5 rounded-lg border border-[#E4D8C5] bg-white hover:bg-[#EFE7D8] text-[11px] font-semibold text-[#2C1E16] shrink-0 cursor-pointer flex items-center gap-1"
            >
              <LogOut className="w-3 h-3" />
              <span>Ganti Gmail</span>
            </button>
          </div>

          <form onSubmit={handleStartSession} className="mt-5 space-y-5">
            <div>
              <label className="block text-sm font-semibold text-[#2C1E16] mb-2">
                Pilih Shift Aktif
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {SHIFTS.map((s) => {
                  const isActive = shiftInput === s;
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setShiftInput(s)}
                      className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                        isActive
                          ? 'bg-[#B07D4F] text-white border-[#B07D4F] shadow-sm'
                          : 'bg-[#F7F1E5]/60 text-[#2C1E16] border-[#E4D8C5] hover:border-[#B07D4F]'
                      }`}
                    >
                      <div className="flex items-center gap-2 text-sm font-semibold">
                        <Clock className="w-4 h-4 shrink-0" />
                        <span>{s.split(' (')[0]}</span>
                      </div>
                      <div
                        className={`text-xs mt-1 tabular-nums ${
                          isActive ? 'text-white/90' : 'text-[#6E5647]'
                        }`}
                      >
                        {s.match(/\(([^)]+)\)/)?.[1]} WIB
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label
                htmlFor="cashier-name"
                className="block text-sm font-semibold text-[#2C1E16] mb-2"
              >
                Nama Kasir Bertugas
              </label>
              <input
                id="cashier-name"
                type="text"
                value={cashierNameInput}
                onChange={(e) => setCashierNameInput(e.target.value)}
                placeholder="Contoh: Rina, Budi, Andi..."
                className="w-full px-4 py-3 rounded-xl bg-white border border-[#E4D8C5] text-[#2C1E16] placeholder-[#6E5647]/60 focus:outline-none focus:ring-2 focus:ring-[#B07D4F] focus:border-[#B07D4F]"
                autoFocus
              />
            </div>

            {sessionError && (
              <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5">
                {sessionError}
              </p>
            )}

            <button
              type="submit"
              className="w-full py-3.5 px-5 rounded-xl bg-[#2C1E16] hover:bg-[#3E2B20] text-[#F7F1E5] font-semibold text-sm transition-colors cursor-pointer"
            >
              Masuk ke Layar Kasir
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col lg:flex-row gap-5 h-full">
      {/* Left: Menu Selection Area */}
      <div className="flex-1 min-w-0 flex flex-col gap-4">
        {/* Active Cashier Strip + Search & Filter */}
        <div className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#E4D8C5]">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-semibold text-[#2C1E16]">
                Kasir: {cashierSession.cashierName}
              </span>
              <span aria-hidden="true" className="text-[#6E5647]">
                ·
              </span>
              <span className="text-xs font-mono text-[#6E5647]">{cashierSession.email}</span>
              <span aria-hidden="true" className="text-[#6E5647]">
                ·
              </span>
              <span className="text-[#6E5647] tabular-nums">{cashierSession.shift}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onRefreshData}
                disabled={isSyncing}
                className="px-3 py-1.5 rounded-lg border border-[#E4D8C5] text-xs font-medium text-[#2C1E16] hover:bg-[#F7F1E5] flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>Sinkron Sheets</span>
              </button>
              <button
                type="button"
                onClick={onClearSession}
                className="px-3 py-1.5 rounded-lg border border-[#E4D8C5] text-xs font-medium text-[#6E5647] hover:text-[#2C1E16] hover:bg-[#F7F1E5] transition-colors cursor-pointer whitespace-nowrap"
              >
                Ganti Shift
              </button>
              <button
                type="button"
                onClick={onSwitchGmailAccount}
                className="px-3 py-1.5 rounded-lg border border-[#E4D8C5] text-xs font-medium text-[#6E5647] hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer whitespace-nowrap"
              >
                Ganti Gmail
              </button>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            {/* Search Input */}
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#6E5647] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari menu kopi, non-kopi, atau snack..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-[#F7F1E5]/60 border border-[#E4D8C5] text-sm text-[#2C1E16] placeholder-[#6E5647]/70 focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
              />
            </div>

            {/* Category Segmented Filter */}
            <div className="flex items-center gap-1 p-1 bg-[#F7F1E5] border border-[#E4D8C5] rounded-xl overflow-x-auto">
              {(['Semua', 'Coffee', 'Non-Coffee', 'Snack'] as const).map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-[#B07D4F] text-white shadow-xs'
                        : 'text-[#6E5647] hover:text-[#2C1E16]'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Large Responsive Menu Grid */}
        {filteredMenu.length === 0 ? (
          <div className="bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl p-10 text-center">
            <Coffee className="w-8 h-8 text-[#B07D4F] mx-auto mb-2" />
            <p className="font-display font-semibold text-[#2C1E16]">
              Menu tidak ditemukan
            </p>
            <p className="text-sm text-[#6E5647] mt-1">
              Coba ubah kata kunci pencarian atau pilih kategori lain.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
            {filteredMenu.map((item) => {
              const isOutOfStock = item.Status_Aktif === 'Habis';
              return (
                <button
                  key={item.ID_Menu}
                  type="button"
                  disabled={isOutOfStock}
                  onClick={() => handleAddToCart(item)}
                  className={`group text-left p-4 rounded-2xl border transition-all flex flex-col justify-between min-h-[128px] ${
                    isOutOfStock
                      ? 'bg-[#EFE8DB]/60 border-[#E4D8C5] opacity-60 cursor-not-allowed'
                      : 'bg-[#FFFDF9] border-[#E4D8C5] hover:border-[#B07D4F] hover:shadow-sm active:scale-[0.98] cursor-pointer'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#6E5647] mb-1.5">
                      <span>{item.Kategori}</span>
                      {isOutOfStock ? (
                        <span className="font-semibold text-red-700">Habis</span>
                      ) : (
                        <span className="text-[#B07D4F] opacity-0 group-hover:opacity-100 transition-opacity font-semibold">
                          + Tambah
                        </span>
                      )}
                    </div>
                    <h3 className="font-display font-semibold text-base leading-snug text-[#2C1E16] line-clamp-2">
                      {item.Nama_Menu}
                    </h3>
                  </div>

                  <div className="mt-4 pt-2.5 border-t border-[#E4D8C5]/70 flex items-center justify-between">
                    <span className="font-mono font-bold text-sm text-[#2C1E16] tabular-nums">
                      {formatRupiah(item.Harga)}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Right: Cart & Payment Panel */}
      <aside className="w-full lg:w-[410px] xl:w-[430px] shrink-0 bg-[#FFFDF9] border border-[#E4D8C5] rounded-2xl flex flex-col overflow-hidden lg:max-h-[calc(100vh-6.5rem)] lg:sticky lg:top-4">
        {/* Order Type & Table Layout */}
        <div className="p-4 border-b border-[#E4D8C5] space-y-3 bg-[#F7F1E5]/50">
          <div className="grid grid-cols-2 gap-2 p-1 bg-[#EFE7D8] rounded-xl border border-[#E4D8C5]">
            <button
              type="button"
              onClick={() => setOrderType('Dine-In')}
              className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                orderType === 'Dine-In'
                  ? 'bg-[#B07D4F] text-white shadow-xs'
                  : 'text-[#6E5647] hover:text-[#2C1E16]'
              }`}
            >
              <UtensilsCrossed className="w-3.5 h-3.5 shrink-0" />
              <span>Dine-In</span>
            </button>
            <button
              type="button"
              onClick={() => setOrderType('Take Away')}
              className={`py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                orderType === 'Take Away'
                  ? 'bg-[#B07D4F] text-white shadow-xs'
                  : 'text-[#6E5647] hover:text-[#2C1E16]'
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
              <span>Take Away</span>
            </button>
          </div>

          {orderType === 'Dine-In' && (
            <div>
              <label
                htmlFor="table-select"
                className="block text-xs font-semibold text-[#6E5647] mb-1.5"
              >
                Pilih Meja Coffee B
              </label>
              <select
                id="table-select"
                value={selectedTable}
                onChange={(e) => setSelectedTable(e.target.value)}
                className="w-full px-3 py-2 rounded-xl bg-white border border-[#E4D8C5] text-xs font-medium text-[#2C1E16] focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
              >
                {DINE_IN_TABLES.map((table) => (
                  <option key={table} value={table}>
                    {table}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        {/* Cart Items */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3 min-h-[180px]">
          {cartSyncNotice && (
            <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-start justify-between gap-2">
              <span>{cartSyncNotice}</span>
              <button
                type="button"
                onClick={() => setCartSyncNotice('')}
                className="text-amber-900 font-semibold hover:underline shrink-0 cursor-pointer"
              >
                Tutup
              </button>
            </div>
          )}
          {cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-8 text-[#6E5647]">
              <Coffee className="w-7 h-7 text-[#B07D4F]/70 mb-2" />
              <p className="text-sm font-medium text-[#2C1E16]">Keranjang Kosong</p>
              <p className="text-xs mt-0.5">
                Ketuk menu di sebelah kiri untuk menambahkan pesanan.
              </p>
            </div>
          ) : (
            cart.map((item) => {
              const isNoteOpen = expandedNoteKey === item.cartKey;
              return (
                <div
                  key={item.cartKey}
                  className="p-3 rounded-xl bg-[#F7F1E5]/55 border border-[#E4D8C5] space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-[#2C1E16] truncate">
                        {item.menu.Nama_Menu}
                      </p>
                      <p className="text-xs text-[#6E5647] font-mono tabular-nums">
                        {formatRupiah(item.menu.Harga)}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleUpdateQty(item.cartKey, -1)}
                        className="w-7 h-7 rounded-lg bg-white border border-[#E4D8C5] flex items-center justify-center text-[#2C1E16] hover:bg-[#EFE7D8] cursor-pointer"
                        aria-label="Kurangi jumlah"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="w-6 text-center font-mono text-xs font-bold tabular-nums">
                        {item.qty}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleUpdateQty(item.cartKey, 1)}
                        className="w-7 h-7 rounded-lg bg-white border border-[#E4D8C5] flex items-center justify-center text-[#2C1E16] hover:bg-[#EFE7D8] cursor-pointer"
                        aria-label="Tambah jumlah"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveCartItem(item.cartKey)}
                        className="w-7 h-7 rounded-lg text-[#6E5647] hover:text-red-700 hover:bg-red-50 flex items-center justify-center cursor-pointer ml-0.5"
                        aria-label="Hapus item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Note toggle & line total */}
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedNoteKey(isNoteOpen ? null : item.cartKey)
                      }
                      className="inline-flex items-center gap-1 text-[#6E5647] hover:text-[#2C1E16] cursor-pointer"
                    >
                      <StickyNote className="w-3 h-3 shrink-0" />
                      <span className="truncate max-w-[180px]">
                        {item.note ? `Catatan: ${item.note}` : 'Tambah catatan (Less Ice, dll)'}
                      </span>
                    </button>
                    <span className="font-mono font-semibold text-[#2C1E16] tabular-nums">
                      {formatRupiah(item.menu.Harga * item.qty)}
                    </span>
                  </div>

                  {isNoteOpen && (
                    <div className="pt-2 border-t border-[#E4D8C5] space-y-2">
                      <div className="flex flex-wrap gap-1.5">
                        {QUICK_NOTES.map((tag) => {
                          const active = item.note
                            .split(',')
                            .map((t) => t.trim())
                            .includes(tag);
                          return (
                            <button
                              key={tag}
                              type="button"
                              onClick={() => handleToggleQuickNote(item.cartKey, tag)}
                              className={`px-2 py-1 rounded-md text-[11px] font-medium border transition-colors cursor-pointer ${
                                active
                                  ? 'bg-[#B07D4F] text-white border-[#B07D4F]'
                                  : 'bg-white text-[#6E5647] border-[#E4D8C5] hover:text-[#2C1E16]'
                              }`}
                            >
                              {tag}
                            </button>
                          );
                        })}
                      </div>
                      <input
                        type="text"
                        value={item.note}
                        onChange={(e) => handleUpdateNote(item.cartKey, e.target.value)}
                        placeholder="Catatan khusus item..."
                        className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-[#E4D8C5] text-xs text-[#2C1E16] focus:outline-none focus:ring-1 focus:ring-[#B07D4F]"
                      />
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Promo, Manual Discount, Payment & Total */}
        <div className="p-4 border-t border-[#E4D8C5] bg-[#F7F1E5]/40 space-y-3">
          {/* Promo & Manual Discount */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div>
              <label
                htmlFor="promo-select"
                className="flex items-center gap-1 text-[11px] font-semibold text-[#6E5647] mb-1"
              >
                <Tag className="w-3 h-3" />
                <span>Promo Aktif</span>
              </label>
              <select
                id="promo-select"
                value={selectedPromoId}
                onChange={(e) => setSelectedPromoId(e.target.value)}
                className="w-full px-2.5 py-2 rounded-xl bg-white border border-[#E4D8C5] text-xs text-[#2C1E16] focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
              >
                <option value="">Tanpa Promo</option>
                {activePromos.map((p) => (
                  <option key={p.ID_Promo} value={p.ID_Promo}>
                    {p.Kode_Promo} ·{' '}
                    {p.Tipe_Diskon === 'Persentase'
                      ? `${p.Nilai_Diskon}%`
                      : formatRupiah(p.Nilai_Diskon)}
                  </option>
                ))}
              </select>
              {selectedPromo &&
                selectedPromo.Min_Belanja > 0 &&
                subtotal < selectedPromo.Min_Belanja && (
                  <p className="text-[11px] text-amber-700 mt-1 tabular-nums">
                    Min. belanja {formatRupiah(selectedPromo.Min_Belanja)}
                  </p>
                )}
            </div>

            <div>
              <label
                htmlFor="manual-discount"
                className="block text-[11px] font-semibold text-[#6E5647] mb-1"
              >
                Diskon Manual (Rp)
              </label>
              <input
                id="manual-discount"
                type="text"
                inputMode="numeric"
                value={manualDiscountInput}
                onChange={(e) =>
                  setManualDiscountInput(e.target.value.replace(/\D/g, ''))
                }
                placeholder="0"
                className="w-full px-2.5 py-2 rounded-xl bg-white border border-[#E4D8C5] text-xs font-mono text-[#2C1E16] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
              />
            </div>
          </div>

          {/* Payment Method */}
          <div>
            <span className="block text-[11px] font-semibold text-[#6E5647] mb-1.5">
              Metode Pembayaran
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'Tunai', label: 'Tunai', Icon: Banknote },
                  { id: 'QRIS', label: 'QRIS', Icon: QrCode },
                  { id: 'Transfer', label: 'Transfer', Icon: Building2 },
                ] as const
              ).map(({ id, label, Icon }) => {
                const active = paymentMethod === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setPaymentMethod(id);
                      setCheckoutError('');
                    }}
                    className={`py-2 px-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#B07D4F] text-white border-[#B07D4F]'
                        : 'bg-white text-[#2C1E16] border-[#E4D8C5] hover:bg-[#F7F1E5]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quick Cash Input when Tunai */}
          {paymentMethod === 'Tunai' && (
            <div className="space-y-2 pt-1">
              <div className="grid grid-cols-4 gap-1.5">
                <button
                  type="button"
                  onClick={() => setCashPaidInput(String(totalAkhir))}
                  className="py-1.5 px-2 rounded-lg bg-white border border-[#E4D8C5] hover:border-[#B07D4F] text-[11px] font-semibold text-[#2C1E16] cursor-pointer whitespace-nowrap"
                >
                  Uang Pas
                </button>
                {QUICK_CASH.map((amt) => (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setCashPaidInput(String(amt))}
                    className="py-1.5 px-2 rounded-lg bg-white border border-[#E4D8C5] hover:border-[#B07D4F] text-[11px] font-semibold text-[#2C1E16] font-mono tabular-nums cursor-pointer"
                  >
                    {amt / 1000}rb
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  value={cashPaidInput}
                  onChange={(e) =>
                    setCashPaidInput(e.target.value.replace(/\D/g, ''))
                  }
                  placeholder="Nominal uang diterima..."
                  className="flex-1 px-3 py-2 rounded-xl bg-white border border-[#E4D8C5] text-sm font-mono font-semibold text-[#2C1E16] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
                />
                <div className="text-right min-w-[105px]">
                  <div className="text-[10px] text-[#6E5647]">Kembalian</div>
                  <div className="font-mono font-bold text-xs text-emerald-700 tabular-nums">
                    {formatRupiah(kembalian)}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Totals Summary */}
          <div className="pt-2 border-t border-[#E4D8C5] space-y-1 text-xs tabular-nums">
            <div className="flex justify-between text-[#6E5647]">
              <span>Subtotal ({totalQty} item)</span>
              <span className="font-mono">{formatRupiah(subtotal)}</span>
            </div>
            {totalDiscount > 0 && (
              <div className="flex justify-between text-emerald-700 font-medium">
                <span>Total Diskon</span>
                <span className="font-mono">-{formatRupiah(totalDiscount)}</span>
              </div>
            )}
            <div className="flex justify-between items-baseline pt-1">
              <span className="font-display font-bold text-base text-[#2C1E16]">
                Total Akhir
              </span>
              <span className="font-mono font-bold text-xl text-[#2C1E16]">
                {formatRupiah(totalAkhir)}
              </span>
            </div>
          </div>

          {checkoutError && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
              {checkoutError}
            </p>
          )}

          <button
            type="button"
            disabled={isSubmitting || cart.length === 0}
            onClick={handleCheckout}
            className="w-full py-3.5 px-4 rounded-xl bg-[#2C1E16] hover:bg-[#3E2B20] disabled:bg-[#2C1E16]/40 text-[#F7F1E5] font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed"
          >
            <Printer className="w-4 h-4 shrink-0" />
            <span>
              {isSubmitting ? 'Menyimpan Transaksi...' : 'Proses & Cetak Struk'}
            </span>
          </button>
        </div>
      </aside>
    </div>
  );
};
