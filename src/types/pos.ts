export type MenuCategory = 'Coffee' | 'Non-Coffee' | 'Snack';
export type MenuStatus = 'Aktif' | 'Habis';

export interface MenuItem {
  ID_Menu: string;
  Nama_Menu: string;
  Kategori: MenuCategory;
  Harga: number; // Harga Jual (Normal)
  Harga_Jual?: number; // Alias sinkronisasi sheet Menu
  HPP?: number;
  Harga_Member?: number;
  Status_Aktif: MenuStatus;
}

export type MemberStatus = 'Aktif' | 'Nonaktif';

export interface MemberItem {
  ID_Member: string;
  Nama_Guru: string;
  Akumulasi_Cup: number;
  Total_Reward_Diklaim: number;
  Status: MemberStatus;
  Total_Transaksi?: number;
  Total_Cup_Terbeli?: number;
  Total_Belanja?: number;
  Total_Diskon_Member?: number;
  Terakhir_Beli?: string;
}

export type ExpenseFundSource = 'Kas Laci (Cash)' | 'Dana Owner / Transfer / QRIS';
export type ExpenseStatus = 'Aktif' | 'Dihapus';

export interface ExpenseRecord {
  ID_Pengeluaran: string;
  Tanggal_Waktu: string; // YYYY-MM-DD HH:mm
  Tanggal?: string; // YYYY-MM-DD untuk filter cepat
  Pencatat_Shift: string; // "Kasir - Shift 1/2 (...)" atau "Owner"
  Kategori: string;
  Keterangan: string;
  Nominal: number;
  Sumber_Dana: ExpenseFundSource;
  Status: ExpenseStatus;
  syncPending?: boolean;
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
export type AccountId = 'owner' | 'kasir1' | 'kasir2';
export type RewardFlavor = 'Lecykult' | 'Mango Kult';

export interface CashierPermissions {
  kelolaMenuPromo: boolean;
  lihatLaporan: boolean;
  aksesPengaturan: boolean;
  diskonManual: boolean;
  editStruk: boolean;
}

export interface AccountProfile {
  id: AccountId;
  label: string;
  nama: string;
  pin: string;
  aktif: boolean;
  permissions: CashierPermissions;
}

export type AccountsConfig = Record<AccountId, AccountProfile>;

export interface AuthAccountSession {
  accountId: AccountId;
  pin: string;
  loggedInAt: string;
}

export interface CartItem {
  cartKey: string;
  menu: MenuItem;
  qty: number;
  note: string;
  isRewardFree?: boolean;
  rewardFlavor?: RewardFlavor;
}

export interface ReceiptItemSnapshot {
  nama: string;
  qty: number;
  harga: number;
  hargaNormal?: number;
  hpp?: number;
  potonganMember?: number;
  isRewardFree?: boolean;
  note?: string;
  subtotal: number;
}

export interface TransactionRecord {
  No_Invoice: string;
  Tanggal: string; // YYYY-MM-DD
  Jam: string; // HH:mm
  Shift: ShiftName;
  Nama_Kasir: string;
  Tipe_Pesanan: OrderType;
  Meja_Area: string; // Atas nama pemesan (tanpa nomor meja)
  Detail_Item: string;
  Total_Qty: number;
  Subtotal: number;
  Nama_Promo: string;
  Nilai_Diskon: number;
  Total_Akhir: number;
  Metode_Bayar: PaymentMethod;
  Uang_Bayar: number;
  Kembalian: number;
  Tipe_Pelanggan?: 'Umum' | 'Member';
  ID_Member?: string;
  Nama_Member?: string;
  Jumlah_Cup_Member?: number;
  Akumulasi_Cup_Setelah?: number;
  Total_Potongan_Member?: number;
  Total_HPP?: number;
  Catatan_Reward?: string;
  itemsSnapshot?: ReceiptItemSnapshot[];
  promoDiscountAmount?: number;
  manualDiscountAmount?: number;
  syncPending?: boolean;
}

export interface StoreSettings {
  Nama_Toko: string;
  Logo_URL: string;
  Owner_PIN: string;
  Alamat_Toko: string;
  Kontak_Toko: string;
  Header_Struk: string;
  Footer_Struk: string;
  Footer_Baris_2: string;
  Tampilkan_Logo: boolean;
  Tampilkan_Kasir: boolean;
  Tampilkan_Pelanggan: boolean;
  Lebar_Kertas: '58mm' | '80mm';
  Auto_Print_Bluetooth: boolean;
  Modal_Awal_Laci: number;
  accounts: AccountsConfig;
}

export interface CashierSession {
  cashierName: string;
  shift: ShiftName;
  startedAt: string;
}

export type AppTab =
  | 'pos'
  | 'uang-keluar'
  | 'printer'
  | 'menu-promo'
  | 'member'
  | 'laporan'
  | 'pengaturan'
  | 'hak-akses';

export const SHIFTS: ShiftName[] = [
  'Shift 1 (08.00 - 15.00)',
  'Shift 2 (15.00 - 22.00)',
];

export const DEFAULT_ACCOUNTS_CONFIG: AccountsConfig = {
  owner: {
    id: 'owner',
    label: 'Akun Owner',
    nama: 'Owner Coffee B',
    pin: '1234',
    aktif: true,
    permissions: {
      kelolaMenuPromo: true,
      lihatLaporan: true,
      aksesPengaturan: true,
      diskonManual: true,
      editStruk: true,
    },
  },
  kasir1: {
    id: 'kasir1',
    label: 'Akun Kasir 1',
    nama: 'Kasir 1',
    pin: '1111',
    aktif: true,
    permissions: {
      kelolaMenuPromo: false,
      lihatLaporan: false,
      aksesPengaturan: false,
      diskonManual: true,
      editStruk: true,
    },
  },
  kasir2: {
    id: 'kasir2',
    label: 'Akun Kasir 2',
    nama: 'Kasir 2',
    pin: '2222',
    aktif: true,
    permissions: {
      kelolaMenuPromo: false,
      lihatLaporan: false,
      aksesPengaturan: false,
      diskonManual: true,
      editStruk: true,
    },
  },
};

export const DEFAULT_MENU_DATA: MenuItem[] = [
  { ID_Menu: 'MNU-001', Nama_Menu: 'Kopi Tubruk', Kategori: 'Coffee', Harga: 10000, Harga_Jual: 10000, HPP: 0, Harga_Member: 0, Status_Aktif: 'Aktif' },
  { ID_Menu: 'MNU-002', Nama_Menu: 'Milk Coffee', Kategori: 'Coffee', Harga: 12000, Harga_Jual: 12000, HPP: 0, Harga_Member: 0, Status_Aktif: 'Aktif' },
  { ID_Menu: 'MNU-003', Nama_Menu: 'Brown Sugar Coffee B', Kategori: 'Coffee', Harga: 15000, Harga_Jual: 15000, HPP: 0, Harga_Member: 0, Status_Aktif: 'Aktif' },
  { ID_Menu: 'MNU-004', Nama_Menu: 'Huzelnut Coffee B', Kategori: 'Coffee', Harga: 20000, Harga_Jual: 20000, HPP: 0, Harga_Member: 0, Status_Aktif: 'Aktif' },
  { ID_Menu: 'MNU-005', Nama_Menu: 'Butterschot Coffee B', Kategori: 'Coffee', Harga: 22000, Harga_Jual: 22000, HPP: 0, Harga_Member: 0, Status_Aktif: 'Aktif' },
  { ID_Menu: 'MNU-006', Nama_Menu: 'Choklat Huzelnut Coffee B', Kategori: 'Coffee', Harga: 15000, Harga_Jual: 15000, HPP: 0, Harga_Member: 0, Status_Aktif: 'Aktif' },
  { ID_Menu: 'MNU-007', Nama_Menu: 'Choklat Coffee B', Kategori: 'Non-Coffee', Harga: 12000, Harga_Jual: 12000, HPP: 0, Harga_Member: 0, Status_Aktif: 'Aktif' },
  { ID_Menu: 'MNU-008', Nama_Menu: 'Matcha Coffee B', Kategori: 'Non-Coffee', Harga: 15000, Harga_Jual: 15000, HPP: 0, Harga_Member: 0, Status_Aktif: 'Aktif' },
];

export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  Nama_Toko: 'COFFEE B',
  Logo_URL: '',
  Owner_PIN: '1234',
  Alamat_Toko: 'Coffee B · Jam Operasional 08.00 - 22.00 WIB',
  Kontak_Toko: '',
  Header_Struk: '',
  Footer_Struk: 'Terima kasih telah berkunjung ke Coffee B!',
  Footer_Baris_2: '',
  Tampilkan_Logo: true,
  Tampilkan_Kasir: true,
  Tampilkan_Pelanggan: true,
  Lebar_Kertas: '58mm',
  Auto_Print_Bluetooth: false,
  Modal_Awal_Laci: 0,
  accounts: DEFAULT_ACCOUNTS_CONFIG,
};
