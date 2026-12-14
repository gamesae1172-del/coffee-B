import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  UserRound,
  Bluetooth,
  Gift,
  GraduationCap,
  ChevronDown,
  X,
  Wallet,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  CupSoda,
  ArrowRight,
  Award,
} from 'lucide-react';
import { useBluetoothPrinter } from '../utils/bluetoothPrinter';
import {
  CartItem,
  CashierSession,
  MemberItem,
  MenuCategory,
  MenuItem,
  OrderType,
  PaymentMethod,
  PromoItem,
  RewardFlavor,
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

interface CashierPOSProps {
  menu: MenuItem[];
  promos: PromoItem[];
  members: MemberItem[];
  settings: StoreSettings;
  defaultCashierName?: string;
  allowManualDiscount: boolean;
  gasConnected?: boolean;
  cashierSession: CashierSession | null;
  onStartSession: (session: CashierSession) => void;
  onClearSession: () => void;
  onSubmitTransaction: (
    tx: TransactionRecord
  ) => Promise<{
    synced: boolean;
    syncError?: string;
    updatedMember?: MemberItem | null;
  }>;
  isSyncing: boolean;
  onRefreshData: () => void;
  onOpenPrinterSettings?: () => void;
  onOpenExpenses?: () => void;
  onOpenMembers?: () => void;
}

const QUICK_NOTES = ['Less Ice', 'No Ice', 'Less Sugar', 'Normal Sugar', 'Hot'];
const QUICK_CASH = [20000, 50000, 100000];

function getNormalPrice(item: MenuItem): number {
  return Math.max(0, Number(item.Harga_Jual ?? item.Harga) || 0);
}

function getEffectiveItemPrice(item: MenuItem, member: MemberItem | null): number {
  const normal = getNormalPrice(item);
  if (!member) return normal;
  const memberPrice = Math.max(0, Number(item.Harga_Member) || 0);
  return memberPrice > 0 ? memberPrice : normal;
}

function getMemberTotalCups(m: MemberItem): number {
  const storedTotal = Math.max(0, m.Total_Cup_Terbeli || 0);
  const claimed = Math.max(0, m.Total_Reward_Diklaim || 0);
  const storedStamp = Math.max(0, m.Akumulasi_Cup || 0);
  return Math.max(storedTotal, storedStamp + claimed * 10);
}

function getMemberStampBalance(m: MemberItem): number {
  const totalCups = getMemberTotalCups(m);
  const claimed = Math.max(0, m.Total_Reward_Diklaim || 0);
  return Math.max(0, m.Akumulasi_Cup || 0, totalCups - claimed * 10);
}

export const CashierPOS: React.FC<CashierPOSProps> = ({
  menu,
  promos,
  members,
  defaultCashierName = '',
  allowManualDiscount,
  gasConnected = false,
  cashierSession,
  onStartSession,
  onClearSession,
  onSubmitTransaction,
  isSyncing,
  onRefreshData,
  onOpenPrinterSettings,
  onOpenExpenses,
  onOpenMembers,
}) => {
  const bt = useBluetoothPrinter();
  // Shift login form state
  const [shiftInput, setShiftInput] = useState<ShiftName>(() => getSuggestedShift());
  const [cashierNameInput, setCashierNameInput] = useState(defaultCashierName);
  const [sessionError, setSessionError] = useState('');

  useEffect(() => {
    if (defaultCashierName && !cashierNameInput) {
      setCashierNameInput(defaultCashierName);
    }
  }, [defaultCashierName, cashierNameInput]);

  // Catalog filter state
  const [selectedCategory, setSelectedCategory] = useState<'Semua' | MenuCategory>('Semua');
  const [searchQuery, setSearchQuery] = useState('');

  // Order & Cart state
  const [orderType, setOrderType] = useState<OrderType>('Dine-In');
  const [customerName, setCustomerName] = useState<string>('');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [expandedNoteKey, setExpandedNoteKey] = useState<string | null>(null);

  // Member Guru & Automatic 10-Cup Stamp Reward state
  const [selectedMemberId, setSelectedMemberId] = useState<string>('');
  const [memberSearchQuery, setMemberSearchQuery] = useState<string>('');
  const [memberDropdownOpen, setMemberDropdownOpen] = useState<boolean>(false);
  const memberDropdownRef = useRef<HTMLDivElement | null>(null);
  const [rewardFlavor, setRewardFlavor] = useState<RewardFlavor>('Lecykult');
  const [rewardPopupOpen, setRewardPopupOpen] = useState<boolean>(false);
  const [lastRewardPopupKey, setLastRewardPopupKey] = useState<string>('');

  // Discount & Payment state
  const [selectedPromoId, setSelectedPromoId] = useState<string>('');
  const [manualDiscountInput, setManualDiscountInput] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Tunai');
  const [cashPaidInput, setCashPaidInput] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [cartSyncNotice, setCartSyncNotice] = useState('');
  const [checkoutBanner, setCheckoutBanner] = useState<{
    type: 'ok' | 'warn';
    title: string;
    text: string;
  } | null>(null);

  const activePromos = useMemo(
    () => promos.filter((p) => p.Status_Aktif === 'Aktif'),
    [promos]
  );

  const selectedPromo = useMemo(
    () => activePromos.find((p) => p.ID_Promo === selectedPromoId) || null,
    [activePromos, selectedPromoId]
  );

  const activeMembers = useMemo(
    () => members.filter((m) => m.Status === 'Aktif'),
    [members]
  );

  const selectedMember = useMemo(
    () => activeMembers.find((m) => m.ID_Member === selectedMemberId) || null,
    [activeMembers, selectedMemberId]
  );

  const filteredMemberOptions = useMemo(() => {
    const q = memberSearchQuery.trim().toLowerCase();
    if (!q) return activeMembers;
    return activeMembers.filter((m) => m.Nama_Guru.toLowerCase().includes(q));
  }, [activeMembers, memberSearchQuery]);

  // Close member dropdown when clicking outside
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        memberDropdownRef.current &&
        !memberDropdownRef.current.contains(e.target as Node)
      ) {
        setMemberDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Reconcile cart items and selected promo/member whenever live master updates
  useEffect(() => {
    const menuMap = new Map<string, MenuItem>(menu.map((m) => [m.ID_Menu, m]));
    setCart((prev) => {
      if (prev.length === 0) return prev;
      const removedNames: string[] = [];
      let changed = false;
      const nextCart: CartItem[] = [];

      for (const item of prev) {
        if (item.isRewardFree) {
          nextCart.push(item);
          continue;
        }
        const live = menuMap.get(item.menu.ID_Menu);
        if (!live || live.Status_Aktif === 'Habis') {
          removedNames.push(item.menu.Nama_Menu);
          changed = true;
          continue;
        }
        if (
          live.Nama_Menu !== item.menu.Nama_Menu ||
          live.Harga !== item.menu.Harga ||
          live.Harga_Jual !== item.menu.Harga_Jual ||
          live.Harga_Member !== item.menu.Harga_Member ||
          live.HPP !== item.menu.HPP ||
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

  useEffect(() => {
    if (selectedMemberId && !activeMembers.some((m) => m.ID_Member === selectedMemberId)) {
      setSelectedMemberId('');
      setCart((prev) => prev.filter((c) => !c.isRewardFree));
    }
  }, [activeMembers, selectedMemberId]);

  const filteredMenu = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menu.filter((item) => {
      const matchCategory = selectedCategory === 'Semua' || item.Kategori === selectedCategory;
      const matchQuery = !q || item.Nama_Menu.toLowerCase().includes(q);
      return matchCategory && matchQuery;
    });
  }, [menu, selectedCategory, searchQuery]);

  // Paid drink cups in cart (Rp 0 reward items & snacks do not add cup points)
  const paidCupsInCart = useMemo(() => {
    return cart.reduce((sum, item) => {
      if (item.isRewardFree) return sum;
      const unitPrice = getEffectiveItemPrice(item.menu, selectedMember);
      if (unitPrice <= 0 || item.menu.Kategori === 'Snack') return sum;
      return sum + item.qty;
    }, 0);
  }, [cart, selectedMember]);

  const currentMemberStamp = selectedMember
    ? getMemberStampBalance(selectedMember)
    : 0;
  const projectedMemberCups = selectedMember
    ? currentMemberStamp + paidCupsInCart
    : 0;
  const autoRewardQty = selectedMember ? Math.floor(projectedMemberCups / 10) : 0;
  const rewardEligible = autoRewardQty > 0;

  // Automatically sync Free 1 Cup (per 10 cups) in cart whenever member & paid cups reach kelipatan 10
  useEffect(() => {
    setCart((prev) => {
      const existingReward = prev.find((c) => c.isRewardFree);
      if (!selectedMember || autoRewardQty <= 0) {
        if (!existingReward) return prev;
        return prev.filter((c) => !c.isRewardFree);
      }

      const matchedMenu = menu.find(
        (m) =>
          m.Nama_Menu.toLowerCase().includes(rewardFlavor.toLowerCase()) ||
          m.Nama_Menu.toLowerCase().includes(rewardFlavor.replace(/\s+/g, '').toLowerCase())
      );
      const targetName = `FREE ${autoRewardQty} Cup ${rewardFlavor} (Reward 10 Cup)`;
      const targetNote = `Reward Otomatis 10 Cup (${selectedMember.Nama_Guru})`;

      if (
        existingReward &&
        existingReward.qty === autoRewardQty &&
        existingReward.rewardFlavor === rewardFlavor &&
        existingReward.menu.Nama_Menu === targetName &&
        existingReward.note === targetNote
      ) {
        return prev;
      }

      const rewardMenuItem: MenuItem = {
        ID_Menu: `REWARD-${rewardFlavor.toUpperCase().replace(/\s+/g, '')}`,
        Nama_Menu: targetName,
        Kategori: 'Non-Coffee',
        Harga: 0,
        Harga_Jual: 0,
        Harga_Member: 0,
        HPP: matchedMenu?.HPP || 0,
        Status_Aktif: 'Aktif',
      };

      const nonReward = prev.filter((c) => !c.isRewardFree);
      return [
        ...nonReward,
        {
          cartKey: existingReward?.cartKey || `REWARD-${selectedMember.ID_Member}`,
          menu: rewardMenuItem,
          qty: autoRewardQty,
          note: targetNote,
          isRewardFree: true,
          rewardFlavor,
        },
      ];
    });
  }, [selectedMember, autoRewardQty, rewardFlavor, menu]);

  // Trigger attractive reward popup automatically when a member newly reaches >= 10 cups (or next multiple of 10)
  useEffect(() => {
    if (!selectedMember || autoRewardQty <= 0) {
      setRewardPopupOpen(false);
      setLastRewardPopupKey('');
      return;
    }
    const triggerKey = `${selectedMember.ID_Member}:${autoRewardQty}`;
    if (lastRewardPopupKey !== triggerKey) {
      setLastRewardPopupKey(triggerKey);
      setRewardPopupOpen(true);
    }
  }, [selectedMember, autoRewardQty, lastRewardPopupKey]);

  const handleSelectRewardFlavorFromPopup = (flavor: RewardFlavor) => {
    setRewardFlavor(flavor);
    setRewardPopupOpen(false);
  };

  const subtotal = useMemo(
    () =>
      cart.reduce((sum, item) => {
        if (item.isRewardFree) return sum;
        return sum + getEffectiveItemPrice(item.menu, selectedMember) * item.qty;
      }, 0),
    [cart, selectedMember]
  );

  const memberDiscountTotal = useMemo(() => {
    if (!selectedMember) return 0;
    return cart.reduce((sum, item) => {
      if (item.isRewardFree) return sum;
      const normal = getNormalPrice(item.menu);
      const eff = getEffectiveItemPrice(item.menu, selectedMember);
      if (eff > 0 && eff < normal) {
        return sum + (normal - eff) * item.qty;
      }
      return sum;
    }, 0);
  }, [cart, selectedMember]);

  const totalQty = useMemo(
    () => cart.reduce((sum, item) => sum + item.qty, 0),
    [cart]
  );

  const promoDiscount = useMemo(
    () => calculatePromoDiscount(subtotal, selectedPromo),
    [subtotal, selectedPromo]
  );

  const manualDiscount = useMemo(() => {
    if (!allowManualDiscount) return 0;
    const num = Number(manualDiscountInput.replace(/\D/g, '')) || 0;
    return Math.min(Math.max(0, subtotal - promoDiscount), num);
  }, [allowManualDiscount, manualDiscountInput, subtotal, promoDiscount]);

  const totalDiscount = promoDiscount + manualDiscount;
  const totalAkhir = Math.max(0, subtotal - totalDiscount);

  const cashPaidNumber = useMemo(() => {
    if (paymentMethod !== 'Tunai') return totalAkhir;
    return Number(cashPaidInput.replace(/\D/g, '')) || 0;
  }, [paymentMethod, cashPaidInput, totalAkhir]);

  const kembalian = paymentMethod === 'Tunai' ? Math.max(0, cashPaidNumber - totalAkhir) : 0;

  const handleSelectMember = (member: MemberItem | null) => {
    const nextId = member ? member.ID_Member : '';
    if (nextId !== selectedMemberId) {
      setCart((prev) => prev.filter((c) => !c.isRewardFree));
      setLastRewardPopupKey('');
      setRewardPopupOpen(false);
    }
    setSelectedMemberId(nextId);
    setMemberSearchQuery('');
    setMemberDropdownOpen(false);
  };

  const handleStartSession = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = cashierNameInput.trim();
    if (!trimmed) {
      setSessionError('Masukkan nama kasir terlebih dahulu sebelum bertugas.');
      return;
    }
    setSessionError('');
    onStartSession({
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
        (c) => !c.isRewardFree && c.menu.ID_Menu === item.ID_Menu && c.note === ''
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
        .map((c) => {
          if (c.cartKey !== cartKey) return c;
          if (c.isRewardFree && delta > 0) return c; // Free reward is always max 1 cup per claim
          return { ...c, qty: c.qty + delta };
        })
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

      const claimedRewardCount = selectedMember ? autoRewardQty : 0;
      const rewardNote =
        claimedRewardCount > 0
          ? `Free ${claimedRewardCount} Cup ${rewardFlavor} (Otomatis 10 Cup)`
          : '';

      const totalHpp = cart.reduce(
        (sum, c) => sum + (Number(c.menu.HPP) || 0) * c.qty,
        0
      );

      const akumulasiSetelah = selectedMember
        ? Math.max(0, projectedMemberCups - claimedRewardCount * 10)
        : undefined;

      const trimmedCustomer = customerName.trim();
      const tx: TransactionRecord = {
        No_Invoice: generateInvoiceNumber(now),
        Tanggal: tanggal,
        Jam: jam,
        Shift: cashierSession.shift,
        Nama_Kasir: cashierSession.cashierName,
        Tipe_Pesanan: orderType,
        Meja_Area:
          trimmedCustomer || (selectedMember ? selectedMember.Nama_Guru : 'Pelanggan Umum'),
        Detail_Item: detailItemStr,
        Total_Qty: totalQty,
        Subtotal: subtotal,
        Nama_Promo: promoLabelParts.length > 0 ? promoLabelParts.join(' + ') : '-',
        Nilai_Diskon: totalDiscount,
        Total_Akhir: totalAkhir,
        Metode_Bayar: paymentMethod,
        Uang_Bayar: paymentMethod === 'Tunai' ? cashPaidNumber : totalAkhir,
        Kembalian: paymentMethod === 'Tunai' ? kembalian : 0,
        Tipe_Pelanggan: selectedMember ? 'Member' : 'Umum',
        ID_Member: selectedMember ? selectedMember.ID_Member : undefined,
        Nama_Member: selectedMember ? selectedMember.Nama_Guru : '-',
        Jumlah_Cup_Member: selectedMember ? paidCupsInCart : 0,
        Akumulasi_Cup_Setelah: akumulasiSetelah,
        Total_Potongan_Member: memberDiscountTotal,
        Total_HPP: totalHpp,
        Catatan_Reward: rewardNote,
        itemsSnapshot: cart.map((c) => {
          const normal = c.isRewardFree ? 0 : getNormalPrice(c.menu);
          const unitPrice = c.isRewardFree ? 0 : getEffectiveItemPrice(c.menu, selectedMember);
          const potongan =
            selectedMember && !c.isRewardFree && unitPrice > 0 && unitPrice < normal
              ? (normal - unitPrice) * c.qty
              : 0;
          return {
            nama: c.menu.Nama_Menu,
            qty: c.qty,
            harga: unitPrice,
            hargaNormal: normal,
            hpp: Number(c.menu.HPP) || 0,
            potonganMember: potongan,
            isRewardFree: Boolean(c.isRewardFree),
            note: c.note.trim() || undefined,
            subtotal: unitPrice * c.qty,
          };
        }),
        promoDiscountAmount: promoDiscount,
        manualDiscountAmount: manualDiscount,
      };

      const submitRes = await onSubmitTransaction(tx);

      if (!submitRes.synced && (submitRes.syncError || gasConnected)) {
        setCheckoutBanner({
          type: 'warn',
          title: 'Peringatan Sinkronisasi Google Sheets',
          text:
            submitRes.syncError ||
            'Koneksi ke Google Sheets gagal saat menyimpan transaksi/poin member. Data sudah disimpan sementara di server/perangkat—silakan periksa koneksi lalu klik "Sinkron Sheets".',
        });
      } else if (selectedMember) {
        const updatedCups =
          submitRes.updatedMember?.Akumulasi_Cup ?? akumulasiSetelah ?? 0;
        const updatedTotalCups =
          submitRes.updatedMember?.Total_Cup_Terbeli ??
          getMemberTotalCups(selectedMember) + paidCupsInCart;
        const rewardClaimText =
          claimedRewardCount > 0
            ? ` — Reward Otomatis ${claimedRewardCount}x Free ${rewardFlavor} (Rp 0) tercatat!`
            : '';
        setCheckoutBanner({
          type: 'ok',
          title: `Data Member "${selectedMember.Nama_Guru}" Terupdate`,
          text: `Stamp reward sekarang ${updatedCups}/10 cup (Total: ${updatedTotalCups} cup, +${paidCupsInCart} cup)${rewardClaimText}`,
        });
      } else {
        setCheckoutBanner(null);
      }

      // Reset cart & member/customer state for next order
      setCart([]);
      setCustomerName('');
      setSelectedMemberId('');
      setMemberSearchQuery('');
      setLastRewardPopupKey('');
      setRewardPopupOpen(false);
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

          <form onSubmit={handleStartSession} className="mt-6 space-y-5">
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
              <span className="text-[#6E5647] tabular-nums">{cashierSession.shift}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {onOpenMembers && (
                <button
                  type="button"
                  onClick={onOpenMembers}
                  className="px-3 py-1.5 rounded-lg border border-[#E4D8C5] text-xs font-medium text-[#2C1E16] hover:bg-[#F7F1E5] flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <GraduationCap className="w-3.5 h-3.5 shrink-0 text-[#B07D4F]" />
                  <span>Data Member Guru</span>
                </button>
              )}
              {onOpenExpenses && (
                <button
                  type="button"
                  onClick={onOpenExpenses}
                  className="px-3 py-1.5 rounded-lg border border-[#E4D8C5] text-xs font-medium text-[#2C1E16] hover:bg-[#F7F1E5] flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Wallet className="w-3.5 h-3.5 shrink-0 text-[#B07D4F]" />
                  <span>Uang Keluar</span>
                </button>
              )}
              {onOpenPrinterSettings && (
                <button
                  type="button"
                  onClick={onOpenPrinterSettings}
                  className={`px-3 py-1.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                    bt.connected
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                      : 'border-[#E4D8C5] text-[#2C1E16] hover:bg-[#F7F1E5]'
                  }`}
                >
                  <Bluetooth className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {bt.connected ? `Printer: ${bt.deviceName}` : 'Atur Printer'}
                  </span>
                </button>
              )}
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
                Ganti Shift / Kasir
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

        {checkoutBanner && (
          <div
            role={checkoutBanner.type === 'warn' ? 'alert' : 'status'}
            className={`rounded-2xl border px-4 py-3 flex items-start justify-between gap-3 ${
              checkoutBanner.type === 'warn'
                ? 'bg-red-50 border-red-300 text-red-900'
                : 'bg-emerald-50 border-emerald-200 text-emerald-900'
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              {checkoutBanner.type === 'warn' ? (
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              )}
              <div className="text-xs leading-relaxed">
                <div className="font-bold">{checkoutBanner.title}</div>
                <div>{checkoutBanner.text}</div>
                {onOpenMembers && checkoutBanner.type === 'ok' && (
                  <button
                    type="button"
                    onClick={onOpenMembers}
                    className="mt-1 inline-flex items-center gap-1 font-semibold text-emerald-800 underline hover:text-emerald-950 cursor-pointer"
                  >
                    <span>Lihat Panel Data Member Guru</span>
                  </button>
                )}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCheckoutBanner(null)}
              className="p-1 rounded-lg hover:opacity-70 shrink-0 cursor-pointer"
              aria-label="Tutup notifikasi checkout"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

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
              const normalPrice = getNormalPrice(item);
              const effectivePrice = getEffectiveItemPrice(item, selectedMember);
              const isMemberDiscounted = Boolean(selectedMember && effectivePrice < normalPrice);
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
                      ) : isMemberDiscounted ? (
                        <span className="font-semibold text-[#B07D4F]">Harga Guru</span>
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

                  <div className="mt-4 pt-2.5 border-t border-[#E4D8C5]/70 flex items-baseline justify-between gap-2">
                    <span className="font-mono font-bold text-sm text-[#2C1E16] tabular-nums">
                      {formatRupiah(effectivePrice)}
                    </span>
                    {isMemberDiscounted && (
                      <span className="font-mono text-[11px] text-[#6E5647] line-through tabular-nums">
                        {formatRupiah(normalPrice)}
                      </span>
                    )}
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

          <div>
            <label
              htmlFor="customer-name-input"
              className="flex items-center gap-1.5 text-xs font-semibold text-[#6E5647] mb-1.5"
            >
              <UserRound className="w-3.5 h-3.5" />
              <span>Pesanan Atas Nama (Tanpa Nomor Meja)</span>
            </label>
            <input
              id="customer-name-input"
              type="text"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Contoh: Kak Rina, Budi, Meja Depan..."
              className="w-full px-3 py-2 rounded-xl bg-white border border-[#E4D8C5] text-xs font-medium text-[#2C1E16] placeholder-[#6E5647]/60 focus:outline-none focus:ring-2 focus:ring-[#B07D4F]"
            />
          </div>

          {/* Member Guru Searchable Dropdown */}
          <div ref={memberDropdownRef} className="relative">
            <label className="flex items-center justify-between text-xs font-semibold text-[#6E5647] mb-1.5">
              <span className="inline-flex items-center gap-1.5">
                <GraduationCap className="w-3.5 h-3.5 text-[#B07D4F]" />
                <span>Pilih Member (Opsional)</span>
              </span>
              {selectedMember && (
                <button
                  type="button"
                  onClick={() => handleSelectMember(null)}
                  className="text-[11px] text-[#B07D4F] hover:underline cursor-pointer"
                >
                  Kembali ke Umum
                </button>
              )}
            </label>

            <button
              type="button"
              onClick={() => setMemberDropdownOpen((v) => !v)}
              className={`w-full px-3 py-2 rounded-xl border text-left text-xs font-medium flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                selectedMember
                  ? 'bg-[#FFFDF9] border-[#B07D4F] text-[#2C1E16]'
                  : 'bg-white border-[#E4D8C5] text-[#2C1E16]'
              }`}
            >
              <span className="truncate">
                {selectedMember
                  ? `${selectedMember.Nama_Guru} (Harga Member Aktif)`
                  : 'Umum / Non-Member'}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-[#6E5647] shrink-0" />
            </button>

            {memberDropdownOpen && (
              <div className="absolute left-0 right-0 mt-1 z-30 bg-[#FFFDF9] border border-[#E4D8C5] rounded-xl shadow-lg overflow-hidden">
                <div className="p-2 border-b border-[#E4D8C5] bg-[#F7F1E5]/60">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-[#6E5647] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={memberSearchQuery}
                      onChange={(e) => setMemberSearchQuery(e.target.value)}
                      placeholder="Ketik / cari nama guru..."
                      className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-white border border-[#E4D8C5] text-xs text-[#2C1E16] focus:outline-none focus:ring-1 focus:ring-[#B07D4F]"
                      autoFocus
                    />
                  </div>
                </div>
                <div className="max-h-48 overflow-y-auto divide-y divide-[#E4D8C5]/60 text-xs">
                  <button
                    type="button"
                    onClick={() => handleSelectMember(null)}
                    className={`w-full px-3 py-2 text-left flex items-center justify-between hover:bg-[#F7F1E5] cursor-pointer ${
                      !selectedMember ? 'bg-[#F7F1E5] font-semibold text-[#2C1E16]' : 'text-[#6E5647]'
                    }`}
                  >
                    <span>Umum / Non-Member</span>
                    <span className="text-[10px]">Harga Normal</span>
                  </button>
                  {filteredMemberOptions.length === 0 ? (
                    <div className="px-3 py-3 text-center text-[#6E5647]">
                      {activeMembers.length === 0
                        ? 'Belum ada Member Guru aktif.'
                        : 'Nama guru tidak ditemukan.'}
                    </div>
                  ) : (
                    filteredMemberOptions.map((m) => {
                      const stampBal = getMemberStampBalance(m);
                      return (
                        <button
                          key={m.ID_Member}
                          type="button"
                          onClick={() => handleSelectMember(m)}
                          className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 hover:bg-[#F7F1E5] cursor-pointer ${
                            selectedMemberId === m.ID_Member
                              ? 'bg-[#B07D4F]/15 font-semibold text-[#2C1E16]'
                              : 'text-[#2C1E16]'
                          }`}
                        >
                          <span className="truncate">{m.Nama_Guru}</span>
                          <span className="font-mono text-[11px] text-[#6E5647] shrink-0 tabular-nums">
                            {stampBal}/10 cup · Total {getMemberTotalCups(m)}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {selectedMember && (
              <div className="mt-2 p-2.5 rounded-xl bg-[#FFFDF9] border border-[#B07D4F]/40 text-xs space-y-1.5">
                <div className="flex items-center justify-between tabular-nums">
                  <span className="text-[#6E5647]">
                    Stamp &amp; Total Cup:{' '}
                    <strong className="text-[#2C1E16] font-mono">
                      {currentMemberStamp}/10 cup
                    </strong>{' '}
                    <span className="text-[11px] text-[#6E5647]">
                      (Total {getMemberTotalCups(selectedMember)})
                    </span>
                  </span>
                  {paidCupsInCart > 0 && (
                    <span className="text-[11px] font-mono font-semibold text-[#B07D4F]">
                      +{paidCupsInCart} ={' '}
                      {rewardEligible
                        ? `${projectedMemberCups}/10 (Free ${autoRewardQty}x · sisa ${projectedMemberCups % 10}/10)`
                        : `${projectedMemberCups}/10`}
                    </span>
                  )}
                </div>
                {rewardEligible && (
                  <button
                    type="button"
                    onClick={() => setRewardPopupOpen(true)}
                    className="w-full px-2.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold flex items-center justify-between gap-2 transition-colors cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5 min-w-0">
                      <Gift className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">
                        Reward Otomatis: Free {autoRewardQty} Cup {rewardFlavor} (Rp 0)
                      </span>
                    </span>
                    <span className="text-[10px] underline shrink-0">Pilih Varian</span>
                  </button>
                )}
              </div>
            )}
          </div>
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
              const normalPrice = getNormalPrice(item.menu);
              const unitPrice = item.isRewardFree
                ? 0
                : getEffectiveItemPrice(item.menu, selectedMember);
              const isDiscountedMember = Boolean(
                !item.isRewardFree && selectedMember && unitPrice < normalPrice
              );
              return (
                <div
                  key={item.cartKey}
                  className={`p-3 rounded-xl border space-y-2 ${
                    item.isRewardFree
                      ? 'bg-emerald-50/80 border-emerald-300'
                      : 'bg-[#F7F1E5]/55 border-[#E4D8C5]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-[#2C1E16] truncate">
                        {item.menu.Nama_Menu}
                      </p>
                      {item.isRewardFree ? (
                        <div className="space-y-1.5 mt-0.5">
                          <p className="text-[11px] font-semibold text-emerald-700 font-mono">
                            GRATIS (Rp 0 · Otomatis Reward 10 Cup)
                          </p>
                          <div className="flex items-center gap-1.5">
                            {(['Lecykult', 'Mango Kult'] as const).map((fl) => {
                              const active = rewardFlavor === fl;
                              return (
                                <button
                                  key={fl}
                                  type="button"
                                  onClick={() => setRewardFlavor(fl)}
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-semibold border transition-colors cursor-pointer ${
                                    active
                                      ? 'bg-emerald-600 text-white border-emerald-600'
                                      : 'bg-white text-emerald-800 border-emerald-300 hover:bg-emerald-100'
                                  }`}
                                >
                                  {fl}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ) : (
                        <p className="text-xs text-[#6E5647] font-mono tabular-nums flex items-center gap-1.5">
                          <span>{formatRupiah(unitPrice)}</span>
                          {isDiscountedMember && (
                            <span className="text-[10px] line-through opacity-70">
                              {formatRupiah(normalPrice)}
                            </span>
                          )}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {!item.isRewardFree ? (
                        <>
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
                        </>
                      ) : (
                        <span className="px-2 py-1 rounded-lg bg-emerald-100 text-emerald-800 font-mono text-xs font-bold tabular-nums">
                          {item.qty}x Free
                        </span>
                      )}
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
                      {item.isRewardFree ? 'Rp 0' : formatRupiah(unitPrice * item.qty)}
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
                disabled={!allowManualDiscount}
                value={allowManualDiscount ? manualDiscountInput : ''}
                onChange={(e) =>
                  setManualDiscountInput(e.target.value.replace(/\D/g, ''))
                }
                placeholder={allowManualDiscount ? '0' : 'Dibatasi Owner'}
                className="w-full px-2.5 py-2 rounded-xl bg-white border border-[#E4D8C5] text-xs font-mono text-[#2C1E16] tabular-nums focus:outline-none focus:ring-2 focus:ring-[#B07D4F] disabled:bg-[#EFE7D8]/60 disabled:cursor-not-allowed"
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
            {memberDiscountTotal > 0 && (
              <div className="flex justify-between text-[#B07D4F] font-medium">
                <span>Potongan Harga Member</span>
                <span className="font-mono">{formatRupiah(memberDiscountTotal)}</span>
              </div>
            )}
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
              {isSubmitting ? 'Menyimpan Transaksi...' : 'Bayar / Selesai & Cetak'}
            </span>
          </button>
        </div>
      </aside>

      {/* Celebratory 10-Cup Stamp Reward Popup */}
      {rewardPopupOpen && selectedMember && autoRewardQty > 0 && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#2C1E16]/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Popup Reward Member 10 Cup"
          onClick={() => setRewardPopupOpen(false)}
        >
          <div
            className="w-full max-w-lg bg-[#FFFDF9] border-2 border-[#B07D4F] rounded-3xl shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Hero Header */}
            <div className="relative px-6 pt-6 pb-5 bg-gradient-to-br from-[#2C1E16] via-[#3B281D] to-[#4F3524] text-[#F7F1E5] overflow-hidden">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3.5">
                  <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#D4A06A] to-[#B07D4F] text-white shadow-lg flex items-center justify-center shrink-0">
                    <Award className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#E8C49A]">
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>Selamat! Target 10 Cup Tercapai</span>
                    </div>
                    <h2 className="font-display font-bold text-xl leading-tight mt-0.5 text-white">
                      {selectedMember.Nama_Guru} Dapat Reward!
                    </h2>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setRewardPopupOpen(false)}
                  className="p-1.5 rounded-xl text-[#F7F1E5]/70 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                  aria-label="Tutup popup reward"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* 10-Stamp Visual Strip */}
              <div className="mt-4 p-3 rounded-2xl bg-black/25 border border-white/10">
                <div className="flex items-center justify-between text-[11px] text-[#F7F1E5]/85 mb-2 tabular-nums">
                  <span className="font-semibold">Stamp Reward 10/10 Penuh</span>
                  <span className="font-mono font-bold text-emerald-300">
                    FREE {autoRewardQty} CUP (Rp 0)
                  </span>
                </div>
                <div className="grid grid-cols-10 gap-1.5">
                  {Array.from({ length: 10 }).map((_, idx) => (
                    <div
                      key={idx}
                      className="h-7 rounded-lg bg-emerald-500 text-white flex items-center justify-center text-[10px] font-mono font-bold shadow-xs"
                    >
                      {idx + 1}
                    </div>
                  ))}
                </div>
                {projectedMemberCups % 10 > 0 && (
                  <p className="text-[11px] text-[#E8C49A] mt-2 tabular-nums">
                    Sisa {projectedMemberCups % 10} cup otomatis tersimpan ke stamp berikutnya.
                  </p>
                )}
              </div>
            </div>

            {/* Body: Direct One-Tap Flavor Selection */}
            <div className="p-6 space-y-4">
              <div className="text-center">
                <div className="text-sm font-bold text-[#2C1E16]">
                  Pilih Minuman Gratis (Rp 0) untuk Pelanggan
                </div>
                <p className="text-xs text-[#6E5647] mt-0.5">
                  Klik salah satu menu di bawah — otomatis langsung masuk ke transaksi saat ini.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* Mango Kult Card */}
                <button
                  type="button"
                  onClick={() => handleSelectRewardFlavorFromPopup('Mango Kult')}
                  className={`group text-left p-4 rounded-2xl border-2 transition-all cursor-pointer relative overflow-hidden ${
                    rewardFlavor === 'Mango Kult'
                      ? 'bg-gradient-to-br from-amber-50 via-orange-50 to-amber-100/70 border-amber-500 shadow-md ring-2 ring-amber-400/30'
                      : 'bg-gradient-to-br from-amber-50/70 to-white border-[#E4D8C5] hover:border-amber-500 hover:shadow-md'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shadow-xs shrink-0">
                      <CupSoda className="w-5 h-5" />
                    </div>
                    <span className="px-2 py-0.5 rounded-lg bg-emerald-600 text-white text-[10px] font-mono font-bold">
                      GRATIS · Rp 0
                    </span>
                  </div>
                  <div className="mt-3">
                    <h3 className="font-display font-bold text-lg text-[#2C1E16]">
                      Mango Kult
                    </h3>
                    <p className="text-xs text-[#6E5647] mt-0.5">
                      Segar mangga &amp; yakult ({autoRewardQty} cup)
                    </p>
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-amber-200/70 flex items-center justify-between text-xs font-bold text-amber-800">
                    <span>Pilih &amp; Masukkan Keranjang</span>
                    <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </button>

                {/* Lecykult Card */}
                <button
                  type="button"
                  onClick={() => handleSelectRewardFlavorFromPopup('Lecykult')}
                  className={`group text-left p-4 rounded-2xl border-2 transition-all cursor-pointer relative overflow-hidden ${
                    rewardFlavor === 'Lecykult'
                      ? 'bg-gradient-to-br from-rose-50 via-emerald-50/60 to-rose-100/60 border-emerald-600 shadow-md ring-2 ring-emerald-500/30'
                      : 'bg-gradient-to-br from-rose-50/60 to-white border-[#E4D8C5] hover:border-emerald-600 hover:shadow-md'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="w-10 h-10 rounded-xl bg-rose-500 text-white flex items-center justify-center shadow-xs shrink-0">
                      <CupSoda className="w-5 h-5" />
                    </div>
                    <span className="px-2 py-0.5 rounded-lg bg-emerald-600 text-white text-[10px] font-mono font-bold">
                      GRATIS · Rp 0
                    </span>
                  </div>
                  <div className="mt-3">
                    <h3 className="font-display font-bold text-lg text-[#2C1E16]">
                      Lecykult
                    </h3>
                    <p className="text-xs text-[#6E5647] mt-0.5">
                      Segar leci &amp; yakult ({autoRewardQty} cup)
                    </p>
                  </div>
                  <div className="mt-3 pt-2.5 border-t border-rose-200/70 flex items-center justify-between text-xs font-bold text-emerald-800">
                    <span>Pilih &amp; Masukkan Keranjang</span>
                    <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-0.5" />
                  </div>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
