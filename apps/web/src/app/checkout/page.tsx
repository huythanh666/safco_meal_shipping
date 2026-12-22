'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Building2, CheckCircle2, Lock, ShieldCheck, Tag } from 'lucide-react';
import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';
import { useAuth, useCart } from '@/components/Providers';
import { apiFetch, apiFetchWithMeta, formatVND } from '@/lib/api';
import { saveGuestOrderRef } from '@/lib/guestOrders';
import { Branch, Order, PaymentMethod } from '@/lib/types';

const DELIVERY_SLOTS = [
  'Giao ngay / Sớm nhất',
  '11:00 - 11:30 (Trưa sớm)',
  '11:30 - 12:00 (Giờ trưa cao điểm)',
  '12:00 - 12:30 (Trưa muộn)',
  '17:00 - 17:30 (Chiều)',
  '17:30 - 18:00 (Tối)',
];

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

export default function CheckoutPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { items, subtotal, shippingFee, clearCart } = useCart();

  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchId, setBranchId] = useState('');
  const [receiverName, setReceiverName] = useState('');
  const [receiverPhone, setReceiverPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliverySlot, setDeliverySlot] = useState(DELIVERY_SLOTS[0]);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('COD');
  const [note, setNote] = useState('');

  const [promoCode, setPromoCode] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<{
    code: string;
    name: string;
    discountAmount: number;
  } | null>(null);
  const [promoError, setPromoError] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [replayNotice, setReplayNotice] = useState('');

  const cartFingerprint = useMemo(
    () => items.map((i) => `${i.foodId}:${i.quantity}`).join('|'),
    [items],
  );
  const idempotencyKeyRef = useRef<string>(createUuid());
  const [idempotencyKeyDisplay, setIdempotencyKeyDisplay] = useState<string>('');

  useEffect(() => {
    const nextKey = createUuid();
    idempotencyKeyRef.current = nextKey;
    setIdempotencyKeyDisplay(nextKey);
  }, [cartFingerprint]);

  useEffect(() => {
    apiFetch<Branch[]>('/branches')
      .then((list) => {
        setBranches(list);
        if (list.length > 0 && !branchId) {
          setBranchId(list[0].id);
        }
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (user) {
      setReceiverName((prev) => prev || user.fullName);
      setReceiverPhone((prev) => prev || user.phone);
      setDeliveryAddress((prev) => prev || user.address || '');
    }
  }, [user]);

  const handleApplyPromo = async () => {
    setPromoError('');
    if (!promoCode.trim()) return;
    try {
      const res = await apiFetch<{ code: string; name: string; discountAmount: number }>(
        `/menu/promotions/validate?code=${encodeURIComponent(
          promoCode.trim(),
        )}&subtotal=${subtotal}&branchId=${branchId}`,
      );
      setAppliedPromo(res);
    } catch (err: any) {
      setAppliedPromo(null);
      setPromoError(err.message || 'Mã khuyến mãi không hợp lệ');
    }
  };

  const discountAmount = appliedPromo?.discountAmount ?? 0;
  const finalTotal = Math.max(0, subtotal + shippingFee - discountAmount);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setError('');
    setReplayNotice('');

    const cleanPhone = receiverPhone.replace(/\s+/g, '').trim();
    if (cleanPhone.length < 9) {
      setError('Vui lòng nhập số điện thoại hợp lệ (tối thiểu 9 chữ số).');
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = user ? '/orders' : '/orders/guest';
      const { data: order, headers } = await apiFetchWithMeta<Order>(endpoint, {
        method: 'POST',
        headers: {
          'Idempotency-Key': idempotencyKeyRef.current,
        },
        body: JSON.stringify({
          branchId: branchId || undefined,
          items: items.map((i) => ({
            foodId: i.foodId,
            quantity: i.quantity,
            note: i.note,
          })),
          receiverName: receiverName.trim() || undefined,
          receiverPhone: cleanPhone,
          deliveryAddress: deliveryAddress.trim() || undefined,
          deliverySlot,
          paymentMethod,
          promoCode: appliedPromo?.code || undefined,
          note: note.trim() || undefined,
        }),
      });

      if (headers.get('X-Idempotent-Replay') === 'true') {
        setReplayNotice('Hệ thống đã phát hiện yêu cầu trùng và giữ nguyên đơn hàng duy nhất.');
      }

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
      const tokenQuery = order.guestAccessToken
        ? `?token=${encodeURIComponent(order.guestAccessToken)}`
        : '';
      router.push(`/orders/${order.id}${tokenQuery}`);
    } catch (err: any) {
      setError(err.message || 'Không thể đặt hàng, vui lòng thử lại');
      if (err.status === 409) {
        const nextKey = createUuid();
        idempotencyKeyRef.current = nextKey;
        setIdempotencyKeyDisplay(nextKey);
      }
      setSubmitting(false);
    }
  };

  if (authLoading) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-1 p-10 text-center text-slate-500">Đang tải thông tin thanh toán...</main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#115D3F]">
              Thanh toán đơn hàng
            </h1>
            {!user && (
              <p className="text-xs text-[#5C9334] font-semibold mt-0.5">
                Không cần đăng nhập — chỉ bắt buộc nhập Số điện thoại
              </p>
            )}
          </div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#E6F4EA] text-[#115D3F] text-xs font-semibold">
            <Lock className="w-3.5 h-3.5" />
            Chống trùng đơn: {idempotencyKeyDisplay.slice(0, 8)}...
          </div>
        </div>

        {items.length === 0 ? (
          <div className="safco-card p-8 text-center space-y-3">
            <p className="font-bold text-slate-800">Chưa có món ăn trong giỏ hàng.</p>
            <Link href="/" className="text-sm font-bold text-[#115D3F] hover:underline">
              Quay lại chọn món ngay
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 space-y-5">
              {error && (
                <div className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-start gap-2.5">
                  <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}
              {replayNotice && (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm flex items-start gap-2.5">
                  <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                  <span>{replayNotice}</span>
                </div>
              )}

              <div className="safco-card p-5 space-y-3">
                <h2 className="font-extrabold text-lg text-[#115D3F] flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-[#72AC48]" /> 1. Chọn Bếp phục vụ (Không bắt buộc)
                </h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {branches.map((b) => (
                    <button
                      type="button"
                      key={b.id}
                      onClick={() => {
                        setBranchId(b.id);
                        setAppliedPromo(null);
                      }}
                      className={`p-3 rounded-xl border text-left transition-all ${
                        branchId === b.id
                          ? 'border-[#115D3F] bg-[#E6F4EA] ring-1 ring-[#115D3F]'
                          : 'border-slate-200 hover:border-[#72AC48]'
                      }`}
                    >
                      <p className="font-bold text-xs text-[#115D3F]">{b.code}</p>
                      <p className="font-semibold text-sm text-slate-900 mt-0.5">{b.name}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div className="safco-card p-5 space-y-4">
                <h2 className="font-extrabold text-lg text-[#115D3F]">2. Thông tin nhận món</h2>

                {user?.addresses && user.addresses.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {user.addresses.map((addr) => (
                      <button
                        type="button"
                        key={addr.id}
                        onClick={() => {
                          setReceiverName(addr.receiverName);
                          setReceiverPhone(addr.phone);
                          setDeliveryAddress(addr.fullAddress);
                        }}
                        className="px-3 py-1.5 rounded-lg border border-[#D5E8DA] bg-[#F5FBF6] hover:bg-[#E6F4EA] text-xs font-semibold text-[#115D3F]"
                      >
                        Địa chỉ đã lưu: {addr.label}
                      </button>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-bold text-[#115D3F] mb-1">
                      Số điện thoại <span className="text-red-600">* Bắt buộc</span>
                    </label>
                    <input
                      type="tel"
                      inputMode="tel"
                      required
                      value={receiverPhone}
                      onChange={(e) => setReceiverPhone(e.target.value)}
                      placeholder="VD: 0909 123 456"
                      className="w-full px-3.5 py-2.5 rounded-xl border-2 border-[#B8DEC4] focus:outline-none focus:border-[#115D3F] font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">
                      Người nhận <span className="text-xs text-slate-400">(Không bắt buộc)</span>
                    </label>
                    <input
                      value={receiverName}
                      onChange={(e) => setReceiverName(e.target.value)}
                      placeholder="Bệnh nhân / Người nhà"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-[#115D3F]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Khoa / Phòng / Giường hoặc Địa chỉ <span className="text-xs text-slate-400">(Không bắt buộc)</span>
                  </label>
                  <input
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder="VD: Khoa Nội - Phòng 302 - Giường 4..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-[#115D3F]"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Khung giờ nhận món <span className="text-xs text-slate-400">(Không bắt buộc)</span>
                  </label>
                  <select
                    value={deliverySlot}
                    onChange={(e) => setDeliverySlot(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-[#115D3F]"
                  >
                    {DELIVERY_SLOTS.map((slot) => (
                      <option key={slot} value={slot}>
                        {slot}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Ghi chú chế độ ăn / giao hàng <span className="text-xs text-slate-400">(Không bắt buộc)</span>
                  </label>
                  <textarea
                    rows={2}
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="VD: Ít muối, cháo loãng, gọi khi đến cổng..."
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 focus:outline-none focus:border-[#115D3F]"
                  />
                </div>
              </div>

              <div className="safco-card p-5 space-y-3">
                <h2 className="font-extrabold text-lg text-[#115D3F]">3. Phương thức thanh toán</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {[
                    {
                      id: 'COD' as PaymentMethod,
                      title: 'Tiền mặt (COD)',
                      desc: 'Trả trực tiếp khi nhận cơm',
                    },
                    {
                      id: 'BANK_TRANSFER' as PaymentMethod,
                      title: 'Chuyển khoản QR',
                      desc: 'Xác nhận thanh toán tức thì',
                    },
                    {
                      id: 'SAFCO_WALLET' as PaymentMethod,
                      title: 'Ví nội bộ SAFCO',
                      desc: 'Trừ hạn mức suất ăn',
                    },
                  ].map((m) => (
                    <button
                      type="button"
                      key={m.id}
                      onClick={() => setPaymentMethod(m.id)}
                      className={`p-3.5 rounded-xl border text-left transition-all ${
                        paymentMethod === m.id
                          ? 'border-[#115D3F] bg-[#E6F4EA] ring-1 ring-[#115D3F]'
                          : 'border-slate-200 hover:border-[#72AC48]'
                      }`}
                    >
                      <p className="font-bold text-sm text-slate-900">{m.title}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{m.desc}</p>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="lg:col-span-5">
              <div className="safco-card p-5 space-y-4 sticky top-24">
                <h2 className="font-extrabold text-lg text-[#115D3F]">
                  Chi tiết đơn ({items.length} món)
                </h2>
                <div className="divide-y divide-slate-100 max-h-60 overflow-y-auto">
                  {items.map((item) => (
                    <div key={item.foodId} className="py-2.5 flex justify-between gap-3 text-sm">
                      <div>
                        <p className="font-semibold text-slate-900">
                          {item.quantity}x {item.name}
                        </p>
                        {item.note && <p className="text-xs text-slate-500">Ghi chú: {item.note}</p>}
                      </div>
                      <span className="font-bold text-slate-800 shrink-0">
                        {formatVND(item.price * item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="space-y-1.5 pt-2 border-t border-slate-100">
                  <label className="text-xs font-semibold text-slate-600 flex items-center gap-1">
                    <Tag className="w-3.5 h-3.5 text-[#72AC48]" /> Mã khuyến mãi (VD: SAFCO10K)
                  </label>
                  <div className="flex gap-2">
                    <input
                      value={promoCode}
                      onChange={(e) => setPromoCode(e.target.value)}
                      placeholder="Nhập mã giảm giá..."
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-sm uppercase"
                    />
                    <button
                      type="button"
                      onClick={handleApplyPromo}
                      className="px-4 py-2 rounded-xl bg-[#E6F4EA] text-[#115D3F] font-bold text-xs hover:bg-[#115D3F] hover:text-white transition-colors"
                    >
                      Áp dụng
                    </button>
                  </div>
                  {promoError && <p className="text-xs text-red-600">{promoError}</p>}
                  {appliedPromo && (
                    <p className="text-xs font-semibold text-[#115D3F]">
                      Đã áp dụng {appliedPromo.code}: giảm {formatVND(appliedPromo.discountAmount)}
                    </p>
                  )}
                </div>

                <div className="border-t border-slate-200 pt-3 space-y-2 text-sm">
                  <div className="flex justify-between text-slate-600">
                    <span>Tạm tính</span>
                    <span>{formatVND(subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Phí giao hàng</span>
                    <span>{shippingFee === 0 ? 'Miễn phí' : formatVND(shippingFee)}</span>
                  </div>
                  {discountAmount > 0 && (
                    <div className="flex justify-between text-[#5C9334] font-semibold">
                      <span>Giảm giá khuyến mãi</span>
                      <span>-{formatVND(discountAmount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-lg font-extrabold text-[#115D3F] pt-2 border-t border-slate-100">
                    <span>Tổng thanh toán</span>
                    <span>{formatVND(finalTotal)}</span>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3.5 rounded-xl bg-[#115D3F] hover:bg-[#0D4A32] text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
                >
                  <ShieldCheck className="w-4 h-4" />
                  {submitting ? 'Đang khóa tồn kho & tạo đơn...' : 'Xác nhận đặt cơm ngay'}
                </button>
              </div>
            </div>
          </form>
        )}
      </main>
      <Footer />
    </div>
  );
}
