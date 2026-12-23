'use client';

import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Bike,
  Building2,
  CheckCircle2,
  Clock,
  MapPin,
  Phone,
  RefreshCw,
  Truck,
  XCircle,
} from 'lucide-react';
import { CancelOrderModal } from '@/components/CancelOrderModal';
import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';
import { useAuth } from '@/components/Providers';
import {
  ORDER_STATUS_META,
  OrderStatusBadge,
  PAYMENT_METHOD_LABEL,
  PAYMENT_STATUS_LABEL,
} from '@/components/StatusBadge';
import { apiFetch, formatDateTime, formatVND } from '@/lib/api';
import { findGuestTokenByOrderId } from '@/lib/guestOrders';
import { useOrderRealtime } from '@/lib/useOrderRealtime';
import { Order } from '@/lib/types';

const STEPS = [
  { step: 1, title: 'Đặt đơn', desc: 'Chờ bếp xác nhận' },
  { step: 2, title: 'Chế biến', desc: 'Bếp chuẩn bị món' },
  { step: 3, title: 'Chờ lấy', desc: 'Sẵn sàng giao' },
  { step: 4, title: 'Đang giao', desc: 'Shipper trên đường' },
  { step: 5, title: 'Hoàn tất', desc: 'Đã giao thành công' },
];

function OrderTrackingContent() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const { user, loading: authLoading } = useAuth();

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [showCancelModal, setShowCancelModal] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [error, setError] = useState('');

  const tokenParam =
    searchParams.get('token') || (params?.id ? findGuestTokenByOrderId(params.id) : null);
  const phoneParam = searchParams.get('phone');

  const loadOrder = useCallback(async () => {
    if (!params?.id || authLoading) return;
    try {
      if (user) {
        const data = await apiFetch<Order>(`/orders/${params.id}`);
        setOrder(data);
      } else {
        const qs = new URLSearchParams();
        if (tokenParam) qs.set('token', tokenParam);
        if (phoneParam) qs.set('phone', phoneParam);
        const data = await apiFetch<Order>(`/orders/guest/${params.id}?${qs.toString()}`);
        setOrder(data);
      }
      setError('');
    } catch (err: any) {
      setError(err.message || 'Không tải được thông tin đơn hàng');
    } finally {
      setLoading(false);
    }
  }, [params?.id, user, authLoading, tokenParam, phoneParam]);

  const orderStreamPath = (() => {
    if (!params?.id || authLoading) return null;
    if (user) return `/orders/${params.id}/stream`;
    const qs = new URLSearchParams();
    if (tokenParam) qs.set('token', tokenParam);
    if (phoneParam) qs.set('phone', phoneParam);
    return `/orders/guest/${params.id}/stream?${qs.toString()}`;
  })();

  useEffect(() => {
    loadOrder();
  }, [loadOrder]);

  useOrderRealtime({
    streamPath: orderStreamPath,
    enabled: Boolean(orderStreamPath),
    onSync: loadOrder,
    pollIntervalMs: 8000,
  });

  const handleConfirmCancel = async (reason: string) => {
    if (!order) return;
    setCancelling(true);
    try {
      const updated = user
        ? await apiFetch<Order>(`/orders/${order.id}/cancel`, {
            method: 'POST',
            body: JSON.stringify({ reason }),
          })
        : await apiFetch<Order>(`/orders/guest/${order.id}/cancel`, {
            method: 'POST',
            body: JSON.stringify({
              reason,
              token: tokenParam || undefined,
              phone: phoneParam || order.receiverPhone,
            }),
          });
      setOrder(updated);
      setShowCancelModal(false);
    } catch (err: any) {
      alert(err.message || 'Không thể hủy đơn');
    } finally {
      setCancelling(false);
    }
  };

  const currentStep = order ? ORDER_STATUS_META[order.status].step : 0;
  const vehiclePlate = order?.delivery?.vehiclePlate || order?.shipper?.vehiclePlate;
  const vehicleBrand = order?.delivery?.vehicleBrand || order?.shipper?.vehicleBrand;
  const vehicleColor = order?.delivery?.vehicleColor || order?.shipper?.vehicleColor;

  return (
    <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex items-center justify-between">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#115D3F] hover:underline"
        >
          <ArrowLeft className="w-4 h-4" /> Đặt thêm phần ăn
        </Link>
        <div className="flex items-center gap-2">
          <Link
            href="/orders"
            className="px-3 py-1.5 rounded-lg border border-[#DCECE0] bg-white text-xs font-semibold text-[#115D3F] hover:bg-[#F2F9F4]"
          >
            Tra cứu theo SĐT
          </Link>
          <button
            onClick={loadOrder}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#DCECE0] bg-white text-xs font-semibold text-[#115D3F] hover:bg-[#F2F9F4]"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Làm mới
          </button>
        </div>
      </div>

      {loading ? (
        <div className="safco-card h-64 animate-pulse bg-emerald-50/50" />
      ) : error || !order ? (
        <div className="safco-card p-8 text-center text-red-600">{error || 'Không tìm thấy đơn'}</div>
      ) : (
        <>
          {/* Header & Progress Stepper */}
          <div className="safco-card p-6 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span>Mã đơn hàng</span>
                  {order.branch && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-semibold">
                      <Building2 className="w-3 h-3" /> {order.branch.name}
                    </span>
                  )}
                </div>
                <h1 className="text-2xl font-extrabold text-[#115D3F] mt-0.5">{order.orderCode}</h1>
              </div>
              <div className="flex items-center gap-3">
                <OrderStatusBadge status={order.status} />
                {(order.status === 'PENDING' || order.status === 'CONFIRMED') && (
                  <button
                    onClick={() => setShowCancelModal(true)}
                    className="px-3.5 py-1.5 rounded-xl border border-red-200 bg-red-50 text-red-700 text-xs font-bold hover:bg-red-100"
                  >
                    Hủy đơn
                  </button>
                )}
              </div>
            </div>

            {order.status === 'CANCELLED' ? (
              <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-center gap-3 text-red-800 text-sm">
                <XCircle className="w-5 h-5 shrink-0" />
                <div>
                  <p className="font-bold">Đơn hàng đã bị hủy</p>
                  <p className="text-xs">Lý do: {order.cancelReason || 'Không có ghi chú'}</p>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-5 gap-2">
                {STEPS.map((s) => {
                  const active = currentStep >= s.step;
                  return (
                    <div key={s.step} className="text-center space-y-1.5">
                      <div
                        className={`h-2 rounded-full transition-colors ${
                          active ? 'bg-[#72AC48]' : 'bg-slate-200'
                        }`}
                      />
                      <p
                        className={`text-xs font-bold ${
                          active ? 'text-[#115D3F]' : 'text-slate-400'
                        }`}
                      >
                        {s.title}
                      </p>
                      <p className="text-[11px] text-slate-400 hidden sm:block">{s.desc}</p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {/* Delivery Info & Prominent Shipper Vehicle Card */}
            <div className="safco-card p-5 space-y-4">
              <h2 className="font-extrabold text-[#115D3F]">Thông tin giao nhận</h2>
              <div className="space-y-2 text-sm text-slate-700">
                <p className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-[#72AC48] shrink-0 mt-0.5" />
                  <span>
                    <strong>{order.receiverName}</strong> · {order.deliveryAddress}
                  </span>
                </p>
                <p className="flex items-center gap-2">
                  <Phone className="w-4 h-4 text-[#72AC48]" />
                  <span>{order.receiverPhone}</span>
                </p>
                <p className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#72AC48]" />
                  <span>Khung giờ: {order.deliverySlot}</span>
                </p>
                {order.note && (
                  <p className="text-xs bg-slate-50 p-2.5 rounded-lg text-slate-600">
                    Ghi chú: {order.note}
                  </p>
                )}
              </div>

              {order.shipper && (
                <div className="p-4 rounded-xl bg-[#F2F9F4] border border-[#B8DEC4] space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-bold text-[#115D3F] flex items-center gap-1.5 uppercase tracking-wider">
                        <Truck className="w-4 h-4" /> Nhận dạng Shipper giao hàng
                      </p>
                      <p className="text-base font-extrabold text-slate-900 mt-1">
                        {order.shipper.fullName}
                      </p>
                    </div>
                    <a
                      href={`tel:${order.shipper.phone}`}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#115D3F] text-white text-sm font-bold min-h-[44px]"
                    >
                      <Phone className="w-4 h-4" /> Gọi: {order.shipper.phone}
                    </a>
                  </div>

                  <div className="grid grid-cols-2 gap-2 bg-white p-3 rounded-xl border border-[#DCECE0]">
                    <div>
                      <p className="text-[11px] text-slate-500 flex items-center gap-1">
                        <Bike className="w-3.5 h-3.5 text-[#72AC48]" /> Hiệu xe & Màu
                      </p>
                      <p className="text-xs font-bold text-slate-900 mt-0.5">
                        {[vehicleBrand, vehicleColor].filter(Boolean).join(' · ') ||
                          'Đang cập nhật'}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">Biển số xe</p>
                      <p className="text-sm font-extrabold text-[#115D3F] tracking-wide mt-0.5">
                        {vehiclePlate || 'Đang cập nhật'}
                      </p>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Payment & Items */}
            <div className="safco-card p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-extrabold text-[#115D3F]">Chi tiết món & Thanh toán</h2>
                {order.payment && (
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                      PAYMENT_STATUS_LABEL[order.payment.status].cls
                    }`}
                  >
                    {PAYMENT_STATUS_LABEL[order.payment.status].label}
                  </span>
                )}
              </div>

              <div className="divide-y divide-slate-100">
                {order.items.map((item) => (
                  <div key={item.id} className="py-2 flex justify-between text-sm">
                    <span>
                      <strong>{item.quantity}x</strong> {item.foodName}
                    </span>
                    <span className="font-semibold">{formatVND(item.lineTotal)}</span>
                  </div>
                ))}
              </div>

              <div className="border-t border-slate-200 pt-3 space-y-1 text-sm">
                <div className="flex justify-between text-slate-500">
                  <span>Tạm tính</span>
                  <span>{formatVND(order.subtotal)}</span>
                </div>
                <div className="flex justify-between text-slate-500">
                  <span>Phí vận chuyển</span>
                  <span>{order.shippingFee === 0 ? 'Miễn phí' : formatVND(order.shippingFee)}</span>
                </div>
                {order.discountAmount > 0 && (
                  <div className="flex justify-between text-[#5C9334] font-semibold">
                    <span>Giảm giá khuyến mãi</span>
                    <span>-{formatVND(order.discountAmount)}</span>
                  </div>
                )}
                {order.payment && (
                  <div className="flex justify-between text-slate-500">
                    <span>Hình thức</span>
                    <span>{PAYMENT_METHOD_LABEL[order.payment.method]}</span>
                  </div>
                )}
                <div className="flex justify-between font-extrabold text-base text-[#115D3F] pt-2">
                  <span>Tổng cộng</span>
                  <span>{formatVND(order.totalAmount)}</span>
                </div>
              </div>
            </div>
          </div>

          {order.statusHistory && order.statusHistory.length > 0 && (
            <div className="safco-card p-5 space-y-3">
              <h2 className="font-extrabold text-[#115D3F]">Nhật ký xử lý đơn hàng</h2>
              <div className="space-y-3">
                {order.statusHistory.map((h) => (
                  <div key={h.id} className="flex items-start gap-3 text-sm">
                    <CheckCircle2 className="w-4 h-4 text-[#72AC48] shrink-0 mt-0.5" />
                    <div className="flex-1">
                      <p className="font-semibold text-slate-900">
                        {ORDER_STATUS_META[h.toStatus]?.label || h.toStatus}
                        {h.note ? ` — ${h.note}` : ''}
                      </p>
                      <p className="text-xs text-slate-500">
                        {formatDateTime(h.createdAt)}
                        {h.changedBy ? ` · bởi ${h.changedBy.fullName}` : ''}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </>
      )}

      <CancelOrderModal
        isOpen={showCancelModal}
        orderCode={order?.orderCode || ''}
        totalAmount={order?.totalAmount}
        submitting={cancelling}
        onClose={() => setShowCancelModal(false)}
        onConfirm={handleConfirmCancel}
      />
    </main>
  );
}

export default function OrderTrackingPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <Suspense fallback={<div className="p-10 text-center text-slate-500">Đang tải thông tin đơn...</div>}>
        <OrderTrackingContent />
      </Suspense>
      <Footer />
    </div>
  );
}
