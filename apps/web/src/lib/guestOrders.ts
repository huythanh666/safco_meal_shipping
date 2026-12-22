export interface StoredGuestOrder {
  id: string;
  orderCode: string;
  guestAccessToken: string;
  phone: string;
  totalAmount: number;
  createdAt: string;
}

const STORAGE_KEY = 'safco_guest_orders';

export function saveGuestOrderRef(entry: StoredGuestOrder) {
  if (typeof window === 'undefined') return;
  try {
    const prev = getGuestOrderRefs().filter((o) => o.id !== entry.id);
    const next = [entry, ...prev].slice(0, 20);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota issues
  }
}

export function getGuestOrderRefs(): StoredGuestOrder[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as StoredGuestOrder[]) : [];
  } catch {
    return [];
  }
}

export function findGuestTokenByOrderId(orderId: string): string | null {
  return getGuestOrderRefs().find((o) => o.id === orderId)?.guestAccessToken || null;
}
