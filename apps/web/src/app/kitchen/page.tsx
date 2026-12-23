'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Bell, CheckCircle2, ChefHat, Clock, DollarSign, Flame, Lock, Radio, RefreshCw, X } from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { useAuth } from '@/components/Providers';
import { OrderStatusBadge } from '@/components/StatusBadge';
import { apiFetch, formatDateTime, formatVND } from '@/lib/api';
import { playNewOrderChime, useOrderRealtime } from '@/lib/useOrderRealtime';
import { OrderStatus } from '@/lib/types';

interface KitchenOrder {
  id: string;
  orderCode: string;
  status: OrderStatus;
  deliverySlot: string;
  note?: string | null;
  createdAt: string;
  items: Array<{ id: string; productId: string; foodName: string; quantity: number; note?: string | null }>;
}

interface KitchenDashboard {
  canViewTodayRevenue: boolean;
  todaySalesRevenue: number | null;
  summary: {
    totalOrdersToday: number;
    totalPortionsToPrepare: number;
    pendingCount: number;
    preparingCount: number;
    completedCount: number;
  };
  dishesToPrepare: Array<{
    productId: string;
    foodName: string;
    pendingQty: number;
    preparingQty: number;
    totalQty: number;
  }>;
  ingredientsNeeded: Array<{
    ingredientId: string;
    sku: string;
    name: string;
    unit: string;
    totalQty: number;
  }>;
  pendingOrders: KitchenOrder[];
  preparingOrders: KitchenOrder[];
  completedOrders: KitchenOrder[];
}

export default function KitchenPortalPage() {
  const { user, loading: authLoading } = useAuth();
  const [data, setData] = useState<KitchenDashboard | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async (opts: { silent?: boolean } = {}) => {
    try {
      const res = await apiFetch<KitchenDashboard>('/kitchen/dashboard');
      setData(res);
    } catch {
      if (!opts.silent) setData(null);
    } finally {
      if (!opts.silent) setLoading(false);
    }
  }, []);

  const canAccessKitchen = Boolean(
    user &&
      (user.role === 'KITCHEN_STAFF' || user.role === 'ADMIN' || user.role === 'SUPER_ADMIN'),
  );

  useEffect(() => {
    if (canAccessKitchen) {
      load();
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [canAccessKitchen, authLoading, load]);

  const { liveConnected, lastAlert, clearLastAlert } = useOrderRealtime({
    streamPath: canAccessKitchen ? '/orders/stream' : null,
    enabled: canAccessKitchen,
    onSync: () => load({ silent: true }),
    onOrderEvent: (ev) => {
      if (ev.type === 'ORDER_CREATED') {
        playNewOrderChime();
      }
    },
  });

  const updateOrder = async (orderId: string, status: OrderStatus) => {
    await apiFetch(`/kitchen/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    load();
  };

  if (
    !authLoading &&
    (!user ||
      (user.role !== 'KITCHEN_STAFF' && user.role !== 'ADMIN' && user.role !== 'SUPER_ADMIN'))
  ) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-1 flex items-center justify-center p-4">
          <div className="safco-card p-8 max-w-md text-center space-y-4">
            <ChefHat className="w-10 h-10 text-[#72AC48] mx-auto" />
            <h1 className="text-xl font-extrabold text-[#115D3F]">Khu vực Nhân viên Bếp</h1>
            <p className="text-sm text-slate-500">
              Vui lòng đăng nhập bằng tài khoản Nhân viên Bếp (`bep@safco.vn`) để xem danh sách món cần nấu.
            </p>
            <Link href="/login" className="inline-block px-5 py-2.5 rounded-xl bg-[#115D3F] text-white font-bold text-sm">
              Đăng nhập Bếp
            </Link>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F9F6]">
      <Navbar />
      <main className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 flex-1 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-[#115D3F] flex items-center gap-2">
              <ChefHat className="w-6 h-6 text-[#72AC48]" />
              Bảng điều phối Bếp {user?.branchName ? `— ${user.branchName}` : ''}
            </h1>
            <p className="text-sm text-slate-500">
              Chỉ hiển thị đơn cần chế biến, số lượng suất ăn & định lượng nguyên liệu (ẩn toàn bộ giá vốn/lợi nhuận)
            </p>
          </div>
          <div className="flex items-center gap-2">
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
            <button
              onClick={() => load()}
              className="px-3.5 py-2 rounded-xl border border-[#DCECE0] bg-white text-xs font-bold text-[#115D3F] flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Cập nhật bếp
            </button>
          </div>
        </div>

        {lastAlert && lastAlert.type === 'ORDER_CREATED' && (
          <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 text-[#115D3F] flex items-center justify-between gap-3 shadow-sm">
            <div className="flex items-center gap-2.5 text-sm font-bold">
              <Bell className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Bếp vừa nhận đơn hàng mới: {lastAlert.orderCode}</span>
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

        {loading || !data ? (
          <div className="safco-card p-8 text-center text-slate-500">Đang tải dữ liệu bếp...</div>
        ) : (
          <div className="space-y-6">
            {/* Kitchen KPIs */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
              <div className="safco-card p-4">
                <p className="text-xs text-slate-500 font-semibold">Tổng đơn trong ngày</p>
                <p className="text-2xl font-extrabold text-[#115D3F] mt-1">
                  {data.summary.totalOrdersToday}
                </p>
              </div>
              <div className="safco-card p-4">
                <p className="text-xs text-slate-500 font-semibold">Suất ăn cần chế biến</p>
                <p className="text-2xl font-extrabold text-[#72AC48] mt-1">
                  {data.summary.totalPortionsToPrepare} suất
                </p>
              </div>
              <div className="safco-card p-4">
                <p className="text-xs text-slate-500 font-semibold">Đơn chờ chế biến</p>
                <p className="text-2xl font-extrabold text-amber-600 mt-1">
                  {data.summary.pendingCount}
                </p>
              </div>
              <div className="safco-card p-4">
                <p className="text-xs text-slate-500 font-semibold">Đơn đang nấu</p>
                <p className="text-2xl font-extrabold text-sky-600 mt-1">
                  {data.summary.preparingCount}
                </p>
              </div>
              <div className="safco-card p-4">
                <p className="text-xs text-slate-500 font-semibold flex items-center justify-between">
                  Doanh thu ngày
                  {data.canViewTodayRevenue ? (
                    <DollarSign className="w-3.5 h-3.5 text-[#72AC48]" />
                  ) : (
                    <Lock className="w-3.5 h-3.5 text-slate-400" />
                  )}
                </p>
                {data.canViewTodayRevenue && data.todaySalesRevenue !== null ? (
                  <p className="text-xl font-extrabold text-[#115D3F] mt-1">
                    {formatVND(data.todaySalesRevenue)}
                  </p>
                ) : (
                  <p className="text-xs text-slate-400 mt-2">Chưa cấp quyền xem</p>
                )}
              </div>
            </div>

            {/* Dish Aggregation & Ingredient BOM (without costs) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="safco-card p-5 space-y-3">
                <h2 className="font-extrabold text-[#115D3F] flex items-center gap-2">
                  <Flame className="w-4 h-4 text-amber-500" /> Danh sách món & Số lượng cần làm
                </h2>
                {data.dishesToPrepare.length === 0 ? (
                  <p className="text-sm text-slate-500">Không có món nào đang chờ nấu.</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {data.dishesToPrepare.map((d) => (
                      <div key={d.productId} className="py-2.5 flex items-center justify-between text-sm">
                        <span className="font-bold text-slate-900">{d.foodName}</span>
                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs text-amber-700">Chờ: {d.pendingQty}</span>
                          <span className="text-xs text-sky-700">Đang nấu: {d.preparingQty}</span>
                          <span className="px-2.5 py-0.5 rounded-full bg-[#115D3F] text-white text-xs font-extrabold">
                            Tổng: {d.totalQty}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="safco-card p-5 space-y-3">
                <h2 className="font-extrabold text-[#115D3F]">
                  Định lượng nguyên liệu cần chuẩn bị (BOM)
                </h2>
                {data.ingredientsNeeded.length === 0 ? (
                  <p className="text-sm text-slate-500">Chưa phát sinh định lượng nguyên liệu cần chuẩn bị.</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {data.ingredientsNeeded.map((ing) => (
                      <div key={ing.ingredientId} className="py-2 flex items-center justify-between text-sm">
                        <span className="text-slate-800 font-medium">
                          {ing.name} <span className="text-xs text-slate-400">({ing.sku})</span>
                        </span>
                        <span className="font-extrabold text-[#115D3F]">
                          {ing.totalQty.toLocaleString('vi-VN')} {ing.unit}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* 3 Order Columns: Pending, Preparing, Completed */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {/* Pending */}
              <div className="safco-card p-4 space-y-3">
                <h3 className="font-extrabold text-amber-700 flex items-center gap-1.5">
                  <Clock className="w-4 h-4" /> Đơn chờ chế biến ({data.pendingOrders.length})
                </h3>
                <div className="space-y-3">
                  {data.pendingOrders.map((o) => (
                    <div key={o.id} className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-sm text-[#115D3F]">{o.orderCode}</span>
                        <OrderStatusBadge status={o.status} />
                      </div>
                      <p className="text-[11px] text-slate-500">
                        {o.deliverySlot} · {formatDateTime(o.createdAt)}
                      </p>
                      <div className="text-xs text-slate-800 space-y-0.5">
                        {o.items.map((i) => (
                          <p key={i.id}>
                            <strong>{i.quantity}x</strong> {i.foodName}
                            {i.note ? ` (${i.note})` : ''}
                          </p>
                        ))}
                      </div>
                      {o.note && <p className="text-[11px] text-amber-900 bg-white p-1.5 rounded">Ghi chú: {o.note}</p>}
                      <button
                        onClick={() => updateOrder(o.id, 'PREPARING')}
                        className="w-full py-2 rounded-lg bg-[#115D3F] hover:bg-[#0D4A32] text-white text-xs font-bold"
                      >
                        Bắt đầu chế biến
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Preparing */}
              <div className="safco-card p-4 space-y-3">
                <h3 className="font-extrabold text-sky-700 flex items-center gap-1.5">
                  <Flame className="w-4 h-4" /> Đang chế biến ({data.preparingOrders.length})
                </h3>
                <div className="space-y-3">
                  {data.preparingOrders.map((o) => (
                    <div key={o.id} className="p-3.5 rounded-xl bg-sky-50/70 border border-sky-200 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-extrabold text-sm text-[#115D3F]">{o.orderCode}</span>
                        <OrderStatusBadge status={o.status} />
                      </div>
                      <p className="text-[11px] text-slate-500">{o.deliverySlot}</p>
                      <div className="text-xs text-slate-800 space-y-0.5">
                        {o.items.map((i) => (
                          <p key={i.id}>
                            <strong>{i.quantity}x</strong> {i.foodName}
                          </p>
                        ))}
                      </div>
                      <button
                        onClick={() => updateOrder(o.id, 'READY_FOR_PICKUP')}
                        className="w-full py-2 rounded-lg bg-[#72AC48] hover:bg-[#5C9334] text-white text-xs font-bold"
                      >
                        Nấu xong · Chờ Shipper lấy
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* Completed */}
              <div className="safco-card p-4 space-y-3">
                <h3 className="font-extrabold text-[#115D3F] flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 text-[#72AC48]" /> Đã hoàn thành hôm nay ({data.completedOrders.length})
                </h3>
                <div className="space-y-2.5 max-h-[520px] overflow-y-auto">
                  {data.completedOrders.map((o) => (
                    <div key={o.id} className="p-3 rounded-xl bg-[#F5FBF6] border border-[#DCECE0] space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-xs text-[#115D3F]">{o.orderCode}</span>
                        <OrderStatusBadge status={o.status} />
                      </div>
                      <p className="text-xs text-slate-700">
                        {o.items.map((i) => `${i.quantity}x ${i.foodName}`).join(', ')}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
