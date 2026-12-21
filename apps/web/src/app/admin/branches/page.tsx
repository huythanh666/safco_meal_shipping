'use client';

import { useEffect, useState } from 'react';
import { Building2, Edit3, Plus, Trash2, X } from 'lucide-react';
import { AdminShell } from '@/components/AdminShell';
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal';
import { apiFetch } from '@/lib/api';
import { Branch } from '@/lib/types';

export default function AdminBranchesPage() {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<Branch | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Branch | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState('');
  const [form, setForm] = useState({ code: '', name: '', address: '', phone: '' });

  const load = () => {
    apiFetch<Branch[]>('/admin/branches').then(setBranches).catch(() => undefined);
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/admin/branches', {
      method: 'POST',
      body: JSON.stringify(form),
    });
    setShowAdd(false);
    setForm({ code: '', name: '', address: '', phone: '' });
    setNotice('Đã tạo chi nhánh mới.');
    load();
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    await apiFetch(`/admin/branches/${editing.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        code: editing.code,
        name: editing.name,
        address: editing.address,
        phone: editing.phone,
      }),
    });
    setEditing(null);
    setNotice('Đã cập nhật thông tin chi nhánh.');
    load();
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await apiFetch<{ deleted: boolean; message?: string }>(
        `/admin/branches/${deleteTarget.id}`,
        { method: 'DELETE' },
      );
      setNotice(res.message || `Đã xóa chi nhánh "${deleteTarget.name}".`);
      setDeleteTarget(null);
      load();
    } catch (err: any) {
      alert(err.message || 'Không thể xóa chi nhánh');
    } finally {
      setDeleting(false);
    }
  };

  const handleToggle = async (id: string) => {
    await apiFetch(`/admin/branches/${id}/toggle`, { method: 'PATCH' });
    load();
  };

  return (
    <AdminShell
      title="Quản lý chi nhánh SAFCO"
      subtitle="Thêm, sửa, xóa các bếp trung tâm, bếp vệ tinh và chi nhánh xử lý đơn hàng"
      actions={
        <button
          onClick={() => {
            setEditing(null);
            setShowAdd(!showAdd);
          }}
          className="px-4 py-2 rounded-xl bg-[#115D3F] text-white text-sm font-bold flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Thêm chi nhánh
        </button>
      }
    >
      {notice && (
        <div className="p-3.5 rounded-xl bg-[#E6F4EA] border border-[#B8DEC4] text-sm font-semibold text-[#115D3F] flex items-center justify-between">
          <span>{notice}</span>
          <button onClick={() => setNotice('')} className="text-xs underline">
            Đóng
          </button>
        </div>
      )}

      {showAdd && (
        <form onSubmit={handleCreate} className="safco-card p-5 space-y-3">
          <h2 className="font-extrabold text-[#115D3F]">Tạo chi nhánh mới</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              required
              placeholder="Mã chi nhánh (VD: SAFCO-TD)"
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm uppercase"
            />
            <input
              required
              placeholder="Tên chi nhánh"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <input
              required
              placeholder="Số điện thoại"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <input
              required
              placeholder="Địa chỉ chi nhánh"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 text-sm">
              Hủy
            </button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-[#115D3F] text-white text-sm font-bold">
              Lưu chi nhánh
            </button>
          </div>
        </form>
      )}

      {editing && (
        <form onSubmit={handleSaveEdit} className="safco-card p-5 space-y-3 border-2 border-[#72AC48]">
          <div className="flex items-center justify-between">
            <h2 className="font-extrabold text-[#115D3F]">Sửa thông tin chi nhánh: {editing.code}</h2>
            <button type="button" onClick={() => setEditing(null)} className="p-1 rounded-lg hover:bg-slate-100">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              required
              placeholder="Mã chi nhánh"
              value={editing.code}
              onChange={(e) => setEditing({ ...editing, code: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm uppercase"
            />
            <input
              required
              placeholder="Tên chi nhánh"
              value={editing.name}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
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
              required
              placeholder="Địa chỉ chi nhánh"
              value={editing.address}
              onChange={(e) => setEditing({ ...editing, address: e.target.value })}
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

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {branches.map((b) => (
          <div key={b.id} className="safco-card p-5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-extrabold text-[#5C9334] flex items-center gap-1">
                  <Building2 className="w-3.5 h-3.5" /> {b.code}
                </p>
                <h3 className="font-extrabold text-lg text-[#115D3F]">{b.name}</h3>
                <p className="text-xs text-slate-600 mt-1">{b.address}</p>
                <p className="text-xs text-slate-500 mt-0.5">Hotline: {b.phone}</p>
              </div>
              <button
                onClick={() => handleToggle(b.id)}
                className={`px-3 py-1 rounded-full text-xs font-bold shrink-0 ${
                  b.isActive ? 'bg-[#E6F4EA] text-[#115D3F]' : 'bg-red-100 text-red-700'
                }`}
              >
                {b.isActive ? 'Hoạt động' : 'Tạm ngưng'}
              </button>
            </div>
            <div className="pt-2 border-t border-slate-100 text-xs text-slate-500 flex items-center justify-between gap-3">
              <div className="flex gap-4">
                <span>
                  Đơn hàng: <strong>{b._count?.orders ?? 0}</strong>
                </span>
                <span>
                  Nhân sự: <strong>{b._count?.userRoles ?? 0}</strong>
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => {
                    setShowAdd(false);
                    setEditing(b);
                  }}
                  className="px-2.5 py-1 rounded-lg border border-[#B8DEC4] bg-white text-[#115D3F] font-bold hover:bg-[#E6F4EA] inline-flex items-center gap-1"
                >
                  <Edit3 className="w-3 h-3" /> Sửa
                </button>
                <button
                  onClick={() => setDeleteTarget(b)}
                  className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 border border-red-200 font-bold hover:bg-red-100 inline-flex items-center gap-1"
                >
                  <Trash2 className="w-3 h-3" /> Xóa
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      <ConfirmDeleteModal
        isOpen={Boolean(deleteTarget)}
        title="Xác nhận xóa chi nhánh"
        itemName={deleteTarget ? `${deleteTarget.name} (${deleteTarget.code})` : ''}
        warning="Nếu chi nhánh đã phát sinh đơn hàng hoặc chứng từ kế toán, chi nhánh sẽ chuyển sang Tạm ngưng để bảo toàn báo cáo tài chính."
        submitting={deleting}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </AdminShell>
  );
}
