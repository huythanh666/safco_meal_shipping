'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CheckCircle2, Download, Plus, Receipt, RefreshCw } from 'lucide-react';
import { DatePreset, DateRangeFilter } from '@/components/DateRangeFilter';
import { Navbar } from '@/components/Navbar';
import { useAuth } from '@/components/Providers';
import { PAYMENT_METHOD_LABEL, PAYMENT_STATUS_LABEL } from '@/components/StatusBadge';
import { apiFetch, formatDateTime, formatVND, getToken } from '@/lib/api';
import { Branch, PaymentMethod, PaymentStatus } from '@/lib/types';

interface AccountantOverview {
  summary: {
    totalRevenue: number;
    totalCogs: number;
    totalOperatingExpenses: number;
    grossProfit: number;
    netProfit: number;
    totalOrders: number;
    cancelledOrders: number;
    cancellationRate: number;
  };
  receivables: {
    totalAmount: number;
    count: number;
  };
  payables: {
    totalAmount: number;
    purchaseOrders: Array<{
      id: string;
      poCode: string;
      totalAmount: number;
      paidAmount: number;
      supplier: { name: string };
      branch: { code: string; name: string };
    }>;
  };
  refunds: Array<{
    id: string;
    amount: number;
    reason: string;
    status: 'PENDING' | 'APPROVED' | 'COMPLETED' | 'REJECTED';
    createdAt: string;
    order: { orderCode: string; receiverName: string };
    branch: { code: string; name: string };
  }>;
  expenses: Array<{
    id: string;
    category: string;
    amount: number;
    description: string;
    expenseDate: string;
    branch: { code: string; name: string };
  }>;
  payments: Array<{
    id: string;
    method: PaymentMethod;
    status: PaymentStatus;
    amount: number;
    reconciled: boolean;
    order: {
      orderCode: string;
      receiverName: string;
      branch: { code: string; name: string };
    };
  }>;
}

export default function AccountantPortalPage() {
  const { user, loading: authLoading } = useAuth();
  const [preset, setPreset] = useState<DatePreset>('this_month');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [branchId, setBranchId] = useState('');
  const [branches, setBranches] = useState<Branch[]>([]);
  const [data, setData] = useState<AccountantOverview | null>(null);
  const [loading, setLoading] = useState(true);

  const [showExpenseForm, setShowExpenseForm] = useState(false);
  const [expForm, setExpForm] = useState({
    category: 'UTILITIES',
    amount: 50000,
    description: '',
    branchId: '',
  });

  const loadData = async () => {
    if (preset === 'custom' && (!from || !to)) return;
    setLoading(true);
    try {
      const params = new URLSearchParams({ preset });
      if (preset === 'custom') {
        params.set('from', from);
        params.set('to', to);
      }
      if (branchId) params.set('branchId', branchId);
      const [overview, branchList] = await Promise.all([
        apiFetch<AccountantOverview>(`/accountant/overview?${params.toString()}`),
        apiFetch<Branch[]>('/branches'),
      ]);
      setData(overview);
      setBranches(branchList);
      if (branchList.length > 0 && !expForm.branchId) {
        setExpForm((p) => ({ ...p, branchId: branchList[0].id }));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user && (user.role === 'ACCOUNTANT' || user.role === 'SUPER_ADMIN')) {
      loadData();
    } else if (!authLoading) {
      setLoading(false);
    }
  }, [user, authLoading, preset, from, to, branchId]);

  const handleReconcile = async (paymentId: string) => {
    await apiFetch(`/accountant/payments/${paymentId}/reconcile`, { method: 'PATCH' });
    loadData();
  };

  const handleRefund = async (refundId: string, status: 'APPROVED' | 'COMPLETED' | 'REJECTED') => {
    await apiFetch(`/accountant/refunds/${refundId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
    loadData();
  };

  const handleCreateExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/accountant/expenses', {
      method: 'POST',
      body: JSON.stringify({ ...expForm, amount: Number(expForm.amount) }),
    });
    setShowExpenseForm(false);
    setExpForm((p) => ({ ...p, description: '' }));
    loadData();
  };

  const handleExportCsv = async () => {
    const token = getToken();
    const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';
    const params = new URLSearchParams({ preset });
    if (preset === 'custom') {
      params.set('from', from);
      params.set('to', to);
    }
    if (branchId) params.set('branchId', branchId);

    const res = await fetch(`${apiBase}/accountant/export?${params.toString()}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `safco-bao-cao-tai-chinh-${preset}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!authLoading && (!user || (user.role !== 'ACCOUNTANT' && user.role !== 'SUPER_ADMIN'))) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-1 flex items-center justify-center p-4">
          <div className="safco-card p-8 max-w-md text-center space-y-4">
            <Receipt className="w-10 h-10 text-[#115D3F] mx-auto" />
            <h1 className="text-xl font-extrabold text-[#115D3F]">Cổng Kế toán Tài chính</h1>
            <p className="text-sm text-slate-500">
              Vui lòng đăng nhập tài khoản Kế toán (`ketoan@safco.vn`) hoặc Giám đốc để truy cập.
            </p>
            <Link href="/login" className="inline-block px-5 py-2.5 rounded-xl bg-[#115D3F] text-white font-bold text-sm">
              Đăng nhập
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
            <h1 className="text-2xl font-extrabold text-[#115D3F]">
              Cổng Kế Toán — Đối soát, Công nợ & Tài chính
            </h1>
            <p className="text-sm text-slate-500">
              Doanh thu, giá vốn COGS, chi phí vận hành, công nợ thu/trả, hoàn tiền và xuất báo cáo
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#B8DEC4] bg-white text-xs font-semibold text-[#115D3F]"
            >
              <option value="">Tất cả chi nhánh</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            <button
              onClick={() => setShowExpenseForm(!showExpenseForm)}
              className="px-3.5 py-2 rounded-xl bg-[#72AC48] text-white text-xs font-bold flex items-center gap-1"
            >
              <Plus className="w-4 h-4" /> Ghi chi phí
            </button>
            <button
              onClick={handleExportCsv}
              className="px-4 py-2 rounded-xl bg-[#115D3F] text-white text-xs font-bold flex items-center gap-1.5"
            >
              <Download className="w-4 h-4" /> Xuất báo cáo CSV
            </button>
            <button
              onClick={loadData}
              className="p-2 rounded-xl border border-[#DCECE0] bg-white text-[#115D3F]"
              title="Làm mới"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        <DateRangeFilter
          preset={preset}
          from={from}
          to={to}
          onChange={(next) => {
            setPreset(next.preset);
            setFrom(next.from);
            setTo(next.to);
          }}
        />

        {showExpenseForm && (
          <form onSubmit={handleCreateExpense} className="safco-card p-5 space-y-3 border-2 border-[#72AC48]">
            <h2 className="font-extrabold text-[#115D3F]">Ghi nhận chi phí vận hành mới</h2>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <select
                value={expForm.branchId}
                onChange={(e) => setExpForm({ ...expForm, branchId: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              <select
                value={expForm.category}
                onChange={(e) => setExpForm({ ...expForm, category: e.target.value })}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
              >
                <option value="UTILITIES">Điện / Nước / Gas</option>
                <option value="PACKAGING">Bao bì / Hộp cơm</option>
                <option value="DELIVERY_FUEL">Xăng xe giao hàng</option>
                <option value="LABOR">Nhân công</option>
                <option value="INGREDIENTS">Nguyên liệu mua lẻ</option>
                <option value="OTHER">Chi phí khác</option>
              </select>
              <input
                type="number"
                required
                min={1000}
                value={expForm.amount}
                onChange={(e) => setExpForm({ ...expForm, amount: Number(e.target.value) })}
                placeholder="Số tiền (VNĐ)"
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
              <input
                required
                value={expForm.description}
                onChange={(e) => setExpForm({ ...expForm, description: e.target.value })}
                placeholder="Diễn giải chi phí..."
                className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setShowExpenseForm(false)} className="px-4 py-2 text-sm">
                Hủy
              </button>
              <button type="submit" className="px-5 py-2 rounded-xl bg-[#115D3F] text-white text-sm font-bold">
                Lưu chứng từ chi phí
              </button>
            </div>
          </form>
        )}

        {loading || !data ? (
          <div className="safco-card p-8 text-center text-slate-500">Đang tải dữ liệu kế toán...</div>
        ) : (
          <div className="space-y-6">
            {/* Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
              <div className="safco-card p-4">
                <p className="text-xs text-slate-500 font-semibold">Doanh thu</p>
                <p className="text-xl font-extrabold text-[#115D3F] mt-1">
                  {formatVND(data.summary.totalRevenue)}
                </p>
              </div>
              <div className="safco-card p-4">
                <p className="text-xs text-slate-500 font-semibold">Giá vốn (COGS)</p>
                <p className="text-xl font-extrabold text-amber-700 mt-1">
                  {formatVND(data.summary.totalCogs)}
                </p>
              </div>
              <div className="safco-card p-4">
                <p className="text-xs text-slate-500 font-semibold">Chi phí vận hành</p>
                <p className="text-xl font-extrabold text-slate-800 mt-1">
                  {formatVND(data.summary.totalOperatingExpenses)}
                </p>
              </div>
              <div className="safco-card p-4">
                <p className="text-xs text-slate-500 font-semibold">Công nợ phải thu (COD)</p>
                <p className="text-xl font-extrabold text-sky-700 mt-1">
                  {formatVND(data.receivables.totalAmount)}
                </p>
                <p className="text-[11px] text-slate-500">{data.receivables.count} đơn chưa thu</p>
              </div>
              <div className="safco-card p-4">
                <p className="text-xs text-slate-500 font-semibold">Công nợ phải trả NCC</p>
                <p className="text-xl font-extrabold text-red-600 mt-1">
                  {formatVND(data.payables.totalAmount)}
                </p>
                <p className="text-[11px] text-slate-500">
                  {data.payables.purchaseOrders.length} phiếu nhập
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Refunds Queue */}
              <div className="safco-card p-5 space-y-3">
                <h2 className="font-extrabold text-[#115D3F]">Quản lý hoàn tiền (Refunds)</h2>
                {data.refunds.length === 0 ? (
                  <p className="text-sm text-slate-500">Không có yêu cầu hoàn tiền nào.</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {data.refunds.map((r) => (
                      <div key={r.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                        <div>
                          <p className="font-bold text-[#115D3F]">
                            {r.order.orderCode} · {formatVND(r.amount)}
                          </p>
                          <p className="text-xs text-slate-600">{r.reason}</p>
                          <p className="text-[11px] text-slate-400">
                            {r.branch.code} · {formatDateTime(r.createdAt)}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {r.status === 'PENDING' ? (
                            <>
                              <button
                                onClick={() => handleRefund(r.id, 'COMPLETED')}
                                className="px-2.5 py-1 rounded-lg bg-[#115D3F] text-white text-xs font-bold"
                              >
                                Hoàn tất
                              </button>
                              <button
                                onClick={() => handleRefund(r.id, 'REJECTED')}
                                className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 text-xs font-bold"
                              >
                                Từ chối
                              </button>
                            </>
                          ) : (
                            <span className="px-2.5 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-bold">
                              {r.status}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Expenses Log */}
              <div className="safco-card p-5 space-y-3">
                <h2 className="font-extrabold text-[#115D3F]">Chi phí vận hành gần đây</h2>
                {data.expenses.length === 0 ? (
                  <p className="text-sm text-slate-500">Chưa có chi phí ghi nhận trong kỳ.</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {data.expenses.map((e) => (
                      <div key={e.id} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                        <div>
                          <p className="font-semibold text-slate-800">{e.description}</p>
                          <p className="text-xs text-slate-500">
                            {e.branch.code} · {e.category} · {formatDateTime(e.expenseDate)}
                          </p>
                        </div>
                        <span className="font-bold text-red-600 shrink-0">
                          -{formatVND(e.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Payment Reconciliation */}
            <div className="safco-card p-5 space-y-3 overflow-x-auto">
              <h2 className="font-extrabold text-[#115D3F]">Đối soát đơn hàng & Thanh toán</h2>
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="py-2 pr-3">Mã đơn</th>
                    <th className="py-2 pr-3">Chi nhánh</th>
                    <th className="py-2 pr-3">Hình thức</th>
                    <th className="py-2 pr-3">Số tiền</th>
                    <th className="py-2 pr-3">TT Thanh toán</th>
                    <th className="py-2 text-right">Đối soát</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.payments.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2.5 pr-3 font-bold text-[#115D3F]">{p.order.orderCode}</td>
                      <td className="py-2.5 pr-3 text-xs">{p.order.branch.code}</td>
                      <td className="py-2.5 pr-3 text-xs">{PAYMENT_METHOD_LABEL[p.method]}</td>
                      <td className="py-2.5 pr-3 font-bold">{formatVND(p.amount)}</td>
                      <td className="py-2.5 pr-3">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                            PAYMENT_STATUS_LABEL[p.status].cls
                          }`}
                        >
                          {PAYMENT_STATUS_LABEL[p.status].label}
                        </span>
                      </td>
                      <td className="py-2.5 text-right">
                        {p.reconciled ? (
                          <span className="inline-flex items-center gap-1 text-xs font-bold text-[#115D3F]">
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#72AC48]" /> Đã đối soát
                          </span>
                        ) : (
                          <button
                            onClick={() => handleReconcile(p.id)}
                            className="px-3 py-1 rounded-lg bg-[#E6F4EA] hover:bg-[#115D3F] text-[#115D3F] hover:text-white text-xs font-bold"
                          >
                            Xác nhận đối soát
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
