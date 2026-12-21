'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { ShipperShell } from '@/components/ShipperShell';
import { OrderStatusBadge } from '@/components/StatusBadge';
import { apiFetch, formatDateTime, formatVND } from '@/lib/api';
import { Order } from '@/lib/types';

export default function ShipperHistoryPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<Order[]>('/shipper/orders/history')
      .then(setOrders)
      .catch(() => setOrders([]))
      .finally(() => setLoading(false));
  }, []);

  const completedOrders = orders.filter((o) => o.status === 'COMPLETED');
  const totalCodCollected = completedOrders
    .filter((o) => o.payment?.method === 'COD' && o.payment?.status === 'PAID')
    .reduce((sum, o) => sum + o.totalAmount, 0);

  return (
    <ShipperShell
      title="Lịch sử giao hàng"
      subtitle="Tổng hợp các đơn đã hoàn tất và số tiền COD đã thu"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="safco-card p-4">
          <p className="text-xs font-semibold text-slate-500">Tổng đơn đã giao thành công</p>
          <p className="text-2xl font-extrabold text-[#115D3F] mt-1">{completedOrders.length} đơn</p>
        </div>
        <div className="safco-card p-4">
          <p className="text-xs font-semibold text-slate-500">Tiền mặt COD đã thu</p>
          <p className="text-2xl font-extrabold text-[#72AC48] mt-1">
            {formatVND(totalCodCollected)}
          </p>
        </div>
      </div>

      <div className="safco-card p-5 space-y-3">
        {loading ? (
          <p className="text-sm text-slate-500 text-center py-6">Đang tải lịch sử giao hàng...</p>
        ) : orders.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-6">Chưa có lịch sử giao hàng.</p>
        ) : (
          <div className="divide-y divide-slate-100">
            {orders.map((o) => (
              <div key={o.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-[#72AC48]" />
                    <span className="font-extrabold text-[#115D3F]">{o.orderCode}</span>
                    <OrderStatusBadge status={o.status} />
                  </div>
                  <p className="text-sm text-slate-800">
                    {o.receiverName} · {o.deliveryAddress}
                  </p>
                  <p className="text-xs text-slate-500">
                    Hoàn tất: {formatDateTime(o.deliveredAt || o.updatedAt)}
                    {o.deliveryNote ? ` · Ghi chú: ${o.deliveryNote}` : ''}
                  </p>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-extrabold text-[#115D3F]">{formatVND(o.totalAmount)}</span>
                  <Link
                    href={`/shipper/orders/${o.id}`}
                    className="px-3 py-1.5 rounded-lg bg-[#E6F4EA] text-[#115D3F] text-xs font-bold"
                  >
                    Xem
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </ShipperShell>
  );
}
