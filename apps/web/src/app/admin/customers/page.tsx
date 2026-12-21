'use client';

import { useEffect, useState } from 'react';
import { Edit3, Trash2, X } from 'lucide-react';
import { AdminShell } from '@/components/AdminShell';
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal';
import { apiFetch, formatDateTime, formatVND } from '@/lib/api';

interface CustomerRow {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  companyBranch?: string | null;
  isActive: boolean;
  createdAt: string;
  orderCount: number;
  totalSpent: number;
}

export default function AdminCustomersPage() {
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<CustomerRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CustomerRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState('');

  const load = async () => {
    setLoading(true);
    try {
      const list = await apiFetch<CustomerRow[]>('/admin/customers');
      setCustomers(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const toggleActive = async (id: string) => {
    await apiFetch(`/admin/customers/${id}/toggle-active`, { method: 'PATCH' });
    load();
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    await apiFetch(`/admin/customers/${editing.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        fullName: editing.fullName,
        phone: editing.phone,
        companyBranch: editing.companyBranch || '',
      }),
    });
    setEditing(null);
    setNotice('Đã cập nhật thông tin khách hàng.');
    load();
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await apiFetch<{ deleted: boolean; message?: string }>(
        `/admin/customers/${deleteTarget.id}`,
        { method: 'DELETE' },
      );
      setNotice(res.message || `Đã xóa khách hàng "${deleteTarget.fullName}".`);
      setDeleteTarget(null);
      load();
    } catch (err: any) {
      alert(err.message || 'Không thể xóa khách hàng');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AdminShell
      title="Quản lý khách hàng"
      subtitle="Theo dõi số đơn, tổng chi tiêu, sửa thông tin hoặc khóa/xóa tài khoản"
    >
      {notice && (
        <div className="p-3.5 rounded-xl bg-[#E6F4EA] border border-[#B8DEC4] text-sm font-semibold text-[#115D3F] flex items-center justify-between">
          <span>{notice}</span>
          <button onClick={() => setNotice('')} className="text-xs underline">
            Đóng
          </button>
        </div>
      )}

      {editing && (
        <form onSubmit={handleSaveEdit} className="safco-card p-5 space-y-3 border-2 border-[#72AC48]">
          <div className="flex items-center justify-between">
            <h2 className="font-extrabold text-[#115D3F]">Sửa thông tin khách hàng: {editing.email}</h2>
            <button type="button" onClick={() => setEditing(null)} className="p-1 rounded-lg hover:bg-slate-100">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              required
              placeholder="Họ tên"
              value={editing.fullName}
              onChange={(e) => setEditing({ ...editing, fullName: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <input
              required
              placeholder="Số điện thoại"
              value={editing.phone}
              onChange={(e) => setEditing({ ...editing, phone: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <input
              placeholder="Đơn vị / Công ty"
              value={editing.companyBranch || ''}
              onChange={(e) => setEditing({ ...editing, companyBranch: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 text-sm">
              Hủy
            </button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-[#115D3F] text-white text-sm font-bold">
              Lưu thay đổi
            </button>
          </div>
        </form>
      )}

      <div className="safco-card p-5 overflow-x-auto">
        {loading ? (
          <p className="text-sm text-slate-500 py-6 text-center">Đang tải danh sách khách hàng...</p>
        ) : (
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-2 pr-3">Khách hàng</th>
                <th className="py-2 pr-3">SĐT / Đơn vị</th>
                <th className="py-2 pr-3">Số đơn</th>
                <th className="py-2 pr-3">Tổng chi tiêu</th>
                <th className="py-2 pr-3">Ngày tham gia</th>
                <th className="py-2 pr-3">Trạng thái</th>
                <th className="py-2 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {customers.map((c) => (
                <tr key={c.id}>
                  <td className="py-3 pr-3">
                    <p className="font-bold text-slate-900">{c.fullName}</p>
                    <p className="text-xs text-slate-500">{c.email}</p>
                  </td>
                  <td className="py-3 pr-3">
                    <p>{c.phone}</p>
                    <p className="text-xs text-slate-500">{c.companyBranch || 'Khách lẻ'}</p>
                  </td>
                  <td className="py-3 pr-3 font-bold text-[#115D3F]">{c.orderCount}</td>
                  <td className="py-3 pr-3 font-bold">{formatVND(c.totalSpent)}</td>
                  <td className="py-3 pr-3 text-xs text-slate-500">{formatDateTime(c.createdAt)}</td>
                  <td className="py-3 pr-3">
                    <button
                      onClick={() => toggleActive(c.id)}
                      className={`px-3 py-1 rounded-full text-xs font-bold ${
                        c.isActive
                          ? 'bg-[#E6F4EA] text-[#115D3F]'
                          : 'bg-red-100 text-red-700'
                      }`}
                    >
                      {c.isActive ? 'Hoạt động' : 'Đã khóa'}
                    </button>
                  </td>
                  <td className="py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        onClick={() => setEditing(c)}
                        className="px-2.5 py-1 rounded-lg border border-[#B8DEC4] bg-white text-[#115D3F] text-xs font-bold hover:bg-[#E6F4EA] inline-flex items-center gap-1"
                      >
                        <Edit3 className="w-3 h-3" /> Sửa
                      </button>
                      <button
                        onClick={() => setDeleteTarget(c)}
                        className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 border border-red-200 text-xs font-bold hover:bg-red-100 inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" /> Xóa
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <ConfirmDeleteModal
        isOpen={Boolean(deleteTarget)}
        title="Xác nhận xóa khách hàng"
        itemName={deleteTarget ? `${deleteTarget.fullName} (${deleteTarget.email})` : ''}
        warning="Nếu khách hàng đã từng đặt đơn, tài khoản sẽ chuyển sang Đã khóa thay vì xóa để bảo toàn lịch sử đơn hàng."
        submitting={deleting}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </AdminShell>
  );
}
