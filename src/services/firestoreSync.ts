import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  DEFAULT_MENU_DATA,
  DEFAULT_STORE_SETTINGS,
  MenuItem,
  MenuStatus,
  OwnerEmailEntry,
  PromoItem,
  PromoStatus,
  StoreSettings,
  TransactionRecord,
} from '../types/pos';

export const ROOT_OWNER_EMAIL = 'gamesae1172@gmail.com';

export async function checkIsOwnerAccount(user: User | null): Promise<boolean> {
  if (!user || !user.email || !user.emailVerified) return false;
  const email = user.email.trim().toLowerCase();
  if (email === ROOT_OWNER_EMAIL) return true;

  const path = `ownerEmails/${email}`;
  try {
    const snap = await getDoc(doc(db, 'ownerEmails', email));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function ensureUserProfile(user: User, isOwner: boolean): Promise<void> {
  if (!user.email || !user.emailVerified) return;
  const uid = user.uid;
  const path = `users/${uid}`;
  const ref = doc(db, 'users', uid);

  try {
    const snap = await getDoc(ref);
    const displayName = (user.displayName || user.email.split('@')[0] || 'Kasir').slice(0, 100);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid,
        email: user.email.trim().toLowerCase(),
        displayName,
        role: 'cashier',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      const data = snap.data();
      if (data.displayName !== displayName || (isOwner && data.role !== 'owner')) {
        await updateDoc(ref, {
          displayName,
          ...(isOwner ? { role: 'owner' } : {}),
          updatedAt: serverTimestamp(),
        });
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function seedInitialCatalogIfNeeded(uid: string): Promise<void> {
  const flagPath = 'settings/init_flag';
  const flagRef = doc(db, 'settings', 'init_flag');
  try {
    const flagSnap = await getDoc(flagRef);
    if (flagSnap.exists()) return;

    const batch = writeBatch(db);
    for (const item of DEFAULT_MENU_DATA) {
      batch.set(doc(db, 'menus', item.ID_Menu), {
        ID_Menu: item.ID_Menu,
        Nama_Menu: item.Nama_Menu,
        Kategori: item.Kategori,
        Harga: item.Harga,
        Status_Aktif: item.Status_Aktif,
        isCatalog: true,
        updatedByUid: uid,
        updatedAt: serverTimestamp(),
      });
    }

    const storeRef = doc(db, 'settings', 'store');
    const storeSnap = await getDoc(storeRef);
    if (!storeSnap.exists()) {
      batch.set(storeRef, {
        Logo_URL: DEFAULT_STORE_SETTINGS.Logo_URL,
        Owner_PIN: DEFAULT_STORE_SETTINGS.Owner_PIN,
        Alamat_Toko: DEFAULT_STORE_SETTINGS.Alamat_Toko,
        Footer_Struk: DEFAULT_STORE_SETTINGS.Footer_Struk,
        GAS_URL: '',
        updatedByUid: uid,
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(flagRef, {
      seeded: true,
      seededByUid: uid,
      seededAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, flagPath);
  }
}

export function subscribeMenus(
  onData: (items: MenuItem[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'menus';
  const q = query(collection(db, path), where('isCatalog', '==', true), limit(200));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: MenuItem[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          ID_Menu: String(data.ID_Menu || d.id),
          Nama_Menu: String(data.Nama_Menu || ''),
          Kategori: (data.Kategori as MenuItem['Kategori']) || 'Coffee',
          Harga: Number(data.Harga || 0),
          Status_Aktif: data.Status_Aktif === 'Habis' ? 'Habis' : 'Aktif',
        };
      });
      items.sort((a, b) => a.ID_Menu.localeCompare(b.ID_Menu));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribePromos(
  onData: (items: PromoItem[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'promos';
  const q = query(collection(db, path), where('isCatalog', '==', true), limit(100));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: PromoItem[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          ID_Promo: String(data.ID_Promo || d.id),
          Kode_Promo: String(data.Kode_Promo || ''),
          Nama_Promo: String(data.Nama_Promo || ''),
          Tipe_Diskon: data.Tipe_Diskon === 'Persentase' ? 'Persentase' : 'Nominal',
          Nilai_Diskon: Number(data.Nilai_Diskon || 0),
          Min_Belanja: Number(data.Min_Belanja || 0),
          Status_Aktif: data.Status_Aktif === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
        };
      });
      items.sort((a, b) => a.Kode_Promo.localeCompare(b.Kode_Promo));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeStoreSettings(
  onData: (settings: StoreSettings) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'settings/store';
  return onSnapshot(
    doc(db, 'settings', 'store'),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data();
      onData({
        Logo_URL: String(data.Logo_URL || ''),
        Owner_PIN: String(data.Owner_PIN || '1234'),
        Alamat_Toko: String(data.Alamat_Toko || DEFAULT_STORE_SETTINGS.Alamat_Toko),
        Footer_Struk: String(data.Footer_Struk || DEFAULT_STORE_SETTINGS.Footer_Struk),
        GAS_URL: String(data.GAS_URL || ''),
      });
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeTransactions(
  uid: string,
  isOwner: boolean,
  onData: (items: TransactionRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'transactions';
  const q = isOwner
    ? query(collection(db, path), limit(300))
    : query(collection(db, path), where('cashierUid', '==', uid), limit(50));

  return onSnapshot(
    q,
    (snapshot) => {
      const items: TransactionRecord[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          No_Invoice: String(data.No_Invoice || d.id),
          Tanggal: String(data.Tanggal || ''),
          Jam: String(data.Jam || ''),
          Shift: data.Shift,
          Nama_Kasir: String(data.Nama_Kasir || ''),
          cashierUid: String(data.cashierUid || ''),
          cashierEmail: String(data.cashierEmail || ''),
          Tipe_Pesanan: data.Tipe_Pesanan === 'Take Away' ? 'Take Away' : 'Dine-In',
          Meja_Area: String(data.Meja_Area || ''),
          Detail_Item: String(data.Detail_Item || ''),
          Total_Qty: Number(data.Total_Qty || 0),
          Subtotal: Number(data.Subtotal || 0),
          Nama_Promo: String(data.Nama_Promo || '-'),
          Nilai_Diskon: Number(data.Nilai_Diskon || 0),
          Total_Akhir: Number(data.Total_Akhir || 0),
          Metode_Bayar: data.Metode_Bayar || 'Tunai',
          Uang_Bayar: Number(data.Uang_Bayar || 0),
          Kembalian: Number(data.Kembalian || 0),
        };
      });
      items.sort((a, b) => `${b.Tanggal} ${b.Jam}`.localeCompare(`${a.Tanggal} ${a.Jam}`));
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export function subscribeOwnerEmails(
  onData: (items: OwnerEmailEntry[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = 'ownerEmails';
  const q = query(collection(db, path), limit(50));
  return onSnapshot(
    q,
    (snapshot) => {
      const items: OwnerEmailEntry[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          email: String(data.email || d.id),
          addedByUid: String(data.addedByUid || ''),
        };
      });
      onData(items);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

// Owner Write Operations (validated to match blueprint & rules exactly)
export async function fsSaveMenu(item: MenuItem, uid: string): Promise<void> {
  const cleanId = item.ID_Menu.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  const path = `menus/${cleanId}`;
  try {
    await setDoc(doc(db, 'menus', cleanId), {
      ID_Menu: cleanId,
      Nama_Menu: item.Nama_Menu.trim().slice(0, 120),
      Kategori: item.Kategori,
      Harga: Math.max(0, Math.min(100000000, Math.round(item.Harga))),
      Status_Aktif: item.Status_Aktif === 'Habis' ? 'Habis' : 'Aktif',
      isCatalog: true,
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fsToggleMenuStatus(
  id: string,
  status: MenuStatus,
  uid: string
): Promise<void> {
  const path = `menus/${id}`;
  try {
    await updateDoc(doc(db, 'menus', id), {
      Status_Aktif: status === 'Habis' ? 'Habis' : 'Aktif',
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsDeleteMenu(id: string): Promise<void> {
  const path = `menus/${id}`;
  try {
    await deleteDoc(doc(db, 'menus', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fsSavePromo(item: PromoItem, uid: string): Promise<void> {
  const cleanId = item.ID_Promo.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  const cleanCode = item.Kode_Promo.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 40);
  const path = `promos/${cleanId}`;
  try {
    await setDoc(doc(db, 'promos', cleanId), {
      ID_Promo: cleanId,
      Kode_Promo: cleanCode,
      Nama_Promo: item.Nama_Promo.trim().slice(0, 120),
      Tipe_Diskon: item.Tipe_Diskon === 'Persentase' ? 'Persentase' : 'Nominal',
      Nilai_Diskon:
        item.Tipe_Diskon === 'Persentase'
          ? Math.max(0, Math.min(100, Math.round(item.Nilai_Diskon)))
          : Math.max(0, Math.min(100000000, Math.round(item.Nilai_Diskon))),
      Min_Belanja: Math.max(0, Math.min(100000000, Math.round(item.Min_Belanja || 0))),
      Status_Aktif: item.Status_Aktif === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
      isCatalog: true,
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fsTogglePromoStatus(
  id: string,
  status: PromoStatus,
  uid: string
): Promise<void> {
  const path = `promos/${id}`;
  try {
    await updateDoc(doc(db, 'promos', id), {
      Status_Aktif: status === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsDeletePromo(id: string): Promise<void> {
  const path = `promos/${id}`;
  try {
    await deleteDoc(doc(db, 'promos', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function fsSaveStoreSettings(
  settings: StoreSettings,
  gasUrl: string,
  uid: string
): Promise<void> {
  const path = 'settings/store';
  const pin = (settings.Owner_PIN || '1234').trim().slice(0, 12);
  try {
    await setDoc(doc(db, 'settings', 'store'), {
      Logo_URL: (settings.Logo_URL || '').trim().slice(0, 500),
      Owner_PIN: pin.length >= 4 ? pin : '1234',
      Alamat_Toko: (settings.Alamat_Toko || '').trim().slice(0, 200),
      Footer_Struk: (settings.Footer_Struk || '').trim().slice(0, 200),
      GAS_URL: (gasUrl || '').trim().slice(0, 500),
      updatedByUid: uid,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fsAddTransaction(
  tx: TransactionRecord,
  uid: string,
  email: string
): Promise<void> {
  const cleanId = tx.No_Invoice.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  const path = `transactions/${cleanId}`;
  try {
    await setDoc(doc(db, 'transactions', cleanId), {
      No_Invoice: cleanId,
      Tanggal: tx.Tanggal.slice(0, 10),
      Jam: tx.Jam.slice(0, 5),
      Shift: tx.Shift,
      Nama_Kasir: tx.Nama_Kasir.trim().slice(0, 80),
      cashierUid: uid,
      cashierEmail: email.trim().toLowerCase().slice(0, 160),
      Tipe_Pesanan: tx.Tipe_Pesanan,
      Meja_Area: tx.Meja_Area.trim().slice(0, 80),
      Detail_Item: tx.Detail_Item.trim().slice(0, 2000),
      Total_Qty: Math.max(1, Math.round(tx.Total_Qty)),
      Subtotal: Math.max(0, Math.round(tx.Subtotal)),
      Nama_Promo: (tx.Nama_Promo || '-').trim().slice(0, 160),
      Nilai_Diskon: Math.max(0, Math.round(tx.Nilai_Diskon)),
      Total_Akhir: Math.max(0, Math.round(tx.Total_Akhir)),
      Metode_Bayar: tx.Metode_Bayar,
      Uang_Bayar: Math.max(0, Math.round(tx.Uang_Bayar)),
      Kembalian: Math.max(0, Math.round(tx.Kembalian)),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fsAddOwnerEmail(email: string, uid: string): Promise<void> {
  const normalized = email.trim().toLowerCase().slice(0, 160);
  const path = `ownerEmails/${normalized}`;
  try {
    await setDoc(doc(db, 'ownerEmails', normalized), {
      email: normalized,
      addedByUid: uid,
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function fsRemoveOwnerEmail(email: string): Promise<void> {
  const normalized = email.trim().toLowerCase();
  if (normalized === ROOT_OWNER_EMAIL) return;
  const path = `ownerEmails/${normalized}`;
  try {
    await deleteDoc(doc(db, 'ownerEmails', normalized));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}
