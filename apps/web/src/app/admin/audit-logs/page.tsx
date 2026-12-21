'use client';

import { useEffect, useState } from 'react';
import { Activity } from 'lucide-react';
import { AdminShell } from '@/components/AdminShell';
import { apiFetch, formatDateTime } from '@/lib/api';

interface AuditRow {
  id: string;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, any> | null;
  createdAt: string;
  user?: { fullName: string; email: string } | null;
  branch?: { code: string; name: string } | null;
}

export default function AdminAuditLogsPage() {
  const [logs, setLogs] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<AuditRow[]>('/admin/audit-logs')
      .then(setLogs)
      .catch(() => setLogs([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <AdminShell
      title="Nhật ký hoạt động hệ thống"
      subtitle="Theo dõi lịch sử thao tác đơn hàng, phân quyền, hoàn tiền và điều phối giao hàng"
    >
      <div className="safco-card p-5 overflow-x-auto">
        {loading ? (
          <p className="text-sm text-slate-500 text-center py-6">Đang tải nhật ký...</p>
        ) : logs.length === 0 ? (
          <p className="text-sm text-slate-500 text-center py-6">Chưa có bản ghi nhật ký nào.</p>
        ) : (
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-2 pr-3">Thời gian</th>
                <th className="py-2 pr-3">Nhân viên</th>
                <th className="py-2 pr-3">Chi nhánh</th>
                <th className="py-2 pr-3">Hành động</th>
                <th className="py-2">Chi tiết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="py-2.5 pr-3 text-xs text-slate-500 whitespace-nowrap">
                    {formatDateTime(l.createdAt)}
                  </td>
                  <td className="py-2.5 pr-3">
                    <p className="font-semibold text-slate-800">{l.user?.fullName || 'Hệ thống'}</p>
                    <p className="text-[11px] text-slate-400">{l.user?.email}</p>
                  </td>
                  <td className="py-2.5 pr-3 text-xs text-slate-600">
                    {l.branch?.name || 'Toàn hệ thống'}
                  </td>
                  <td className="py-2.5 pr-3">
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E6F4EA] text-[#115D3F] text-xs font-bold">
                      <Activity className="w-3 h-3" /> {l.action}
                    </span>
                  </td>
                  <td className="py-2.5 text-xs text-slate-600 font-mono max-w-xs truncate">
                    {l.metadata ? JSON.stringify(l.metadata) : l.entityType}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </AdminShell>
  );
}
