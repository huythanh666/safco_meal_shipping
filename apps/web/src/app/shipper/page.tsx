'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ArrowRight, Bell, Bike, CheckCircle2, MapPin, Phone, Radio, Truck, X } from 'lucide-react';
import { useAuth } from '@/components/Providers';
import { ShipperShell } from '@/components/ShipperShell';
import { OrderStatusBadge, PAYMENT_STATUS_LABEL } from '@/components/StatusBadge';
import { apiFetch, formatVND } from '@/lib/api';
import { playNewOrderChime, useOrderRealtime } from '@/lib/useOrderRealtime';
import { Order, ShipperStatus } from '@/lib/types';

export default function ShipperAssignedOrdersPage() {
  const { user, refreshUser } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  const loadOrders = useCallback(async (opts: { silent?: boolean } = {}) => {
    if (!opts.silent) setLoading(true);
    try {
      const list = await apiFetch<Order[]>('/shipper/orders');
      setOrders(list);
    } finally {
      if (!opts.silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const { liveConnected, lastAlert, clearLastAlert } = useOrderRealtime({
    streamPath: user ? '/orders/stream' : null,
    enabled: Boolean(user),
    onSync: () => loadOrders({ silent: true }),
    onOrderEvent: (ev) => {
      if (ev.type === 'ORDER_ASSIGNED') {
        playNewOrderChime();
      }
    },
  });

  const handlePickup = async (orderId: string) => {
    await apiFetch(`/shipper/orders/${orderId}/pickup`, { method: 'PATCH' });
    await refreshUser();
    loadOrders();
  };

  const handleChangeMyStatus = async (shipperStatus: ShipperStatus) => {
    await apiFetch('/shipper/status', {
      method: 'PATCH',
      body: JSON.stringify({ shipperStatus }),
    });
    await refreshUser();
  };

  return (
    <ShipperShell
      title="Danh sách đơn được giao"
      subtitle="Nhận suất cơm tại Bếp SAFCO và giao đúng giờ đến tay khách hàng"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border ${
              liveConnected
                ? 'bg-[#E6F4EA] text-[#115D3F] border-[#B8DEC4]'
                : 'bg-slate-100 text-slate-600 border-slate-200'
            }`}
          >
            <Radio className={`w-3.5 h-3.5 ${liveConnected ? 'text-emerald-600 animate-pulse' : ''}`} />
            {liveConnected ? 'Trực tiếp' : 'Tự động làm mới'}
          </span>
          <select
            value={user?.shipperStatus || 'AVAILABLE'}
            onChange={(e) => handleChangeMyStatus(e.target.value as ShipperStatus)}
            className="px-3 py-2 rounded-xl border border-[#B8DEC4] bg-[#E6F4EA] text-[#115D3F] text-xs font-bold"
          >
            <option value="AVAILABLE">Trạng thái: Sẵn sàng</option>
            <option value="BUSY">Trạng thái: Đang đi giao</option>
            <option value="OFFLINE">Trạng thái: Tạm nghỉ</option>
          </select>
        </div>
      }
    >
      {lastAlert && lastAlert.type === 'ORDER_ASSIGNED' && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 text-[#115D3F] flex items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-2.5 text-sm font-bold">
            <Bell className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Bạn vừa được phân công đơn giao mới: {lastAlert.orderCode}</span>
          </div>
          <button
            type="button"
            onClick={clearLastAlert}
            className="p-1 rounded-lg hover:bg-emerald-100 text-emerald-800"
            aria-label="Đóng thông báo"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Shipper Vehicle Identification Banner */}
      <div className="safco-card p-4 bg-[#F5FBF6] flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#115D3F] text-white flex items-center justify-center">
            <Bike className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs font-bold text-[#5C9334] uppercase">Phương tiện nhận dạng khi giao</p>
            <p className="text-sm font-extrabold text-slate-900">
              {[user?.vehicleBrand, user?.vehicleColor].filter(Boolean).join(' · ') || 'Chưa cập nhật hiệu xe'}{' '}
              — Biển số: <span className="text-[#115D3F]">{user?.vehiclePlate || 'Chưa có'}</span>
            </p>
          </div>
        </div>
        <Link
          href="/profile"
          className="text-xs font-bold text-[#115D3F] hover:underline"
        >
          Cập nhật thông tin xe
        </Link>
      </div>

      {loading ? (
        <div className="safco-card p-8 text-center text-slate-500">Đang tải đơn cần giao...</div>
      ) : orders.length === 0 ? (
        <div className="safco-card p-12 text-center space-y-2">
          <CheckCircle2 className="w-10 h-10 text-[#72AC48] mx-auto" />
          <p className="font-bold text-slate-800">Hiện chưa có đơn hàng nào được phân công</p>
          <p className="text-xs text-slate-500">
            Hãy giữ trạng thái &quot;Sẵn sàng&quot; để Quản lý chi nhánh điều phối đơn mới cho bạn.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((o) => (
            <div key={o.id} className="safco-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="font-extrabold text-[#115D3F] text-lg">{o.orderCode}</span>
                  <OrderStatusBadge status={o.status} />
                </div>
                <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                  {o.deliverySlot}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                <div className="md:col-span-7 space-y-1.5 text-sm">
                  <p className="font-bold text-slate-900">{o.receiverName}</p>
                  <p className="flex items-start gap-1.5 text-slate-700">
                    <MapPin className="w-4 h-4 text-[#72AC48] shrink-0 mt-0.5" />
                    {o.deliveryAddress}
                  </p>
                  <p className="flex items-center gap-1.5 text-slate-700">
                    <Phone className="w-4 h-4 text-[#72AC48]" />
                    <a href={`tel:${o.receiverPhone}`} className="font-semibold text-[#115D3F] hover:underline">
                      {o.receiverPhone}
                    </a>
                  </p>
                  <p className="text-xs text-slate-500">
                    Món: {o.items.map((i) => `${i.quantity}x ${i.foodName}`).join(', ')}
                  </p>
                </div>

                <div className="md:col-span-5 flex flex-col sm:items-end gap-2">
                  <div className="sm:text-right">
                    <p className="text-xs text-slate-500">
                      {o.payment?.status === 'UNPAID' ? 'Cần thu tiền mặt (COD)' : 'Đã thanh toán'}
                    </p>
                    <p className="text-xl font-extrabold text-[#115D3F]">
                      {o.payment?.status === 'UNPAID' ? formatVND(o.totalAmount) : '0 đ'}
                    </p>
                    {o.payment && (
                      <span
                        className={`inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          PAYMENT_STATUS_LABEL[o.payment.status].cls
                        }`}
                      >
                        {PAYMENT_STATUS_LABEL[o.payment.status].label}
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    {o.status === 'READY_FOR_PICKUP' && (
                      <button
                        onClick={() => handlePickup(o.id)}
                        className="px-4 py-2 rounded-xl bg-[#72AC48] hover:bg-[#5C9334] text-white text-xs font-bold flex items-center gap-1.5"
                      >
                        <Truck className="w-4 h-4" /> Nhận đơn đi giao
                      </button>
                    )}
                    <Link
                      href={`/shipper/orders/${o.id}`}
                      className="px-4 py-2 rounded-xl bg-[#115D3F] hover:bg-[#0D4A32] text-white text-xs font-bold flex items-center gap-1"
                    >
                      Chi tiết giao <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </ShipperShell>
  );
}
