'use client';

import { useEffect, useState } from 'react';
import { Edit3, Plus, ShieldCheck, Trash2, X } from 'lucide-react';
import { AdminShell } from '@/components/AdminShell';
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal';
import { useAuth } from '@/components/Providers';
import { apiFetch } from '@/lib/api';
import { Branch, UserRole } from '@/lib/types';

interface StaffRow {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  isActive: boolean;
  role: UserRole;
  roleName: string;
  branch?: { id: string; code: string; name: string } | null;
}

interface RolePermMatrix {
  roles: Array<{ id: string; code: UserRole; name: string; permissions: string[] }>;
  permissions: Array<{ id: string; code: string; name: string; module: string }>;
}

export default function AdminStaffPage() {
  const { user } = useAuth();
  const [staff, setStaff] = useState<StaffRow[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [matrix, setMatrix] = useState<RolePermMatrix | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [notice, setNotice] = useState('');

  const [editing, setEditing] = useState<{
    id: string;
    fullName: string;
    phone: string;
    roleCode: UserRole;
    branchId: string;
    newPassword: string;
  } | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<StaffRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: 'Safco@2026',
    roleCode: 'KITCHEN_STAFF' as UserRole,
    branchId: '',
  });

  const loadAll = async () => {
    const [staffList, branchList, permData] = await Promise.all([
      apiFetch<StaffRow[]>('/admin/staff'),
      apiFetch<Branch[]>('/branches'),
      user?.role === 'SUPER_ADMIN'
        ? apiFetch<RolePermMatrix>('/admin/roles-permissions')
        : Promise.resolve(null),
    ]);
    setStaff(staffList);
    setBranches(branchList);
    setMatrix(permData);
    if (branchList.length > 0 && !form.branchId) {
      setForm((p) => ({ ...p, branchId: user?.branchId || branchList[0].id }));
    }
  };

  useEffect(() => {
    loadAll().catch(() => undefined);
  }, [user?.role]);

  const handleCreateStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/admin/staff', {
      method: 'POST',
      body: JSON.stringify(form),
    });
    setShowAdd(false);
    setForm((p) => ({ ...p, fullName: '', email: '', phone: '' }));
    setNotice('Đã tạo tài khoản nhân viên mới.');
    loadAll();
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    await apiFetch(`/admin/staff/${editing.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        fullName: editing.fullName,
        phone: editing.phone,
        roleCode: editing.roleCode,
        branchId: editing.roleCode === 'SUPER_ADMIN' ? null : editing.branchId || null,
        ...(editing.newPassword.trim() ? { newPassword: editing.newPassword.trim() } : {}),
      }),
    });
    setEditing(null);
    setNotice('Đã cập nhật thông tin & phân quyền nhân viên.');
    loadAll();
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await apiFetch<{ deleted: boolean; disabled?: boolean; message?: string }>(
        `/admin/staff/${deleteTarget.id}`,
        { method: 'DELETE' },
      );
      setNotice(
        res.message || `Đã xóa nhân viên "${deleteTarget.fullName}".`,
      );
      setDeleteTarget(null);
      loadAll();
    } catch (err: any) {
      alert(err.message || 'Không thể xóa nhân viên này');
    } finally {
      setDeleting(false);
    }
  };

  const handleToggleActive = async (id: string) => {
    await apiFetch(`/admin/staff/${id}/toggle-active`, { method: 'PATCH' });
    loadAll();
  };

  const handleToggleRolePerm = async (
    roleCode: UserRole,
    permCode: string,
    currentPerms: string[],
  ) => {
    const next = currentPerms.includes(permCode)
      ? currentPerms.filter((p) => p !== permCode)
      : [...currentPerms, permCode];
    try {
      await apiFetch(`/admin/roles/${roleCode}/permissions`, {
        method: 'PATCH',
        body: JSON.stringify({ permissionCodes: next }),
      });
      loadAll();
    } catch (err: any) {
      alert(err.message || 'Không thể thay đổi quyền này');
    }
  };

  return (
    <AdminShell
      title="Nhân viên & Phân quyền (RBAC)"
      subtitle={
        user?.role === 'SUPER_ADMIN'
          ? 'Thêm, sửa, xóa nhân viên, gán chi nhánh và ma trận phân quyền chi tiết'
          : `Nhân viên thuộc ${user?.branchName || 'chi nhánh'}`
      }
      actions={
        <button
          onClick={() => {
            setEditing(null);
            setShowAdd(!showAdd);
          }}
          className="px-4 py-2 rounded-xl bg-[#115D3F] text-white text-sm font-bold flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Thêm nhân viên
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
        <form onSubmit={handleCreateStaff} className="safco-card p-5 space-y-3">
          <h2 className="font-extrabold text-[#115D3F]">Tạo tài khoản nhân viên mới</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              required
              placeholder="Họ tên nhân viên"
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <input
              required
              type="email"
              placeholder="Email @safco.vn"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <input
              required
              placeholder="Số điện thoại"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <select
              value={form.roleCode}
              onChange={(e) => setForm({ ...form, roleCode: e.target.value as UserRole })}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
            >
              {user?.role === 'SUPER_ADMIN' && (
                <option value="ADMIN">Quản lý chi nhánh (ADMIN)</option>
              )}
              {user?.role === 'SUPER_ADMIN' && (
                <option value="ACCOUNTANT">Kế toán (ACCOUNTANT)</option>
              )}
              <option value="KITCHEN_STAFF">Nhân viên bếp (KITCHEN_STAFF)</option>
              <option value="SHIPPER">Shipper giao hàng (SHIPPER)</option>
            </select>
            <select
              value={form.branchId}
              disabled={user?.role === 'ADMIN'}
              onChange={(e) => setForm({ ...form, branchId: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm disabled:bg-slate-100"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            <input
              type="password"
              required
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              placeholder="Mật khẩu"
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 text-sm">
              Hủy
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-[#115D3F] text-white text-sm font-bold"
            >
              Tạo tài khoản
            </button>
          </div>
        </form>
      )}

      {editing && (
        <form onSubmit={handleSaveEdit} className="safco-card p-5 space-y-3 border-2 border-[#72AC48]">
          <div className="flex items-center justify-between">
            <h2 className="font-extrabold text-[#115D3F]">Sửa thông tin nhân viên: {editing.fullName}</h2>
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
              type="password"
              placeholder="Đổi mật khẩu mới (để trống nếu giữ nguyên)"
              value={editing.newPassword}
              onChange={(e) => setEditing({ ...editing, newPassword: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <select
              value={editing.roleCode}
              disabled={user?.role !== 'SUPER_ADMIN' && (editing.roleCode === 'ADMIN' || editing.roleCode === 'SUPER_ADMIN')}
              onChange={(e) => setEditing({ ...editing, roleCode: e.target.value as UserRole })}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm disabled:bg-slate-100"
            >
              {user?.role === 'SUPER_ADMIN' && <option value="SUPER_ADMIN">Giám đốc (SUPER_ADMIN)</option>}
              {user?.role === 'SUPER_ADMIN' && <option value="ADMIN">Quản lý chi nhánh (ADMIN)</option>}
              {user?.role === 'SUPER_ADMIN' && <option value="ACCOUNTANT">Kế toán (ACCOUNTANT)</option>}
              <option value="KITCHEN_STAFF">Nhân viên bếp (KITCHEN_STAFF)</option>
              <option value="SHIPPER">Shipper giao hàng (SHIPPER)</option>
            </select>
            <select
              value={editing.branchId}
              disabled={user?.role === 'ADMIN' || editing.roleCode === 'SUPER_ADMIN'}
              onChange={(e) => setEditing({ ...editing, branchId: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm disabled:bg-slate-100 sm:col-span-2"
            >
              <option value="">Toàn hệ thống</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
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

      {/* Staff Table */}
      <div className="safco-card p-5 overflow-x-auto">
        <h2 className="font-extrabold text-[#115D3F] mb-3">Danh sách nhân sự nội bộ</h2>
        <table className="w-full text-sm text-left">
          <thead>
            <tr className="border-b border-slate-200 text-xs text-slate-500">
              <th className="py-2 pr-3">Nhân viên</th>
              <th className="py-2 pr-3">Vai trò</th>
              <th className="py-2 pr-3">Chi nhánh</th>
              <th className="py-2 pr-3">SĐT</th>
              <th className="py-2 pr-3">Trạng thái</th>
              <th className="py-2 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {staff.map((s) => (
              <tr key={s.id}>
                <td className="py-2.5 pr-3">
                  <p className="font-bold text-slate-900">{s.fullName}</p>
                  <p className="text-xs text-slate-500">{s.email}</p>
                </td>
                <td className="py-2.5 pr-3">
                  <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-[#E6F4EA] text-[#115D3F]">
                    {s.roleName || s.role}
                  </span>
                </td>
                <td className="py-2.5 pr-3 text-slate-600">{s.branch?.name || 'Toàn hệ thống'}</td>
                <td className="py-2.5 pr-3">{s.phone}</td>
                <td className="py-2.5 pr-3">
                  <button
                    onClick={() => handleToggleActive(s.id)}
                    className={`px-3 py-1 rounded-full text-xs font-bold ${
                      s.isActive ? 'bg-emerald-100 text-[#115D3F]' : 'bg-red-100 text-red-700'
                    }`}
                  >
                    {s.isActive ? 'Đang hoạt động' : 'Đã khóa'}
                  </button>
                </td>
                <td className="py-2.5 text-right whitespace-nowrap">
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      onClick={() => {
                        setShowAdd(false);
                        setEditing({
                          id: s.id,
                          fullName: s.fullName,
                          phone: s.phone,
                          roleCode: s.role,
                          branchId: s.branch?.id || '',
                          newPassword: '',
                        });
                      }}
                      className="px-2.5 py-1 rounded-lg border border-[#B8DEC4] bg-white text-[#115D3F] text-xs font-bold hover:bg-[#E6F4EA] inline-flex items-center gap-1"
                    >
                      <Edit3 className="w-3 h-3" /> Sửa
                    </button>
                    {s.id !== user?.id && (
                      <button
                        onClick={() => setDeleteTarget(s)}
                        className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 border border-red-200 text-xs font-bold hover:bg-red-100 inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" /> Xóa
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Super Admin Permission Matrix */}
      {user?.role === 'SUPER_ADMIN' && matrix && (
        <div className="safco-card p-5 space-y-3 overflow-x-auto">
          <div className="flex items-center justify-between">
            <h2 className="font-extrabold text-[#115D3F] flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-[#72AC48]" /> Ma trận Phân quyền chi tiết (Role Permissions)
            </h2>
            <p className="text-xs text-slate-500">
              Bật/tắt quyền xem doanh thu ngày cho Bếp hoặc xem lợi nhuận cho Admin chi nhánh
            </p>
          </div>
          <table className="w-full text-xs text-left">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2 pr-3">Quyền hạn</th>
                {matrix.roles
                  .filter((r) => r.code !== 'CUSTOMER')
                  .map((r) => (
                    <th key={r.code} className="py-2 px-2 text-center">
                      {r.code}
                    </th>
                  ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {matrix.permissions.map((perm) => (
                <tr key={perm.code}>
                  <td className="py-2 pr-3">
                    <p className="font-semibold text-slate-800">{perm.name}</p>
                    <p className="text-[10px] text-slate-400">{perm.code}</p>
                  </td>
                  {matrix.roles
                    .filter((r) => r.code !== 'CUSTOMER')
                    .map((r) => {
                      const checked = r.permissions.includes(perm.code);
                      const disabled =
                        r.code === 'SUPER_ADMIN' ||
                        (r.code === 'KITCHEN_STAFF' &&
                          (perm.code === 'profit.view' || perm.code === 'finance.reports'));
                      return (
                        <td key={r.code} className="py-2 px-2 text-center">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={disabled}
                            onChange={() => handleToggleRolePerm(r.code, perm.code, r.permissions)}
                            className="w-4 h-4 accent-[#115D3F] cursor-pointer disabled:opacity-40"
                          />
                        </td>
                      );
                    })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ConfirmDeleteModal
        isOpen={Boolean(deleteTarget)}
        title="Xác nhận xóa nhân viên"
        itemName={deleteTarget ? `${deleteTarget.fullName} (${deleteTarget.email})` : ''}
        warning="Nếu nhân viên đã phát sinh đơn giao hàng hoặc chứng từ chi phí, tài khoản sẽ chuyển sang trạng thái Đã khóa để giữ nguyên lịch sử đối soát."
        submitting={deleting}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </AdminShell>
  );
}
