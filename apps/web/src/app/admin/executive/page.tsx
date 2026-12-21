'use client';

import { useEffect, useState } from 'react';
import { BarChart3, Building2, DollarSign, Percent, ShoppingBag, TrendingUp } from 'lucide-react';
import { AdminShell } from '@/components/AdminShell';
import { DatePreset, DateRangeFilter } from '@/components/DateRangeFilter';
import { useAuth } from '@/components/Providers';
import { apiFetch, formatVND } from '@/lib/api';
import { Branch } from '@/lib/types';

interface ExecutiveAnalytics {
  period: { preset: string; from: string; to: string };
  summary: {
    totalRevenue: number;
    totalCogs: number;
    totalOperatingExpenses: number;
    grossProfit: number;
    netProfit: number;
    totalOrders: number;
    activeOrderCount: number;
    cancelledOrders: number;
    averageOrderValue: number;
    cancellationRate: number;
  };
  branchComparison: Array<{
    branchId: string;
    branchCode: string;
    branchName: string;
    totalOrders: number;
    cancelledOrders: number;
    cancellationRate: number;
    revenue: number;
    cogs: number;
    operatingExpenses: number;
    grossProfit: number;
    netProfit: number;
    avgOrderValue: number;
  }>;
}

export default function ExecutiveDashboardPage() {
  const { user } = useAuth();
  const [preset, setPreset] = useState<DatePreset>('this_month');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [branchId, setBranchId] = useState('');
  const [branches, setBranches] = useState<Branch[]>([]);
  const [data, setData] = useState<ExecutiveAnalytics | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (user?.role === 'SUPER_ADMIN') {
      apiFetch<Branch[]>('/branches').then(setBranches).catch(() => undefined);
    }
  }, [user]);

  useEffect(() => {
    if (preset === 'custom' && (!from || !to)) return;
    setLoading(true);
    const params = new URLSearchParams({ preset });
    if (preset === 'custom') {
      params.set('from', from);
      params.set('to', to);
    }
    if (branchId) params.set('branchId', branchId);

    apiFetch<ExecutiveAnalytics>(`/reports/executive?${params.toString()}`)
      .then(setData)
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [preset, from, to, branchId]);

  const s = data?.summary;

  return (
    <AdminShell
      title={user?.role === 'SUPER_ADMIN' ? 'Báo cáo Điều hành Giám Đốc' : 'Báo cáo Tài chính Chi nhánh'}
      subtitle="Tổng doanh thu, giá vốn (COGS), chi phí vận hành, lợi nhuận gộp/ròng và so sánh chi nhánh"
      actions={
        user?.role === 'SUPER_ADMIN' && branches.length > 0 ? (
          <select
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className="px-3.5 py-2 rounded-xl border border-[#B8DEC4] bg-white text-sm font-semibold text-[#115D3F]"
          >
            <option value="">Toàn hệ thống ({branches.length} chi nhánh)</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        ) : undefined
      }
    >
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

      {loading || !s ? (
        <div className="safco-card p-8 text-center text-slate-500">Đang tổng hợp báo cáo tài chính...</div>
      ) : (
        <div className="space-y-6">
          {/* 8 Executive KPIs */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="safco-card p-4 space-y-1">
              <p className="text-xs font-semibold text-slate-500 flex items-center justify-between">
                Tổng doanh thu <DollarSign className="w-4 h-4 text-[#115D3F]" />
              </p>
              <p className="text-2xl font-extrabold text-[#115D3F]">{formatVND(s.totalRevenue)}</p>
              <p className="text-xs text-slate-500">{s.activeOrderCount} đơn hợp lệ</p>
            </div>

            <div className="safco-card p-4 space-y-1">
              <p className="text-xs font-semibold text-slate-500 flex items-center justify-between">
                Tổng giá vốn hàng bán (COGS) <BarChart3 className="w-4 h-4 text-amber-600" />
              </p>
              <p className="text-2xl font-extrabold text-amber-700">{formatVND(s.totalCogs)}</p>
              <p className="text-xs text-slate-500">
                Tỷ trọng:{' '}
                {s.totalRevenue > 0 ? ((s.totalCogs / s.totalRevenue) * 100).toFixed(1) : '0.0'}% doanh thu
              </p>
            </div>

            <div className="safco-card p-4 space-y-1">
              <p className="text-xs font-semibold text-slate-500 flex items-center justify-between">
                Lợi nhuận gộp <TrendingUp className="w-4 h-4 text-[#72AC48]" />
              </p>
              <p className="text-2xl font-extrabold text-[#5C9334]">{formatVND(s.grossProfit)}</p>
              <p className="text-xs text-slate-500">Doanh thu - Giá vốn COGS</p>
            </div>

            <div className="safco-card p-4 space-y-1 border-2 border-[#72AC48]/40 bg-[#F5FBF6]">
              <p className="text-xs font-semibold text-[#115D3F] flex items-center justify-between">
                Lợi nhuận ròng <TrendingUp className="w-4 h-4 text-[#115D3F]" />
              </p>
              <p className="text-2xl font-extrabold text-[#115D3F]">{formatVND(s.netProfit)}</p>
              <p className="text-xs text-slate-600">
                Sau chi phí vận hành ({formatVND(s.totalOperatingExpenses)})
              </p>
            </div>

            <div className="safco-card p-4 space-y-1">
              <p className="text-xs font-semibold text-slate-500 flex items-center justify-between">
                Tổng chi phí vận hành <DollarSign className="w-4 h-4 text-slate-500" />
              </p>
              <p className="text-xl font-extrabold text-slate-900">
                {formatVND(s.totalOperatingExpenses)}
              </p>
            </div>

            <div className="safco-card p-4 space-y-1">
              <p className="text-xs font-semibold text-slate-500 flex items-center justify-between">
                Tổng số đơn hàng <ShoppingBag className="w-4 h-4 text-[#115D3F]" />
              </p>
              <p className="text-xl font-extrabold text-slate-900">{s.totalOrders} đơn</p>
            </div>

            <div className="safco-card p-4 space-y-1">
              <p className="text-xs font-semibold text-slate-500">Giá trị đơn hàng trung bình (AOV)</p>
              <p className="text-xl font-extrabold text-[#115D3F]">
                {formatVND(s.averageOrderValue)}
              </p>
            </div>

            <div className="safco-card p-4 space-y-1">
              <p className="text-xs font-semibold text-slate-500 flex items-center justify-between">
                Tỷ lệ đơn hàng bị hủy <Percent className="w-4 h-4 text-red-500" />
              </p>
              <p className="text-xl font-extrabold text-red-600">{s.cancellationRate}%</p>
              <p className="text-xs text-slate-500">{s.cancelledOrders} đơn đã hủy</p>
            </div>
          </div>

          {/* Branch Comparison Table */}
          <div className="safco-card p-5 space-y-3 overflow-x-auto">
            <h2 className="font-extrabold text-[#115D3F] flex items-center gap-2">
              <Building2 className="w-5 h-5 text-[#72AC48]" /> So sánh hiệu quả giữa các chi nhánh
            </h2>
            <table className="w-full text-sm text-left">
              <thead>
                <tr className="border-b border-slate-200 text-xs text-slate-500">
                  <th className="py-2 pr-3">Chi nhánh</th>
                  <th className="py-2 pr-3 text-right">Số đơn</th>
                  <th className="py-2 pr-3 text-right">Tỷ lệ hủy</th>
                  <th className="py-2 pr-3 text-right">AOV</th>
                  <th className="py-2 pr-3 text-right">Doanh thu</th>
                  <th className="py-2 pr-3 text-right">Giá vốn COGS</th>
                  <th className="py-2 pr-3 text-right">Chi phí VH</th>
                  <th className="py-2 pr-3 text-right">LN Gộp</th>
                  <th className="py-2 text-right">LN Ròng</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.branchComparison.map((b) => (
                  <tr key={b.branchId}>
                    <td className="py-3 pr-3">
                      <p className="font-bold text-[#115D3F]">{b.branchName}</p>
                      <p className="text-[11px] text-slate-500">{b.branchCode}</p>
                    </td>
                    <td className="py-3 pr-3 text-right font-semibold">{b.totalOrders}</td>
                    <td className="py-3 pr-3 text-right text-red-600 font-semibold">
                      {b.cancellationRate}%
                    </td>
                    <td className="py-3 pr-3 text-right">{formatVND(b.avgOrderValue)}</td>
                    <td className="py-3 pr-3 text-right font-bold text-[#115D3F]">
                      {formatVND(b.revenue)}
                    </td>
                    <td className="py-3 pr-3 text-right text-amber-700">{formatVND(b.cogs)}</td>
                    <td className="py-3 pr-3 text-right text-slate-600">
                      {formatVND(b.operatingExpenses)}
                    </td>
                    <td className="py-3 pr-3 text-right font-semibold text-[#5C9334]">
                      {formatVND(b.grossProfit)}
                    </td>
                    <td className="py-3 text-right font-extrabold text-[#115D3F]">
                      {formatVND(b.netProfit)}
                    </td>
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
