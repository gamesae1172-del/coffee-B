export type MenuCategory = 'Coffee' | 'Non-Coffee' | 'Snack';
export type MenuStatus = 'Aktif' | 'Habis';

export interface MenuItem {
  ID_Menu: string;
  Nama_Menu: string;
  Kategori: MenuCategory;
  Harga: number;
  Status_Aktif: MenuStatus;
}

export type DiscountType = 'Nominal' | 'Persentase';
export type PromoStatus = 'Aktif' | 'Nonaktif';

export interface PromoItem {
  ID_Promo: string;
  Kode_Promo: string;
  Nama_Promo: string;
  Tipe_Diskon: DiscountType;
  Nilai_Diskon: number;
  Min_Belanja: number;
  Status_Aktif: PromoStatus;
}

export type ShiftName = 'Shift 1 (08.00 - 15.00)' | 'Shift 2 (15.00 - 22.00)';
export type OrderType = 'Dine-In' | 'Take Away';
export type PaymentMethod = 'Tunai' | 'QRIS' | 'Transfer';

export interface CartItem {
  cartKey: string;
  menu: MenuItem;
  qty: number;
  note: string;
}

export interface TransactionRecord {
  No_Invoice: string;
  Tanggal: string; // YYYY-MM-DD
  Jam: string; // HH:mm
  Shift: ShiftName;
  Nama_Kasir: string;
  cashierUid?: string;
  cashierEmail?: string;
  Tipe_Pesanan: OrderType;
  Meja_Area: string;
  Detail_Item: string;
  Total_Qty: number;
  Subtotal: number;
  Nama_Promo: string;
  Nilai_Diskon: number;
  Total_Akhir: number;
  Metode_Bayar: PaymentMethod;
  Uang_Bayar: number;
  Kembalian: number;
  itemsSnapshot?: Array<{
    nama: string;
    qty: number;
    harga: number;
    note?: string;
    subtotal: number;
  }>;
  promoDiscountAmount?: number;
  manualDiscountAmount?: number;
  syncPending?: boolean;
}

export interface StoreSettings {
  Logo_URL: string;
  Owner_PIN: string;
  Alamat_Toko: string;
  Footer_Struk: string;
  GAS_URL?: string;
}

export interface CashierSession {
  uid: string;
  email: string;
  cashierName: string;
  photoURL?: string;
  shift: ShiftName;
  startedAt: string;
}

export interface OwnerEmailEntry {
  email: string;
  addedByUid: string;
}

export type AppTab = 'pos' | 'menu-promo' | 'laporan' | 'pengaturan';

export const DINE_IN_TABLES = [
  'Indoor - Meja 1 (Non-Smoking)',
  'Outdoor - Meja 1',
  'Outdoor - Meja 2',
  'Outdoor - Meja 3',
] as const;

export const SHIFTS: ShiftName[] = [
  'Shift 1 (08.00 - 15.00)',
  'Shift 2 (15.00 - 22.00)',
];

export const DEFAULT_MENU_DATA: MenuItem[] = [
  { ID_Menu: 'MNU-001', Nama_Menu: 'Kopi Tubruk', Kategori: 'Coffee', Harga: 10000, Status_Aktif: 'Aktif' },
  { ID_Menu: 'MNU-002', Nama_Menu: 'Milk Coffee', Kategori: 'Coffee', Harga: 12000, Status_Aktif: 'Aktif' },
  { ID_Menu: 'MNU-003', Nama_Menu: 'Brown Sugar Coffee B', Kategori: 'Coffee', Harga: 15000, Status_Aktif: 'Aktif' },
  { ID_Menu: 'MNU-004', Nama_Menu: 'Huzelnut Coffee B', Kategori: 'Coffee', Harga: 20000, Status_Aktif: 'Aktif' },
  { ID_Menu: 'MNU-005', Nama_Menu: 'Butterschot Coffee B', Kategori: 'Coffee', Harga: 22000, Status_Aktif: 'Aktif' },
  { ID_Menu: 'MNU-006', Nama_Menu: 'Choklat Huzelnut Coffee B', Kategori: 'Coffee', Harga: 15000, Status_Aktif: 'Aktif' },
  { ID_Menu: 'MNU-007', Nama_Menu: 'Choklat Coffee B', Kategori: 'Non-Coffee', Harga: 12000, Status_Aktif: 'Aktif' },
  { ID_Menu: 'MNU-008', Nama_Menu: 'Matcha Coffee B', Kategori: 'Non-Coffee', Harga: 15000, Status_Aktif: 'Aktif' },
];

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  Logo_URL: '',
  Owner_PIN: '1234',
  Alamat_Toko: 'Coffee B · Jam Operasional 08.00 - 22.00 WIB',
  Footer_Struk: 'Terima kasih telah berkunjung ke Coffee B!',
  GAS_URL: '',
};
