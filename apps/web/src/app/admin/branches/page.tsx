'use client';

import Link from 'next/link';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';
import { Building2, Check, Copy, Download, Edit3, ExternalLink, Plus, QrCode, Trash2, X } from 'lucide-react';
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
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [qrModal, setQrModal] = useState<{
    branch: Branch;
    url: string;
    dataUrl: string;
  } | null>(null);
  const [form, setForm] = useState({ code: '', name: '', address: '', phone: '' });

  const getBranchOrderUrl = (code: string) => {
    const origin =
      typeof window !== 'undefined' ? window.location.origin : '';
    return `${origin}/b/${encodeURIComponent(code)}`;
  };

  const handleCopyLink = async (code: string) => {
    const url = getBranchOrderUrl(code);
    await navigator.clipboard?.writeText(url).catch(() => undefined);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode((prev) => (prev === code ? null : prev)), 2000);
  };

  const handleOpenQr = async (branch: Branch) => {
    const url = getBranchOrderUrl(branch.code);
    const dataUrl = await QRCode.toDataURL(url, {
      width: 480,
      margin: 2,
      color: { dark: '#115D3F', light: '#FFFFFF' },
    });
    setQrModal({ branch, url, dataUrl });
  };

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
            <div className="rounded-xl bg-[#F5FBF6] border border-[#DCECE0] p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold text-[#115D3F] uppercase tracking-wide">
                  Link đặt món riêng (dán QR phòng bệnh)
                </span>
                <Link
                  href={`/b/${encodeURIComponent(b.code)}`}
                  target="_blank"
                  className="text-[11px] font-bold text-[#115D3F] hover:underline inline-flex items-center gap-1"
                >
                  Mở thử <ExternalLink className="w-3 h-3" />
                </Link>
              </div>
              <p className="text-xs font-mono text-slate-700 bg-white px-2.5 py-1.5 rounded-lg border border-slate-200 truncate">
                /b/{b.code}
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleCopyLink(b.code)}
                  className="px-3 py-1.5 rounded-lg bg-white border border-[#B8DEC4] text-[#115D3F] text-xs font-bold hover:bg-[#E6F4EA] inline-flex items-center gap-1"
                >
                  {copiedCode === b.code ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" /> Đã copy link
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" /> Copy link QR
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenQr(b)}
                  className="px-3 py-1.5 rounded-lg bg-[#115D3F] text-white text-xs font-bold hover:bg-[#0D4A32] inline-flex items-center gap-1"
                >
                  <QrCode className="w-3.5 h-3.5" /> Xem &amp; Tải mã QR
                </button>
              </div>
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

      {qrModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 space-y-4 shadow-2xl border border-[#DCECE0] text-center">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-[#115D3F] text-base">
                Mã QR — {qrModal.branch.code}
              </h3>
              <button
                type="button"
                onClick={() => setQrModal(null)}
                className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-sm font-bold text-slate-800">{qrModal.branch.name}</p>
            <div className="p-3 bg-[#F5FBF6] rounded-2xl border border-[#B8DEC4] inline-block">
              <img
                src={qrModal.dataUrl}
                alt={`QR ${qrModal.branch.code}`}
                className="w-56 h-56 mx-auto rounded-lg"
              />
            </div>
            <p className="text-[11px] font-mono text-slate-500 break-all bg-slate-50 p-2 rounded-lg">
              {qrModal.url}
            </p>
            <a
              href={qrModal.dataUrl}
              download={`QR-${qrModal.branch.code}.png`}
              className="w-full py-2.5 px-4 rounded-xl bg-[#115D3F] hover:bg-[#0D4A32] text-white text-sm font-bold inline-flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" /> Tải ảnh QR (.png) để in
            </a>
          </div>
        </div>
      )}
    </AdminShell>
  );
}
