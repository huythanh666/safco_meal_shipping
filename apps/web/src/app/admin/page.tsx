'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, ClipboardList, DollarSign, Radio, ShoppingBag, Truck } from 'lucide-react';
import { AdminShell } from '@/components/AdminShell';
import { useAuth } from '@/components/Providers';
import { ORDER_STATUS_META, OrderStatusBadge } from '@/components/StatusBadge';
import { apiFetch, formatDateTime, formatVND } from '@/lib/api';
import { playNewOrderChime, useOrderRealtime } from '@/lib/useOrderRealtime';
import { Order, OrderStatus } from '@/lib/types';

interface DashboardData {
  kpis: {
    todayRevenue: number;
    todayOrderCount: number;
    pendingOrders: number;
    deliveringOrders: number;
    totalCustomers: number;
    availableShippers: number;
    totalShippers: number;
    lowStockCount: number;
  };
  statusBreakdown: Array<{ status: OrderStatus; count: number }>;
  lowStockFoods: Array<{ id: string; name: string; stock: number; price: number }>;
  topFoods: Array<{ id: string; name: string; soldCount: number; stock: number; price: number; imageUrl: string }>;
  recentOrders: Order[];
}

export default function AdminDashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(async (opts: { silent?: boolean } = {}) => {
    if (!opts.silent) setLoading(true);
    try {
      const res = await apiFetch<DashboardData>('/admin/dashboard');
      setData(res);
    } catch {
      if (!opts.silent) setData(null);
    } finally {
      if (!opts.silent) setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const { liveConnected } = useOrderRealtime({
    streamPath: user ? '/orders/stream' : null,
    enabled: Boolean(user),
    onSync: () => loadDashboard({ silent: true }),
    onOrderEvent: (ev) => {
      if (ev.type === 'ORDER_CREATED') {
        playNewOrderChime();
      }
    },
  });

  return (
    <AdminShell
      title="Dashboard vận hành bếp"
      subtitle="Tổng quan doanh thu, đơn hàng, tồn kho suất ăn và đội ngũ Shipper"
      actions={
        <div className="flex items-center gap-2">
          <span
            className={`hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border ${
              liveConnected
                ? 'bg-[#E6F4EA] text-[#115D3F] border-[#B8DEC4]'
                : 'bg-slate-100 text-slate-600 border-slate-200'
            }`}
          >
            <Radio className={`w-3.5 h-3.5 ${liveConnected ? 'text-emerald-600 animate-pulse' : ''}`} />
            {liveConnected ? 'Trực tiếp' : 'Tự động làm mới'}
          </span>
          <Link
            href="/admin/orders"
            className="px-4 py-2 rounded-xl bg-[#115D3F] text-white text-sm font-bold hover:bg-[#0D4A32]"
          >
            Xử lý đơn mới ({data?.kpis.pendingOrders ?? 0})
          </Link>
        </div>
      }
    >
      {loading || !data ? (
        <div className="safco-card p-8 text-center text-slate-500">Đang tải số liệu Dashboard...</div>
      ) : (
        <div className="space-y-6">
          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="safco-card p-4 space-y-1">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Doanh thu hôm nay</span>
                <DollarSign className="w-4 h-4 text-[#72AC48]" />
              </div>
              <p className="text-2xl font-extrabold text-[#115D3F]">
                {formatVND(data.kpis.todayRevenue)}
              </p>
              <p className="text-xs text-slate-500">{data.kpis.todayOrderCount} đơn trong ngày</p>
            </div>

            <div className="safco-card p-4 space-y-1">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Đơn chờ bếp xác nhận</span>
                <ClipboardList className="w-4 h-4 text-amber-500" />
              </div>
              <p className="text-2xl font-extrabold text-amber-600">{data.kpis.pendingOrders}</p>
              <p className="text-xs text-slate-500">
                Đang giao: {data.kpis.deliveringOrders} đơn
              </p>
            </div>

            <div className="safco-card p-4 space-y-1">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Shipper sẵn sàng</span>
                <Truck className="w-4 h-4 text-[#115D3F]" />
              </div>
              <p className="text-2xl font-extrabold text-[#115D3F]">
                {data.kpis.availableShippers} / {data.kpis.totalShippers}
              </p>
              <p className="text-xs text-slate-500">{data.kpis.totalCustomers} khách hàng đã đăng ký</p>
            </div>

            <div className="safco-card p-4 space-y-1">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Cảnh báo sắp hết kho</span>
                <AlertTriangle className="w-4 h-4 text-red-500" />
              </div>
              <p className="text-2xl font-extrabold text-red-600">{data.kpis.lowStockCount}</p>
              <p className="text-xs text-slate-500">Món còn ≤ 15 suất</p>
            </div>
          </div>

          {/* Status Breakdown */}
          <div className="safco-card p-5 space-y-3">
            <h2 className="font-extrabold text-[#115D3F]">Phân bổ trạng thái đơn hàng</h2>
            <div className="flex flex-wrap gap-3">
              {data.statusBreakdown.map((s) => (
                <div
                  key={s.status}
                  className="px-3.5 py-2 rounded-xl bg-[#F5FBF6] border border-[#DCECE0] flex items-center gap-2 text-sm"
                >
                  <span className="font-semibold text-slate-700">
                    {ORDER_STATUS_META[s.status]?.label || s.status}:
                  </span>
                  <span className="font-extrabold text-[#115D3F]">{s.count}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Low Stock */}
            <div className="safco-card p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-extrabold text-[#115D3F]">Món sắp hết tồn kho</h2>
                <Link href="/admin/foods" className="text-xs font-bold text-[#5C9334] hover:underline">
                  Nhập thêm kho
                </Link>
              </div>
              {data.lowStockFoods.length === 0 ? (
                <p className="text-sm text-slate-500">Tất cả món ăn đều đủ tồn kho.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {data.lowStockFoods.map((f) => (
                    <div key={f.id} className="py-2.5 flex items-center justify-between text-sm">
                      <span className="font-medium text-slate-800">{f.name}</span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                          f.stock <= 3 ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        Còn {f.stock} suất
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Top Foods */}
            <div className="safco-card p-5 space-y-3">
              <h2 className="font-extrabold text-[#115D3F] flex items-center gap-2">
                <ShoppingBag className="w-4 h-4 text-[#72AC48]" /> Top món bán chạy
              </h2>
              <div className="divide-y divide-slate-100">
                {data.topFoods.map((f) => (
                  <div key={f.id} className="py-2.5 flex items-center justify-between text-sm gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img src={f.imageUrl} alt={f.name} className="w-9 h-9 rounded-lg object-cover" />
                      <span className="font-medium text-slate-800 truncate">{f.name}</span>
                    </div>
                    <span className="text-xs font-bold text-[#115D3F] shrink-0">
                      {f.soldCount} đã bán · kho {f.stock}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Recent Orders */}
          <div className="safco-card p-5 space-y-3 overflow-x-auto">
            <div className="flex items-center justify-between">
              <h2 className="font-extrabold text-[#115D3F]">Đơn hàng gần nhất</h2>
              <Link href="/admin/orders" className="text-xs font-bold text-[#5C9334] hover:underline">
                Xem tất cả
              </Link>
            </div>
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2 pr-3">Mã đơn</th>
                  <th className="py-2 pr-3">Khách hàng</th>
                  <th className="py-2 pr-3">Tổng tiền</th>
                  <th className="py-2 pr-3">Shipper</th>
                  <th className="py-2 pr-3">Trạng thái</th>
                  <th className="py-2">Thời gian</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.recentOrders.map((o) => (
                  <tr key={o.id}>
                    <td className="py-2.5 pr-3 font-bold text-[#115D3F]">{o.orderCode}</td>
                    <td className="py-2.5 pr-3">{o.customer?.fullName || o.receiverName}</td>
                    <td className="py-2.5 pr-3 font-semibold">{formatVND(o.totalAmount)}</td>
                    <td className="py-2.5 pr-3 text-slate-600">{o.shipper?.fullName || 'Chưa gán'}</td>
                    <td className="py-2.5 pr-3">
                      <OrderStatusBadge status={o.status} />
                    </td>
                    <td className="py-2.5 text-xs text-slate-500">{formatDateTime(o.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
