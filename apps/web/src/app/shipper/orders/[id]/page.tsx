'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, MapPin, Phone, Truck } from 'lucide-react';
import { useAuth } from '@/components/Providers';
import { ShipperShell } from '@/components/ShipperShell';
import { OrderStatusBadge, PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL } from '@/components/StatusBadge';
import { apiFetch, formatDateTime, formatVND } from '@/lib/api';
import { Order } from '@/lib/types';

export default function ShipperDeliveryDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { refreshUser } = useAuth();
  const [order, setOrder] = useState<Order | null>(null);
  const [deliveryNote, setDeliveryNote] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    if (!params?.id) return;
    setLoading(true);
    try {
      const data = await apiFetch<Order>(`/orders/${params.id}`);
      setOrder(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [params?.id]);

  const handlePickup = async () => {
    if (!order) return;
    setSubmitting(true);
    try {
      const updated = await apiFetch<Order>(`/shipper/orders/${order.id}/pickup`, {
        method: 'PATCH',
      });
      setOrder(updated);
      await refreshUser();
    } finally {
      setSubmitting(false);
    }
  };

  const handleComplete = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order) return;
    setSubmitting(true);
    try {
      await apiFetch(`/shipper/orders/${order.id}/complete`, {
        method: 'PATCH',
        body: JSON.stringify({ deliveryNote }),
      });
      await refreshUser();
      router.push('/shipper');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ShipperShell title="Chi tiết đơn giao hàng" subtitle="Kiểm tra món ăn, thu hộ COD và xác nhận bàn giao">
      <Link
        href="/shipper"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#115D3F] hover:underline"
      >
        <ArrowLeft className="w-4 h-4" /> Quay lại danh sách đơn giao
      </Link>

      {loading || !order ? (
        <div className="safco-card p-8 text-center text-slate-500">Đang tải chi tiết đơn...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
          <div className="md:col-span-7 space-y-5">
            <div className="safco-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-extrabold text-[#115D3F]">{order.orderCode}</h2>
                <OrderStatusBadge status={order.status} />
              </div>
              <p className="text-xs text-slate-500">
                Nhận phân công lúc: {formatDateTime(order.assignedAt)}
              </p>

              <div className="p-4 rounded-xl bg-[#F5FBF6] border border-[#D5E8DA] space-y-2 text-sm">
                <p className="font-bold text-slate-900 text-base">{order.receiverName}</p>
                <p className="flex items-start gap-2 text-slate-700">
                  <MapPin className="w-4 h-4 text-[#72AC48] shrink-0 mt-0.5" />
                  {order.deliveryAddress}
                </p>
                <p className="flex items-center gap-2 text-slate-700">
                  <Phone className="w-4 h-4 text-[#72AC48]" />
                  <a href={`tel:${order.receiverPhone}`} className="font-bold text-[#115D3F] underline">
                    {order.receiverPhone}
                  </a>
                </p>
                {order.note && (
                  <p className="text-xs bg-white p-2.5 rounded-lg border border-emerald-100 text-slate-700">
                    Ghi chú khách: {order.note}
                  </p>
                )}
              </div>
            </div>

            <div className="safco-card p-5 space-y-3">
              <h3 className="font-extrabold text-[#115D3F]">Danh sách món cần kiểm tra khi nhận tại bếp</h3>
              <div className="divide-y divide-slate-100">
                {order.items.map((item) => (
                  <div key={item.id} className="py-2.5 flex justify-between text-sm">
                    <div>
                      <p className="font-bold text-slate-900">
                        {item.quantity}x {item.foodName}
                      </p>
                      {item.note && <p className="text-xs text-slate-500">Ghi chú: {item.note}</p>}
                    </div>
                    <span className="font-semibold">{formatVND(item.lineTotal)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="md:col-span-5 space-y-5">
            <div className="safco-card p-5 space-y-4">
              <h3 className="font-extrabold text-[#115D3F]">Thu hộ & Xác nhận bàn giao</h3>
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-1">
                <p className="text-xs font-semibold text-amber-800">
                  {order.payment ? PAYMENT_METHOD_LABEL[order.payment.method] : 'COD'}
                </p>
                <p className="text-2xl font-extrabold text-amber-900">
                  {order.payment?.status === 'UNPAID'
                    ? `Thu khách: ${formatVND(order.totalAmount)}`
                    : 'Không cần thu tiền (0 đ)'}
                </p>
                {order.payment && (
                  <span
                    className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                      PAYMENT_STATUS_LABEL[order.payment.status].cls
                    }`}
                  >
                    {PAYMENT_STATUS_LABEL[order.payment.status].label}
                  </span>
                )}
              </div>

              {order.status === 'READY_FOR_PICKUP' && (
                <button
                  onClick={handlePickup}
                  disabled={submitting}
                  className="w-full py-3.5 rounded-xl bg-[#72AC48] hover:bg-[#5C9334] text-white font-bold text-sm flex items-center justify-center gap-2 min-h-[48px]"
                >
                  <Truck className="w-4 h-4" />
                  {submitting ? 'Đang cập nhật...' : 'Xác nhận đã lấy món & Bắt đầu giao'}
                </button>
              )}

              {order.status === 'DELIVERING' && (
                <form onSubmit={handleComplete} className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Ghi chú bàn giao (e-POD)
                    </label>
                    <textarea
                      rows={2}
                      value={deliveryNote}
                      onChange={(e) => setDeliveryNote(e.target.value)}
                      placeholder="VD: Đã giao tận tay người nhận / gửi lễ tân sảnh..."
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-3.5 rounded-xl bg-[#115D3F] hover:bg-[#0D4A32] text-white font-bold text-sm flex items-center justify-center gap-2 min-h-[48px]"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {submitting ? 'Đang hoàn tất...' : 'Xác nhận đã giao thành công'}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </ShipperShell>
  );
}
