'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowRight, PackageSearch } from 'lucide-react';
import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';
import { useAuth } from '@/components/Providers';
import { OrderStatusBadge, PAYMENT_METHOD_LABEL } from '@/components/StatusBadge';
import { apiFetch, formatDateTime, formatVND } from '@/lib/api';
import { Order, OrderStatus } from '@/lib/types';

const STATUS_TABS: Array<{ key: 'ALL' | OrderStatus; label: string }> = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'PENDING', label: 'Chờ xác nhận' },
  { key: 'PREPARING', label: 'Đang chuẩn bị' },
  { key: 'DELIVERING', label: 'Đang giao' },
  { key: 'COMPLETED', label: 'Hoàn tất' },
  { key: 'CANCELLED', label: 'Đã hủy' },
];

export default function OrderHistoryPage() {
  const { user, loading: authLoading } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [filter, setFilter] = useState<'ALL' | OrderStatus>('ALL');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const query = filter === 'ALL' ? '' : `?status=${filter}`;
    apiFetch<Order[]>(`/orders/my${query}`)
      .then(setOrders)
      .catch(() => setOrders([]))
      .finally(() => setLoading(false));
  }, [user, authLoading, filter]);

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#115D3F]">
              Lịch sử đơn hàng
            </h1>
            <p className="text-sm text-slate-500">
              Xem lại các suất ăn đã đặt và theo dõi trạng thái giao nhận
            </p>
          </div>
          <Link
            href="/menu"
            className="px-4 py-2.5 rounded-xl bg-[#115D3F] text-white text-sm font-bold hover:bg-[#0D4A32] self-start"
          >
            + Đặt món mới
          </Link>
        </div>

        <div className="flex flex-wrap gap-2">
          {STATUS_TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setFilter(t.key)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                filter === t.key
                  ? 'bg-[#115D3F] text-white'
                  : 'bg-white border border-[#DCECE0] text-slate-700 hover:bg-[#F2F9F4]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {!user && !authLoading ? (
          <div className="safco-card p-10 text-center space-y-3">
            <p className="font-bold text-slate-800">Bạn chưa đăng nhập</p>
            <Link href="/login" className="inline-block px-5 py-2.5 rounded-xl bg-[#115D3F] text-white text-sm font-bold">
              Đăng nhập ngay
            </Link>
          </div>
        ) : loading ? (
          <div className="space-y-3">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="safco-card h-32 animate-pulse bg-emerald-50/50" />
            ))}
          </div>
        ) : orders.length === 0 ? (
          <div className="safco-card p-12 text-center space-y-3">
            <PackageSearch className="w-10 h-10 text-[#72AC48] mx-auto" />
            <p className="font-bold text-slate-800">Chưa có đơn hàng nào</p>
            <Link href="/menu" className="text-sm font-bold text-[#115D3F] hover:underline">
              Đặt suất cơm đầu tiên ngay
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {orders.map((order) => (
              <div key={order.id} className="safco-card p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                  <div className="flex items-center gap-3">
                    <span className="font-extrabold text-[#115D3F]">{order.orderCode}</span>
                    <OrderStatusBadge status={order.status} />
                  </div>
                  <span className="text-xs text-slate-500">{formatDateTime(order.createdAt)}</span>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="space-y-1 text-sm">
                    <p className="text-slate-800 font-medium">
                      {order.items.map((i) => `${i.quantity}x ${i.foodName}`).join(' · ')}
                    </p>
                    <p className="text-xs text-slate-500">
                      Giao tới: {order.deliveryAddress} ({order.deliverySlot})
                    </p>
                    {order.payment && (
                      <p className="text-xs text-[#5C9334] font-medium">
                        {PAYMENT_METHOD_LABEL[order.payment.method]}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-4 shrink-0">
                    <div className="text-right">
                      <p className="text-xs text-slate-500">Tổng tiền</p>
                      <p className="text-lg font-extrabold text-[#115D3F]">
                        {formatVND(order.totalAmount)}
                      </p>
                    </div>
                    <Link
                      href={`/orders/${order.id}`}
                      className="px-4 py-2 rounded-xl bg-[#E6F4EA] hover:bg-[#115D3F] text-[#115D3F] hover:text-white text-xs font-bold flex items-center gap-1 transition-colors"
                    >
                      Theo dõi <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
