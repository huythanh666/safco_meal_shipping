'use client';

import { useEffect, useState } from 'react';
import { Bike, Edit3, Plus, Trash2, X } from 'lucide-react';
import { AdminShell } from '@/components/AdminShell';
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal';
import { SHIPPER_STATUS_META } from '@/components/StatusBadge';
import { apiFetch } from '@/lib/api';
import { ShipperStatus } from '@/lib/types';

interface ShipperRow {
  id: string;
  email: string;
  fullName: string;
  phone: string;
  vehiclePlate?: string | null;
  vehicleBrand?: string | null;
  vehicleColor?: string | null;
  branch?: { id: string; code: string; name: string } | null;
  shipperStatus: ShipperStatus;
  activeOrders: number;
  completedOrders: number;
}

export default function AdminShippersPage() {
  const [shippers, setShippers] = useState<ShipperRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAdd, setShowAdd] = useState(false);
  const [editing, setEditing] = useState<ShipperRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ShipperRow | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [notice, setNotice] = useState('');

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    vehiclePlate: '',
    vehicleBrand: '',
    vehicleColor: '',
    password: 'Safco@2026',
  });

  const load = async () => {
    setLoading(true);
    try {
      const list = await apiFetch<ShipperRow[]>('/admin/shippers');
      setShippers(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/admin/shippers', {
      method: 'POST',
      body: JSON.stringify(form),
    });
    setShowAdd(false);
    setForm({
      fullName: '',
      email: '',
      phone: '',
      vehiclePlate: '',
      vehicleBrand: '',
      vehicleColor: '',
      password: 'Safco@2026',
    });
    setNotice('Đã thêm nhân viên giao hàng mới.');
    load();
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    await apiFetch(`/admin/shippers/${editing.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        fullName: editing.fullName,
        phone: editing.phone,
        vehiclePlate: editing.vehiclePlate || '',
        vehicleBrand: editing.vehicleBrand || '',
        vehicleColor: editing.vehicleColor || '',
      }),
    });
    setEditing(null);
    setNotice('Đã cập nhật thông tin Shipper & phương tiện.');
    load();
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await apiFetch<{ deleted: boolean; message?: string }>(
        `/admin/shippers/${deleteTarget.id}`,
        { method: 'DELETE' },
      );
      setNotice(res.message || `Đã xóa Shipper "${deleteTarget.fullName}".`);
      setDeleteTarget(null);
      load();
    } catch (err: any) {
      alert(err.message || 'Không thể xóa Shipper');
    } finally {
      setDeleting(false);
    }
  };

  const changeStatus = async (id: string, shipperStatus: ShipperStatus) => {
    await apiFetch(`/admin/shippers/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ shipperStatus }),
    });
    load();
  };

  return (
    <AdminShell
      title="Quản lý nhân viên giao hàng"
      subtitle="Thêm, sửa, xóa Shipper, cập nhật biển số xe & hiệu xe để khách dễ nhận dạng"
      actions={
        <button
          onClick={() => {
            setEditing(null);
            setShowAdd(!showAdd);
          }}
          className="px-4 py-2 rounded-xl bg-[#115D3F] text-white text-sm font-bold flex items-center gap-1.5"
        >
          <Plus className="w-4 h-4" /> Thêm Shipper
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
          <h2 className="font-extrabold text-[#115D3F]">Thêm nhân viên giao hàng mới</h2>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              required
              placeholder="Họ và tên"
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <input
              required
              type="email"
              placeholder="Email đăng nhập"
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
            <input
              required
              placeholder="Hiệu xe (VD: Honda Wave Alpha)"
              value={form.vehicleBrand}
              onChange={(e) => setForm({ ...form, vehicleBrand: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <input
              placeholder="Màu xe (VD: Xanh Đen)"
              value={form.vehicleColor}
              onChange={(e) => setForm({ ...form, vehicleColor: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <input
              required
              placeholder="Biển số xe (VD: 59C1-123.45)"
              value={form.vehiclePlate}
              onChange={(e) => setForm({ ...form, vehiclePlate: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm uppercase"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowAdd(false)} className="px-4 py-2 text-sm">
              Hủy
            </button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-[#115D3F] text-white text-sm font-bold">
              Tạo Shipper
            </button>
          </div>
        </form>
      )}

      {editing && (
        <form onSubmit={handleSaveEdit} className="safco-card p-5 space-y-3 border-2 border-[#72AC48]">
          <div className="flex items-center justify-between">
            <h2 className="font-extrabold text-[#115D3F]">
              Sửa thông tin Shipper & Xe — {editing.fullName}
            </h2>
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
              required
              placeholder="Hiệu xe (VD: Honda Wave Alpha)"
              value={editing.vehicleBrand || ''}
              onChange={(e) => setEditing({ ...editing, vehicleBrand: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <input
              placeholder="Màu xe"
              value={editing.vehicleColor || ''}
              onChange={(e) => setEditing({ ...editing, vehicleColor: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <input
              required
              placeholder="Biển số xe"
              value={editing.vehiclePlate || ''}
              onChange={(e) => setEditing({ ...editing, vehiclePlate: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm uppercase sm:col-span-2"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 text-sm">
              Đóng
            </button>
            <button type="submit" className="px-5 py-2 rounded-xl bg-[#115D3F] text-white text-sm font-bold">
              Lưu thông tin
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {loading ? (
          <div className="safco-card p-6 text-slate-500">Đang tải danh sách Shipper...</div>
        ) : (
          shippers.map((s) => (
            <div key={s.id} className="safco-card p-5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-extrabold text-slate-900">{s.fullName}</h3>
                    {s.branch && (
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 text-[11px] font-semibold text-slate-600">
                        {s.branch.code}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500">
                    {s.phone} · {s.email}
                  </p>
                </div>
                <span
                  className={`px-2.5 py-1 rounded-full text-xs font-bold border ${
                    SHIPPER_STATUS_META[s.shipperStatus].cls
                  }`}
                >
                  {SHIPPER_STATUS_META[s.shipperStatus].label}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-[#F5FBF6] border border-[#DCECE0] flex items-center justify-between gap-2">
                <div className="space-y-0.5">
                  <p className="text-xs font-bold text-[#115D3F] flex items-center gap-1.5">
                    <Bike className="w-3.5 h-3.5 text-[#72AC48]" />
                    {[s.vehicleBrand, s.vehicleColor].filter(Boolean).join(' · ') || 'Chưa cập nhật hiệu xe'}
                  </p>
                  <p className="text-xs font-extrabold text-slate-800">
                    Biển số: {s.vehiclePlate || 'Chưa có'}
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setShowAdd(false);
                      setEditing(s);
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-[#B8DEC4] bg-white text-xs font-semibold text-[#115D3F] hover:bg-[#E6F4EA] flex items-center gap-1"
                  >
                    <Edit3 className="w-3 h-3" /> Sửa
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(s)}
                    className="px-2.5 py-1.5 rounded-lg bg-red-50 text-red-700 border border-red-200 text-xs font-semibold hover:bg-red-100 flex items-center gap-1"
                  >
                    <Trash2 className="w-3 h-3" /> Xóa
                  </button>
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                <span>
                  Đang giao: <strong>{s.activeOrders}</strong> · Hoàn tất:{' '}
                  <strong>{s.completedOrders}</strong>
                </span>
                <select
                  value={s.shipperStatus}
                  onChange={(e) => changeStatus(s.id, e.target.value as ShipperStatus)}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white font-semibold"
                >
                  <option value="AVAILABLE">Sẵn sàng</option>
                  <option value="BUSY">Đang bận</option>
                  <option value="OFFLINE">Tạm nghỉ</option>
                </select>
              </div>
            </div>
          ))
        )}
      </div>

      <ConfirmDeleteModal
        isOpen={Boolean(deleteTarget)}
        title="Xác nhận xóa Shipper"
        itemName={deleteTarget ? `${deleteTarget.fullName} (${deleteTarget.vehiclePlate || deleteTarget.email})` : ''}
        warning="Nếu Shipper đã từng giao đơn hàng, hệ thống sẽ khóa tài khoản thay vì xóa để giữ lịch sử giao nhận."
        submitting={deleting}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </AdminShell>
  );
}
