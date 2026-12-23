'use client';

import { useCallback, useEffect, useState } from 'react';
import { Bell, Building2, Radio, RefreshCw, Search, X } from 'lucide-react';
import { AdminShell } from '@/components/AdminShell';
import { CancelOrderModal } from '@/components/CancelOrderModal';
import { useAuth } from '@/components/Providers';
import { OrderStatusBadge } from '@/components/StatusBadge';
import { apiFetch, formatDateTime, formatVND } from '@/lib/api';
import { playNewOrderChime, useOrderRealtime } from '@/lib/useOrderRealtime';
import { Branch, Order, OrderStatus } from '@/lib/types';

interface ShipperOption {
  id: string;
  fullName: string;
  phone: string;
  shipperStatus: string;
  vehiclePlate?: string | null;
  vehicleBrand?: string | null;
}

export default function AdminOrdersPage() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [shippers, setShippers] = useState<ShipperOption[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [branchFilter, setBranchFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);
  const [cancelling, setCancelling] = useState(false);

  const loadOrders = useCallback(
    async (opts: { silent?: boolean } = {}) => {
      if (!opts.silent) setLoading(true);
      try {
        const params = new URLSearchParams();
        if (statusFilter) params.set('status', statusFilter);
        if (search.trim()) params.set('search', search.trim());
        if (branchFilter) params.set('branchId', branchFilter);

        const [orderList, shipperList, branchList] = await Promise.all([
          apiFetch<Order[]>(`/admin/orders?${params.toString()}`),
          apiFetch<ShipperOption[]>(`/admin/shippers${branchFilter ? `?branchId=${branchFilter}` : ''}`),
          user?.role === 'SUPER_ADMIN' ? apiFetch<Branch[]>('/branches') : Promise.resolve([]),
        ]);
        setOrders(orderList);
        setShippers(shipperList);
        setBranches(branchList);
      } finally {
        if (!opts.silent) setLoading(false);
      }
    },
    [statusFilter, search, branchFilter, user?.role],
  );

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const { liveConnected, lastAlert, clearLastAlert } = useOrderRealtime({
    streamPath: user ? '/orders/stream' : null,
    enabled: Boolean(user),
    onSync: () => loadOrders({ silent: true }),
    onOrderEvent: (ev) => {
      if (ev.type === 'ORDER_CREATED') {
        playNewOrderChime();
      }
    },
  });

  const updateStatus = async (orderId: string, status: OrderStatus) => {
    await apiFetch(`/admin/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    loadOrders();
  };

  const handleConfirmCancel = async (reason: string) => {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      await apiFetch(`/orders/${cancelTarget.id}/cancel`, {
        method: 'POST',
        body: JSON.stringify({ reason }),
      });
      setCancelTarget(null);
      loadOrders();
    } finally {
      setCancelling(false);
    }
  };

  const assignShipper = async (orderId: string, shipperId: string) => {
    if (!shipperId) return;
    await apiFetch(`/admin/orders/${orderId}/assign-shipper`, {
      method: 'PATCH',
      body: JSON.stringify({ shipperId }),
    });
    loadOrders();
  };

  return (
    <AdminShell
      title="Quản lý đơn hàng"
      subtitle={
        user?.role === 'SUPER_ADMIN'
          ? 'Theo dõi và điều phối đơn hàng toàn hệ thống các chi nhánh'
          : `Đơn hàng thuộc ${user?.branchName || 'chi nhánh phụ trách'}`
      }
      actions={
        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border ${
              liveConnected
                ? 'bg-[#E6F4EA] text-[#115D3F] border-[#B8DEC4]'
                : 'bg-slate-100 text-slate-600 border-slate-200'
            }`}
          >
            <Radio className={`w-3.5 h-3.5 ${liveConnected ? 'text-emerald-600 animate-pulse' : ''}`} />
            {liveConnected ? 'Đang cập nhật trực tiếp' : 'Tự động làm mới'}
          </span>
          <button
            type="button"
            onClick={() => loadOrders()}
            className="px-3 py-1.5 rounded-xl border border-[#DCECE0] bg-white text-xs font-bold text-[#115D3F] flex items-center gap-1"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Làm mới
          </button>
        </div>
      }
    >
      {lastAlert && lastAlert.type === 'ORDER_CREATED' && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 text-[#115D3F] flex items-center justify-between gap-3 shadow-sm">
          <div className="flex items-center gap-2.5 text-sm font-bold">
            <Bell className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>
              Có đơn hàng mới vừa đặt: <span className="underline">{lastAlert.orderCode}</span>
              {typeof lastAlert.totalAmount === 'number'
                ? ` — ${formatVND(lastAlert.totalAmount)}`
                : ''}
            </span>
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

      <div className="safco-card p-4 flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadOrders()}
            placeholder="Tìm theo mã đơn SAF-..., tên hoặc SĐT khách..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm"
          />
        </div>
        {user?.role === 'SUPER_ADMIN' && branches.length > 0 && (
          <select
            value={branchFilter}
            onChange={(e) => setBranchFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
          >
            <option value="">Tất cả chi nhánh</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        )}
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
        >
          <option value="">Tất cả trạng thái</option>
          <option value="PENDING">Chờ xác nhận</option>
          <option value="CONFIRMED">Đã xác nhận</option>
          <option value="PREPARING">Đang chế biến</option>
          <option value="READY_FOR_PICKUP">Chờ Shipper lấy</option>
          <option value="DELIVERING">Đang giao</option>
          <option value="COMPLETED">Hoàn thành</option>
          <option value="CANCELLED">Đã hủy</option>
        </select>
        <button
          onClick={() => loadOrders()}
          className="px-4 py-2 rounded-xl bg-[#115D3F] text-white text-sm font-bold"
        >
          Lọc
        </button>
      </div>

      <div className="space-y-3">
        {loading ? (
          <div className="safco-card p-8 text-center text-slate-500">Đang tải đơn hàng...</div>
        ) : orders.length === 0 ? (
          <div className="safco-card p-8 text-center text-slate-500">Không có đơn hàng nào.</div>
        ) : (
          orders.map((o) => (
            <div key={o.id} className="safco-card p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span className="font-extrabold text-[#115D3F]">{o.orderCode}</span>
                  <OrderStatusBadge status={o.status} />
                  {o.branch && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-xs font-semibold">
                      <Building2 className="w-3 h-3" /> {o.branch.code}
                    </span>
                  )}
                </div>
                <span className="text-xs text-slate-500">{formatDateTime(o.createdAt)}</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                <div className="md:col-span-5 space-y-1 text-sm">
                  <p className="font-bold text-slate-900">
                    {o.receiverName} · {o.receiverPhone}
                  </p>
                  <p className="text-xs text-slate-600">{o.deliveryAddress}</p>
                  <p className="text-xs text-[#5C9334] font-medium">Giờ giao: {o.deliverySlot}</p>
                  {o.shipper && (
                    <p className="text-xs text-[#115D3F] font-semibold">
                      Shipper: {o.shipper.fullName} ({o.shipper.vehicleBrand || 'Xe máy'} ·{' '}
                      {o.shipper.vehiclePlate || 'Chưa có biển số'})
                    </p>
                  )}
                </div>

                <div className="md:col-span-4 text-xs text-slate-700 space-y-1">
                  {o.items.map((i) => (
                    <p key={i.id}>
                      <strong>{i.quantity}x</strong> {i.foodName}
                    </p>
                  ))}
                  <p className="text-sm font-extrabold text-[#115D3F] pt-1">
                    Tổng: {formatVND(o.totalAmount)} ({o.payment?.method})
                  </p>
                </div>

                <div className="md:col-span-3 space-y-2">
                  {o.status !== 'COMPLETED' && o.status !== 'CANCELLED' && (
                    <>
                      <select
                        value={o.shipperId || ''}
                        onChange={(e) => assignShipper(o.id, e.target.value)}
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium"
                      >
                        <option value="">-- Gán Shipper --</option>
                        {shippers.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.fullName} · {s.vehiclePlate || s.shipperStatus}
                          </option>
                        ))}
                      </select>

                      <div className="flex flex-wrap gap-1.5">
                        {o.status === 'PENDING' && (
                          <button
                            onClick={() => updateStatus(o.id, 'CONFIRMED')}
                            className="px-2.5 py-1 rounded-lg bg-[#115D3F] text-white text-xs font-bold"
                          >
                            Xác nhận
                          </button>
                        )}
                        {o.status === 'CONFIRMED' && (
                          <button
                            onClick={() => updateStatus(o.id, 'PREPARING')}
                            className="px-2.5 py-1 rounded-lg bg-[#72AC48] text-white text-xs font-bold"
                          >
                            Bắt đầu nấu
                          </button>
                        )}
                        {o.status === 'PREPARING' && (
                          <button
                            onClick={() => updateStatus(o.id, 'READY_FOR_PICKUP')}
                            className="px-2.5 py-1 rounded-lg bg-teal-600 text-white text-xs font-bold"
                          >
                            Chờ Shipper lấy
                          </button>
                        )}
                        <button
                          onClick={() => setCancelTarget(o)}
                          className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 border border-red-200 text-xs font-bold hover:bg-red-100"
                        >
                          Hủy & hoàn kho
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      <CancelOrderModal
        isOpen={Boolean(cancelTarget)}
        orderCode={cancelTarget?.orderCode || ''}
        totalAmount={cancelTarget?.totalAmount}
        submitting={cancelling}
        onClose={() => setCancelTarget(null)}
        onConfirm={handleConfirmCancel}
      />
    </AdminShell>
  );
}
