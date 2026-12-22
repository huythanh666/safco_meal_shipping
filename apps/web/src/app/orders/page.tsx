'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowRight, PackageSearch, Phone, Search } from 'lucide-react';
import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';
import { useAuth } from '@/components/Providers';
import { OrderStatusBadge, PAYMENT_METHOD_LABEL } from '@/components/StatusBadge';
import { apiFetch, formatDateTime, formatVND } from '@/lib/api';
import { getGuestOrderRefs } from '@/lib/guestOrders';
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

  const [lookupPhone, setLookupPhone] = useState('');
  const [lookupError, setLookupError] = useState('');
  const [guestRefs] = useState(() => getGuestOrderRefs());

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      // Auto-lookup using last guest phone if saved in browser
      const saved = getGuestOrderRefs();
      if (saved.length > 0 && saved[0].phone) {
        setLookupPhone(saved[0].phone);
        apiFetch<Order[]>(`/orders/lookup?phone=${encodeURIComponent(saved[0].phone)}`)
          .then(setOrders)
          .catch(() => setOrders([]))
          .finally(() => setLoading(false));
      } else {
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    const query = filter === 'ALL' ? '' : `?status=${filter}`;
    apiFetch<Order[]>(`/orders/my${query}`)
      .then(setOrders)
      .catch(() => setOrders([]))
      .finally(() => setLoading(false));
  }, [user, authLoading, filter]);

  const handleLookupByPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupError('');
    const clean = lookupPhone.replace(/\s+/g, '').trim();
    if (clean.length < 9) {
      setLookupError('Vui lòng nhập đầy đủ số điện thoại (tối thiểu 9 số).');
      return;
    }
    setLoading(true);
    try {
      const list = await apiFetch<Order[]>(`/orders/lookup?phone=${encodeURIComponent(clean)}`);
      setOrders(list);
    } catch (err: any) {
      setLookupError(err.message || 'Không tra cứu được đơn hàng');
    } finally {
      setLoading(false);
    }
  };

  const getOrderLink = (o: Order) => {
    if (user) return `/orders/${o.id}`;
    const matchedRef = guestRefs.find((r) => r.id === o.id);
    if (matchedRef?.guestAccessToken) {
      return `/orders/${o.id}?token=${encodeURIComponent(matchedRef.guestAccessToken)}`;
    }
    return `/orders/${o.id}?phone=${encodeURIComponent(o.receiverPhone)}`;
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#115D3F]">
              {user ? 'Lịch sử đơn hàng' : 'Tra cứu & Theo dõi đơn hàng'}
            </h1>
            <p className="text-sm text-slate-500">
              {user
                ? 'Xem lại các suất ăn đã đặt và theo dõi trạng thái giao nhận'
                : 'Nhập số điện thoại đã đặt món để kiểm tra trạng thái đơn và thông tin Shipper'}
            </p>
          </div>
          <Link
            href="/"
            className="px-4 py-2.5 rounded-xl bg-[#115D3F] text-white text-sm font-bold hover:bg-[#0D4A32] self-start"
          >
            + Đặt phần ăn nhanh
          </Link>
        </div>

        {!user && !authLoading && (
          <form onSubmit={handleLookupByPhone} className="safco-card p-4 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Phone className="w-4 h-4 text-[#72AC48] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="tel"
                inputMode="tel"
                value={lookupPhone}
                onChange={(e) => setLookupPhone(e.target.value)}
                placeholder="Nhập số điện thoại đặt cơm (VD: 0909123456)..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold focus:outline-none focus:border-[#115D3F]"
              />
            </div>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-xl bg-[#115D3F] hover:bg-[#0D4A32] text-white text-sm font-bold flex items-center justify-center gap-1.5"
            >
              <Search className="w-4 h-4" /> Tra cứu đơn
            </button>
          </form>
        )}

        {lookupError && (
          <p className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
            {lookupError}
          </p>
        )}

        {user && (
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
        )}

        {loading ? (
          <div className="space-y-3">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="safco-card h-32 animate-pulse bg-emerald-50/50" />
            ))}
          </div>
        ) : orders.length === 0 ? (
          <div className="safco-card p-12 text-center space-y-3">
            <PackageSearch className="w-10 h-10 text-[#72AC48] mx-auto" />
            <p className="font-bold text-slate-800">
              {user ? 'Chưa có đơn hàng nào' : 'Nhập SĐT đặt món để xem đơn hàng của bạn'}
            </p>
            <Link href="/" className="text-sm font-bold text-[#115D3F] hover:underline">
              Đặt suất ăn ngay trên 1 màn hình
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
                      SĐT: <strong>{order.receiverPhone}</strong> · {order.deliveryAddress}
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
                      href={getOrderLink(order)}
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
