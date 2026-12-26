'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUp,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  HeartPulse,
  LayoutGrid,
  List,
  Loader2,
  MapPin,
  Minus,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';
import { useAuth, useCart } from '@/components/Providers';
import {
  apiFetch,
  apiFetchWithMeta,
  fetchWithWakeupRetry,
  formatVND,
  readMenuCache,
  writeMenuCache,
} from '@/lib/api';
import { clearLockedBranch, saveLockedBranch } from '@/lib/branchContext';
import { saveGuestOrderRef } from '@/lib/guestOrders';
import { Branch, Category, Food, Order, PaymentMethod } from '@/lib/types';

function createUuid(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function normalizeVietnamese(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

const DELIVERY_SLOTS = [
  'Giao ngay / Sớm nhất',
  '11:00 - 11:30 (Bữa trưa)',
  '11:30 - 12:00 (Trưa)',
  '17:00 - 17:30 (Bữa chiều)',
  '17:30 - 18:00 (Tối)',
];

const PAGE_SIZE = 12;

export interface InitialMenuPayload {
  categories: Category[];
  foods: Food[];
  branches: Branch[];
}

export function QuickOrderClient({
  initialData = null,
  lockedBranch = null,
  requestedBranchCode,
}: {
  initialData?: InitialMenuPayload | null;
  lockedBranch?: Branch | null;
  requestedBranchCode?: string;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const {
    items: cartItems,
    totalCount,
    subtotal,
    shippingFee,
    totalAmount,
    addItem,
    updateQuantity,
    removeItem,
    clearCart,
  } = useCart();

  const hasInitial = Boolean(initialData && initialData.foods.length > 0);
  const [categories, setCategories] = useState<Category[]>(initialData?.categories || []);
  const [foods, setFoods] = useState<Food[]>(initialData?.foods || []);
  const [branches, setBranches] = useState<Branch[]>(initialData?.branches || []);
  const [activeBranch, setActiveBranch] = useState<Branch | null>(lockedBranch);
  const [selectedCat, setSelectedCat] = useState('all');
  const [search, setSearch] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'compact'>('grid');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [loadingMenu, setLoadingMenu] = useState(!hasInitial);
  const [syncingLive, setSyncingLive] = useState(true);
  const [wakeupAttempt, setWakeupAttempt] = useState(0);
  const [syncFailed, setSyncFailed] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [branchId, setBranchId] = useState(
    lockedBranch?.id || initialData?.branches?.[0]?.id || '',
  );
  const [receiverPhone, setReceiverPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [receiverName, setReceiverName] = useState('');
  const [deliverySlot, setDeliverySlot] = useState(DELIVERY_SLOTS[0]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('COD');
  const [note, setNote] = useState('');
  const [showMoreOptions, setShowMoreOptions] = useState(false);

  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const cartFingerprint = useMemo(
    () => cartItems.map((i) => `${i.foodId}:${i.quantity}`).join('|'),
    [cartItems],
  );
  const idempotencyKeyRef = useRef<string>(createUuid());

  useEffect(() => {
    idempotencyKeyRef.current = createUuid();
  }, [cartFingerprint]);

  useEffect(() => {
    const onScroll = () => setShowScrollTop(window.scrollY > 420);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (user) {
      setReceiverPhone((p) => p || user.phone);
      setReceiverName((p) => p || user.fullName);
      setDeliveryAddress((p) => p || user.address || '');
    }
  }, [user]);

  const resolveTargetBranch = useCallback(
    (branchList: Branch[]): Branch | null => {
      if (lockedBranch) return lockedBranch;
      const target = requestedBranchCode?.trim().toLowerCase();
      if (!target) return null;
      return (
        branchList.find(
          (b) => b.code.toLowerCase() === target || b.id.toLowerCase() === target,
        ) || null
      );
    },
    [lockedBranch, requestedBranchCode],
  );

  useEffect(() => {
    if (!requestedBranchCode) {
      clearLockedBranch();
      return;
    }
    const matched = resolveTargetBranch(branches);
    if (matched) {
      setActiveBranch(matched);
      setBranchId(matched.id);
      saveLockedBranch(matched);
    }
  }, [requestedBranchCode, branches, resolveTargetBranch]);

  const loadLiveMenu = useCallback(
    (signal: AbortSignal) => {
      setSyncingLive(true);
      setSyncFailed(false);
      setWakeupAttempt(0);

      fetchWithWakeupRetry(
        () =>
          Promise.all([
            apiFetch<Category[]>('/menu/categories', { signal }),
            apiFetch<{ items: Food[] }>('/menu/foods?limit=100', { signal }),
            apiFetch<Branch[]>('/branches', { signal }),
          ]),
        {
          signal,
          maxAttempts: 18,
          delayMs: 3500,
          onRetry: (attempt) => setWakeupAttempt(attempt),
        },
      )
        .then(([cats, foodsRes, branchList]) => {
          if (signal.aborted) return;
          setCategories(cats);
          setFoods(foodsRes.items);
          setBranches(branchList);
          const matched = resolveTargetBranch(branchList);
          if (matched) {
            setActiveBranch(matched);
            setBranchId(matched.id);
            saveLockedBranch(matched);
          } else if (branchList.length > 0 && !requestedBranchCode) {
            setBranchId((prev) => prev || branchList[0].id);
          }
          writeMenuCache({ categories: cats, foods: foodsRes.items, branches: branchList });
          setWakeupAttempt(0);
          setSyncFailed(false);
        })
        .catch((err) => {
          if (signal.aborted || err?.name === 'AbortError') return;
          setSyncFailed(true);
        })
        .finally(() => {
          if (signal.aborted) return;
          setLoadingMenu(false);
          setSyncingLive(false);
        });
    },
    [resolveTargetBranch, requestedBranchCode],
  );

  useEffect(() => {
    // Hydrate from browser cache immediately if SSR initialData wasn't available
    if (!hasInitial) {
      const cached = readMenuCache();
      if (cached) {
        setCategories(cached.categories);
        setFoods(cached.foods);
        setBranches(cached.branches);
        const matched = resolveTargetBranch(cached.branches);
        if (matched) {
          setActiveBranch(matched);
          setBranchId(matched.id);
          saveLockedBranch(matched);
        } else if (cached.branches.length > 0 && !requestedBranchCode) {
          setBranchId((prev) => prev || cached.branches[0].id);
        }
        setLoadingMenu(false);
      }
    }

    const controller = new AbortController();
    loadLiveMenu(controller.signal);
    return () => controller.abort();
  }, [hasInitial, loadLiveMenu, reloadNonce, resolveTargetBranch, requestedBranchCode]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [selectedCat, search]);

  const filteredFoods = useMemo(() => {
    const q = normalizeVietnamese(search.trim());
    return foods.filter((f) => {
      const matchCat =
        selectedCat === 'all'
          ? true
          : selectedCat === 'featured'
          ? f.isFeatured
          : f.category?.slug === selectedCat;
      const matchSearch =
        !q ||
        normalizeVietnamese(f.name).includes(q) ||
        normalizeVietnamese(f.description).includes(q);
      return matchCat && matchSearch;
    });
  }, [foods, selectedCat, search]);

  const visibleFoods = useMemo(
    () => filteredFoods.slice(0, visibleCount),
    [filteredFoods, visibleCount],
  );

  const remainingCount = Math.max(0, filteredFoods.length - visibleFoods.length);

  const getCartQty = (foodId: string) =>
    cartItems.find((i) => i.foodId === foodId)?.quantity || 0;

  const handleQuickOrderSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');

    if (cartItems.length === 0) {
      setError('Vui lòng chọn ít nhất 1 phần ăn.');
      return;
    }

    const cleanPhone = receiverPhone.replace(/\s+/g, '').trim();
    if (cleanPhone.length < 9) {
      setError('Vui lòng nhập số điện thoại hợp lệ (tối thiểu 9 chữ số) để liên hệ giao cơm.');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = user ? '/orders' : '/orders/guest';
      const { data: order } = await apiFetchWithMeta<Order>(endpoint, {
        method: 'POST',
        headers: {
          'Idempotency-Key': idempotencyKeyRef.current,
        },
        body: JSON.stringify({
          branchId: activeBranch?.id || branchId || undefined,
          branchCode: activeBranch?.code || requestedBranchCode || undefined,
          items: cartItems.map((i) => ({
            foodId: i.foodId,
            quantity: i.quantity,
            note: i.note,
          })),
          receiverPhone: cleanPhone,
          receiverName: receiverName.trim() || undefined,
          deliveryAddress: deliveryAddress.trim() || undefined,
          deliverySlot,
          paymentMethod,
          note: note.trim() || undefined,
        }),
      });

      if (!user && order.guestAccessToken) {
        saveGuestOrderRef({
          id: order.id,
          orderCode: order.orderCode,
          guestAccessToken: order.guestAccessToken,
          phone: cleanPhone,
          totalAmount: order.totalAmount,
          createdAt: order.createdAt,
        });
      }

      clearCart();
      setMobileSheetOpen(false);
      const tokenQuery = order.guestAccessToken
        ? `?token=${encodeURIComponent(order.guestAccessToken)}`
        : '';
      router.push(`/orders/${order.id}${tokenQuery}`);
    } catch (err: any) {
      const isWarming =
        err?.status === 502 ||
        err?.status === 503 ||
        err?.status === 504 ||
        err instanceof TypeError;
      setError(
        isWarming
          ? 'Máy chủ bếp đang khởi động lại sau thời gian nghỉ. Vui lòng đợi vài giây rồi bấm Đặt món lại nhé!'
          : err.message || 'Không thể đặt món, vui lòng thử lại.',
      );
      if (err.status === 409) {
        idempotencyKeyRef.current = createUuid();
      }
      setSubmitting(false);
    }
  };

  const renderOrderForm = (isMobileSheet = false) => (
    <form onSubmit={handleQuickOrderSubmit} className="space-y-4">
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <h2 className="font-extrabold text-base sm:text-lg text-[#115D3F] flex items-center gap-2">
          <ShoppingBag className="w-5 h-5 text-[#72AC48]" />
          Đơn đặt phần ăn ({totalCount})
        </h2>
        <div className="flex items-center gap-3">
          {cartItems.length > 0 && (
            <button
              type="button"
              onClick={clearCart}
              className="text-xs font-semibold text-red-600 hover:underline py-1"
            >
              Xóa hết
            </button>
          )}
          {isMobileSheet && (
            <button
              type="button"
              onClick={() => setMobileSheetOpen(false)}
              className="p-2 rounded-xl bg-slate-100 text-slate-600"
              aria-label="Đóng"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {activeBranch && (
        <div className="px-3 py-2 rounded-xl bg-[#E6F4EA] border border-[#B8DEC4] flex items-center gap-2 text-xs text-[#115D3F]">
          <MapPin className="w-4 h-4 text-[#5C9334] shrink-0" />
          <div className="min-w-0">
            <span className="font-semibold">Đặt tại chi nhánh: </span>
            <strong className="font-extrabold">{activeBranch.name}</strong>
          </div>
        </div>
      )}

      {!loadingMenu && !syncingLive && requestedBranchCode && !activeBranch && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs">
          Mã chi nhánh <strong>{requestedBranchCode}</strong> không tồn tại hoặc tạm ngưng. Đơn sẽ chuyển về bếp mặc định.
        </div>
      )}

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {cartItems.length === 0 ? (
        <div className="py-6 text-center bg-[#F5FBF6] rounded-xl border border-dashed border-[#B8DEC4] space-y-1">
          <p className="text-sm font-bold text-[#115D3F]">Chưa chọn món ăn nào</p>
          <p className="text-xs text-slate-500">
            Bấm &quot;+ Thêm&quot; ở thực đơn để thêm suất ăn
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100 max-h-48 sm:max-h-56 overflow-y-auto pr-1">
          {cartItems.map((item) => (
            <div key={item.foodId} className="py-2.5 flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-bold text-slate-900 line-clamp-1">{item.name}</p>
                <p className="text-xs text-[#115D3F] font-semibold">
                  {formatVND(item.price * item.quantity)}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <div className="flex items-center border border-slate-200 rounded-xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => updateQuantity(item.foodId, item.quantity - 1)}
                    className="w-9 h-9 flex items-center justify-center hover:bg-slate-100"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="px-2.5 text-sm font-bold">{item.quantity}</span>
                  <button
                    type="button"
                    onClick={() => updateQuantity(item.foodId, item.quantity + 1)}
                    className="w-9 h-9 flex items-center justify-center hover:bg-slate-100"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => removeItem(item.foodId)}
                  className="w-9 h-9 flex items-center justify-center text-slate-400 hover:text-red-600"
                  aria-label="Xóa món"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Required Phone Input */}
      <div className="space-y-3 pt-2 border-t border-slate-100">
        <div>
          <label className="block text-xs font-extrabold text-[#115D3F] uppercase tracking-wider mb-1.5">
            Số điện thoại nhận món <span className="text-red-600">* Bắt buộc</span>
          </label>
          <div className="relative">
            <Phone className="w-4 h-4 text-[#72AC48] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="tel"
              inputMode="tel"
              required
              value={receiverPhone}
              onChange={(e) => setReceiverPhone(e.target.value)}
              placeholder="Nhập SĐT (VD: 0909 123 456)"
              className="w-full pl-10 pr-3.5 py-3 rounded-xl border-2 border-[#B8DEC4] focus:outline-none focus:border-[#115D3F] text-base font-bold text-slate-900 bg-white min-h-[48px]"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            Khoa / Phòng / Giường bệnh <span className="text-slate-400">(Không bắt buộc)</span>
          </label>
          <input
            value={deliveryAddress}
            onChange={(e) => setDeliveryAddress(e.target.value)}
            placeholder="VD: Khoa Nội - Phòng 302 - Giường 4"
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-[#115D3F] text-base sm:text-sm min-h-[44px]"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            Ghi chú cho bếp <span className="text-slate-400">(Không bắt buộc)</span>
          </label>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="VD: Ít muối, cháo loãng, giao cổng..."
            className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-[#115D3F] text-base sm:text-sm min-h-[44px]"
          />
        </div>

        <button
          type="button"
          onClick={() => setShowMoreOptions(!showMoreOptions)}
          className="text-xs font-bold text-[#115D3F] hover:underline py-1"
        >
          {showMoreOptions
            ? '▲ Ẩn tùy chọn thêm'
            : '▼ Tùy chọn thêm (Tên, giờ giao, thanh toán QR...)'}
        </button>

        {showMoreOptions && (
          <div className="p-3 rounded-xl bg-[#F5FBF6] border border-[#DCECE0] space-y-2.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Tên bệnh nhân / Người nhận (Không bắt buộc)
              </label>
              <input
                value={receiverName}
                onChange={(e) => setReceiverName(e.target.value)}
                placeholder="VD: Bác Tư / Cô Lan"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm min-h-[42px]"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Khung giờ nhận
              </label>
              <select
                value={deliverySlot}
                onChange={(e) => setDeliverySlot(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 bg-white text-sm min-h-[42px]"
              >
                {DELIVERY_SLOTS.map((slot) => (
                  <option key={slot} value={slot}>
                    {slot}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Thanh toán
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentMethod('COD')}
                  className={`py-2.5 px-2 rounded-lg text-xs font-bold border ${
                    paymentMethod === 'COD'
                      ? 'bg-[#115D3F] text-white border-[#115D3F]'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  Tiền mặt (COD)
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('BANK_TRANSFER')}
                  className={`py-2.5 px-2 rounded-lg text-xs font-bold border ${
                    paymentMethod === 'BANK_TRANSFER'
                      ? 'bg-[#115D3F] text-white border-[#115D3F]'
                      : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  Chuyển khoản QR
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Totals & Primary Submit Button */}
      <div className="border-t border-slate-200 pt-3 space-y-1.5 text-sm">
        <div className="flex justify-between text-slate-500 text-xs">
          <span>Tạm tính</span>
          <span>{formatVND(subtotal)}</span>
        </div>
        <div className="flex justify-between text-slate-500 text-xs">
          <span>Phí giao (miễn phí đơn ≥ 150k)</span>
          <span>{shippingFee === 0 ? 'Miễn phí' : formatVND(shippingFee)}</span>
        </div>
        <div className="flex justify-between items-baseline text-lg font-extrabold text-[#115D3F] pt-1">
          <span>Tổng thanh toán</span>
          <span>{formatVND(totalAmount)}</span>
        </div>
      </div>

      <button
        type="submit"
        disabled={submitting || cartItems.length === 0}
        className="w-full py-3.5 px-4 rounded-xl bg-[#115D3F] hover:bg-[#0D4A32] active:scale-[0.99] text-white font-extrabold text-base flex items-center justify-center gap-2 shadow-md transition-all disabled:opacity-50 min-h-[52px]"
      >
        <CheckCircle2 className="w-5 h-5" />
        {submitting
          ? 'Đang gửi đơn xuống Bếp...'
          : `ĐẶT PHẦN ĂN NGAY ${totalAmount > 0 ? `(${formatVND(totalAmount)})` : ''}`}
      </button>

      <p className="text-[11px] text-slate-500 flex items-center justify-center gap-1">
        <ShieldCheck className="w-3.5 h-3.5 text-[#72AC48]" />
        {user
          ? `Đang đặt dưới tài khoản ${user.fullName}`
          : 'Đặt cơm nhanh chóng · Giao tận giường bệnh'}
      </p>
    </form>
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#F6FAF7]">
      <Navbar />

      {/* Ultra-compact Banner */}
      <section className="safco-gradient text-white">
        <div className="max-w-7xl mx-auto px-3.5 sm:px-6 py-3 sm:py-5 flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div className="space-y-0.5">
            <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-[#C5F29E]">
              <HeartPulse className="w-3.5 h-3.5" />
              {activeBranch
                ? `CHI NHÁNH: ${activeBranch.name.toUpperCase()} (${activeBranch.code})`
                : 'SAFCO FINE FOODS · SUẤT ĂN DINH DƯỠNG CHUẨN SẠCH'}
            </div>
            <h1 className="text-lg sm:text-2xl font-extrabold leading-snug">
              Bữa ăn ấm nóng, trọn vị yêu thương
            </h1>
          </div>

          <div className="hidden md:flex items-center gap-2.5 shrink-0">
            <Link
              href="/orders"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white text-[#115D3F] font-bold text-sm hover:bg-emerald-50 transition-colors shadow-sm"
            >
              <ClipboardList className="w-4 h-4" />
              Tra cứu đơn theo SĐT
            </Link>
          </div>
        </div>
      </section>

      {/* Main Workspace */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 py-3.5 sm:py-6 pb-28 lg:pb-10 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* LEFT: Menu Selection */}
        <section className="lg:col-span-7 xl:col-span-8 space-y-3">
          {/* Sticky Search, View Mode Toggle & Swipeable Categories */}
          <div className="safco-card p-2.5 sm:p-3 space-y-2.5 sticky top-14 sm:top-16 z-20 bg-white/95 backdrop-blur">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm món không dấu: com suon, chao..."
                  className="w-full pl-9 pr-8 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-[#115D3F] text-base sm:text-sm min-h-[42px]"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    aria-label="Xóa tìm kiếm"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>

              {/* Compact vs 2-Col Grid Toggle */}
              <div className="flex items-center bg-[#F5FBF6] border border-[#DCECE0] rounded-xl p-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  title="Xem dạng lưới 2 cột"
                  className={`p-2 rounded-lg transition-colors min-h-[36px] min-w-[36px] flex items-center justify-center ${
                    viewMode === 'grid'
                      ? 'bg-[#115D3F] text-white'
                      : 'text-slate-600 hover:text-[#115D3F]'
                  }`}
                >
                  <LayoutGrid className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('compact')}
                  title="Xem danh sách gọn"
                  className={`p-2 rounded-lg transition-colors min-h-[36px] min-w-[36px] flex items-center justify-center ${
                    viewMode === 'compact'
                      ? 'bg-[#115D3F] text-white'
                      : 'text-slate-600 hover:text-[#115D3F]'
                  }`}
                >
                  <List className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              <button
                type="button"
                onClick={() => setSelectedCat('all')}
                className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 min-h-[34px] transition-colors ${
                  selectedCat === 'all'
                    ? 'bg-[#115D3F] text-white'
                    : 'bg-[#F5FBF6] border border-[#DCECE0] text-slate-700'
                }`}
              >
                Tất cả ({foods.length})
              </button>
              <button
                type="button"
                onClick={() => setSelectedCat('featured')}
                className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 min-h-[34px] transition-colors ${
                  selectedCat === 'featured'
                    ? 'bg-[#115D3F] text-white'
                    : 'bg-[#F5FBF6] border border-[#DCECE0] text-slate-700'
                }`}
              >
                ⭐ Bán chạy
              </button>
              {categories.map((cat) => (
                <button
                  type="button"
                  key={cat.id}
                  onClick={() => setSelectedCat(cat.slug)}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap shrink-0 min-h-[34px] transition-colors flex items-center gap-1 ${
                    selectedCat === cat.slug
                      ? 'bg-[#115D3F] text-white'
                      : 'bg-[#F5FBF6] border border-[#DCECE0] text-slate-700'
                  }`}
                >
                  <span>{cat.icon || '🍱'}</span>
                  <span>{cat.name}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Non-blocking live sync / wake-up indicator when menu already visible */}
          {foods.length > 0 && wakeupAttempt > 0 && syncingLive && (
            <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center justify-between gap-2">
              <span className="flex items-center gap-2 font-medium">
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                Đang đánh thức máy chủ bếp để cập nhật tồn kho mới nhất (lượt {wakeupAttempt})...
              </span>
            </div>
          )}

          {/* Count Summary Strip */}
          {!loadingMenu && foods.length > 0 && (
            <div className="flex items-center justify-between px-1 text-xs text-slate-500">
              <span>
                Đang hiện <strong>{visibleFoods.length}</strong> / {filteredFoods.length} món
              </span>
              {remainingCount > 0 && (
                <button
                  type="button"
                  onClick={() => setVisibleCount(filteredFoods.length)}
                  className="font-bold text-[#115D3F] hover:underline"
                >
                  Xem tất cả ({filteredFoods.length})
                </button>
              )}
            </div>
          )}

          {/* Dishes Display */}
          {loadingMenu ? (
            <div className="space-y-3">
              {wakeupAttempt > 0 && (
                <div className="safco-card p-4 bg-emerald-50/70 border-[#B8DEC4] flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 text-xs sm:text-sm text-[#115D3F] font-semibold">
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>
                      Máy chủ bếp SAFCO đang khởi động lại (lần thử {wakeupAttempt}/18). Thực đơn sẽ tự hiện ngay khi sẵn sàng...
                    </span>
                  </div>
                </div>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {[...Array(6)].map((_, i) => (
                  <div key={i} className="safco-card h-44 animate-pulse bg-emerald-50/50" />
                ))}
              </div>
            </div>
          ) : foods.length === 0 && syncFailed ? (
            <div className="safco-card p-10 text-center space-y-3">
              <p className="text-sm font-bold text-slate-800">
                Máy chủ bếp đang khởi động chậm hơn dự kiến
              </p>
              <p className="text-xs text-slate-500">
                Bấm nút bên dưới để kết nối lại ngay lập tức.
              </p>
              <button
                type="button"
                onClick={() => setReloadNonce((n) => n + 1)}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#115D3F] text-white text-xs font-bold hover:bg-[#0D4A32]"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Thử tải lại ngay
              </button>
            </div>
          ) : filteredFoods.length === 0 ? (
            <div className="safco-card p-10 text-center space-y-2">
              <p className="text-sm font-bold text-slate-700">Không tìm thấy món phù hợp</p>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setSelectedCat('all');
                }}
                className="text-xs font-bold text-[#115D3F] underline"
              >
                Xem lại tất cả món
              </button>
            </div>
          ) : viewMode === 'grid' ? (
            /* 2-COLUMN COMPACT GRID ON MOBILE (3 cols on sm+) */
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3.5">
              {visibleFoods.map((food) => {
                const qtyInCart = getCartQty(food.id);
                const outOfStock = food.stock <= 0 || !food.isAvailable;

                return (
                  <div
                    key={food.id}
                    className={`safco-card overflow-hidden flex flex-col justify-between transition-all ${
                      qtyInCart > 0 ? 'border-[#115D3F] ring-1 ring-[#72AC48]' : ''
                    }`}
                  >
                    <div>
                      <Link
                        href={`/menu/${food.slug}`}
                        className="relative block h-24 sm:h-28 bg-emerald-50 overflow-hidden"
                      >
                        <img
                          src={food.imageUrl}
                          alt={food.name}
                          loading="lazy"
                          decoding="async"
                          className="w-full h-full object-cover"
                        />
                        {outOfStock && (
                          <div className="absolute inset-0 bg-slate-900/60 flex items-center justify-center">
                            <span className="px-2 py-0.5 rounded bg-white text-[11px] font-bold text-slate-900">
                              Hết suất
                            </span>
                          </div>
                        )}
                        {!outOfStock && food.stock <= 5 && (
                          <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-amber-500 text-white text-[10px] font-bold shadow">
                            Còn {food.stock}
                          </span>
                        )}
                        {qtyInCart > 0 && (
                          <span className="absolute top-1.5 left-1.5 min-w-6 h-6 px-1.5 rounded-full bg-[#115D3F] text-white text-xs font-extrabold flex items-center justify-center shadow">
                            {qtyInCart}
                          </span>
                        )}
                      </Link>

                      <div className="p-2.5 pb-1.5">
                        <Link href={`/menu/${food.slug}`}>
                          <h3 className="font-bold text-[13px] sm:text-sm text-slate-900 hover:text-[#115D3F] line-clamp-2 leading-snug min-h-[2.4em]">
                            {food.name}
                          </h3>
                        </Link>
                      </div>
                    </div>

                    <div className="px-2.5 pb-2.5 pt-1 space-y-2">
                      <div className="flex items-baseline justify-between gap-1">
                        <span className="text-sm sm:text-base font-extrabold text-[#115D3F]">
                          {formatVND(food.price)}
                        </span>
                        {food.calories && (
                          <span className="text-[10px] text-slate-400">{food.calories} kcal</span>
                        )}
                      </div>

                      {outOfStock ? (
                        <div className="w-full py-2 text-center rounded-xl bg-slate-100 text-slate-400 text-xs font-bold">
                          Hết món
                        </div>
                      ) : qtyInCart === 0 ? (
                        <button
                          type="button"
                          onClick={() => addItem(food, 1)}
                          className="w-full py-2 rounded-xl bg-[#E6F4EA] hover:bg-[#115D3F] text-[#115D3F] hover:text-white active:scale-95 text-xs font-extrabold flex items-center justify-center gap-1 transition-all min-h-[38px]"
                        >
                          <Plus className="w-3.5 h-3.5" /> Thêm
                        </button>
                      ) : (
                        <div className="flex items-center justify-between bg-[#115D3F] text-white rounded-xl overflow-hidden min-h-[38px]">
                          <button
                            type="button"
                            onClick={() => updateQuantity(food.id, qtyInCart - 1)}
                            className="w-10 h-9 flex items-center justify-center hover:bg-[#0D4A32]"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="text-xs font-extrabold">{qtyInCart}</span>
                          <button
                            type="button"
                            onClick={() => updateQuantity(food.id, qtyInCart + 1)}
                            className="w-10 h-9 flex items-center justify-center hover:bg-[#0D4A32]"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            /* ULTRA-COMPACT LIST MODE */
            <div className="safco-card divide-y divide-slate-100 overflow-hidden">
              {visibleFoods.map((food) => {
                const qtyInCart = getCartQty(food.id);
                const outOfStock = food.stock <= 0 || !food.isAvailable;

                return (
                  <div
                    key={food.id}
                    className={`p-2.5 sm:p-3 flex items-center gap-3 ${
                      qtyInCart > 0 ? 'bg-[#F5FBF6]' : ''
                    }`}
                  >
                    <Link
                      href={`/menu/${food.slug}`}
                      className="w-14 h-14 rounded-xl overflow-hidden bg-emerald-50 shrink-0 relative"
                    >
                      <img
                        src={food.imageUrl}
                        alt={food.name}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover"
                      />
                    </Link>

                    <div className="flex-1 min-w-0">
                      <Link href={`/menu/${food.slug}`}>
                        <h3 className="font-bold text-sm text-slate-900 hover:text-[#115D3F] line-clamp-1">
                          {food.name}
                        </h3>
                      </Link>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-sm font-extrabold text-[#115D3F]">
                          {formatVND(food.price)}
                        </span>
                        {food.stock > 0 && food.stock <= 5 && (
                          <span className="text-[10px] font-bold text-amber-600">
                            (Còn {food.stock})
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0">
                      {outOfStock ? (
                        <span className="text-xs font-semibold text-slate-400">Hết</span>
                      ) : qtyInCart === 0 ? (
                        <button
                          type="button"
                          onClick={() => addItem(food, 1)}
                          className="w-10 h-10 rounded-xl bg-[#115D3F] text-white flex items-center justify-center active:scale-95"
                          aria-label={`Thêm ${food.name}`}
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      ) : (
                        <div className="flex items-center bg-[#E6F4EA] border border-[#72AC48] rounded-xl overflow-hidden">
                          <button
                            type="button"
                            onClick={() => updateQuantity(food.id, qtyInCart - 1)}
                            className="w-9 h-9 flex items-center justify-center text-[#115D3F]"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="px-2 text-xs font-extrabold text-[#115D3F]">
                            {qtyInCart}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateQuantity(food.id, qtyInCart + 1)}
                            className="w-9 h-9 flex items-center justify-center text-[#115D3F]"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Progressive Load More Button */}
          {remainingCount > 0 && (
            <div className="pt-2 flex justify-center">
              <button
                type="button"
                onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                className="px-6 py-3 rounded-xl border-2 border-[#115D3F] bg-white text-[#115D3F] hover:bg-[#E6F4EA] font-bold text-sm transition-colors"
              >
                Xem thêm {Math.min(PAGE_SIZE, remainingCount)} món (còn {remainingCount} món)
              </button>
            </div>
          )}
        </section>

        {/* RIGHT: Desktop Sticky Panel */}
        <aside className="hidden lg:block lg:col-span-5 xl:col-span-4 lg:sticky lg:top-20">
          <div className="safco-card p-5">{renderOrderForm(false)}</div>
        </aside>
      </main>

      {/* Scroll to Top Button */}
      {showScrollTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Lên đầu trang"
          className="fixed right-3.5 bottom-20 lg:bottom-6 z-30 w-10 h-10 rounded-full bg-white border border-[#B8DEC4] text-[#115D3F] shadow-md flex items-center justify-center hover:bg-[#E6F4EA]"
        >
          <ArrowUp className="w-4 h-4" />
        </button>
      )}

      {/* Mobile Sticky Bottom CTA Bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur border-t border-[#DCECE0] px-3.5 pt-2.5 pb-safe shadow-[0_-4px_20px_rgba(17,93,63,0.10)]">
        {totalCount === 0 ? (
          <div className="flex items-center justify-between gap-3 py-1">
            <p className="text-xs font-semibold text-slate-600">
              Chọn phần ăn bên trên để đặt giao tận giường
            </p>
            <Link
              href="/orders"
              className="px-3.5 py-2 rounded-xl bg-[#E6F4EA] text-[#115D3F] text-xs font-bold shrink-0"
            >
              Tra cứu đơn
            </Link>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setMobileSheetOpen(true)}
              className="text-left min-w-0"
            >
              <p className="text-xs font-semibold text-[#5C9334]">
                {totalCount} phần ăn đã chọn
              </p>
              <p className="text-lg font-extrabold text-[#115D3F] leading-tight">
                {formatVND(totalAmount)}
              </p>
            </button>
            <button
              type="button"
              onClick={() => setMobileSheetOpen(true)}
              className="px-5 py-3 rounded-xl bg-[#115D3F] active:bg-[#0D4A32] text-white text-sm font-extrabold flex items-center gap-1.5 shadow min-h-[48px] shrink-0"
            >
              <span>Đặt ngay</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Mobile Slide-Up Bottom Sheet Order Drawer */}
      {mobileSheetOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex flex-col justify-end bg-slate-900/55 backdrop-blur-xs">
          <div
            className="flex-1"
            onClick={() => !submitting && setMobileSheetOpen(false)}
          />
          <div className="bg-white rounded-t-3xl max-h-[90vh] overflow-y-auto p-4 pb-safe shadow-2xl border-t border-[#DCECE0]">
            <div className="w-12 h-1.5 bg-slate-200 rounded-full mx-auto mb-3" />
            {renderOrderForm(true)}
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}
