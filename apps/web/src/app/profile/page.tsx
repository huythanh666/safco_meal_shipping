'use client';

import { useEffect, useState } from 'react';
import { Bike, CheckCircle2, KeyRound, User as UserIcon } from 'lucide-react';
import Link from 'next/link';
import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';
import { useAuth } from '@/components/Providers';
import { apiFetch } from '@/lib/api';
import { User } from '@/lib/types';

export default function ProfilePage() {
  const { user, loading, refreshUser } = useAuth();
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [companyBranch, setCompanyBranch] = useState('');
  const [address, setAddress] = useState('');
  const [vehicleBrand, setVehicleBrand] = useState('');
  const [vehicleColor, setVehicleColor] = useState('');
  const [vehiclePlate, setVehiclePlate] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwMsg, setPwMsg] = useState('');

  useEffect(() => {
    if (user) {
      setFullName(user.fullName);
      setPhone(user.phone);
      setCompanyBranch(user.companyBranch || '');
      setAddress(user.address || '');
      setVehicleBrand(user.vehicleBrand || '');
      setVehicleColor(user.vehicleColor || '');
      setVehiclePlate(user.vehiclePlate || '');
    }
  }, [user]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setMsg('');
    setErr('');
    try {
      await apiFetch<User>('/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          fullName,
          phone,
          companyBranch,
          address,
          ...(user?.role === 'SHIPPER' ? { vehicleBrand, vehicleColor, vehiclePlate } : {}),
        }),
      });
      await refreshUser();
      setMsg('Đã cập nhật thông tin cá nhân thành công.');
    } catch (error: any) {
      setErr(error.message || 'Lỗi cập nhật');
    }
  };

  const handleChangePw = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwMsg('');
    try {
      await apiFetch('/auth/password', {
        method: 'PATCH',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setPwMsg('Đã đổi mật khẩu thành công.');
    } catch (error: any) {
      setPwMsg(error.message || 'Không đổi được mật khẩu');
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#115D3F]">Tài khoản cá nhân</h1>

        {!user && !loading ? (
          <div className="safco-card p-8 text-center space-y-3">
            <p>Vui lòng đăng nhập để xem hồ sơ cá nhân.</p>
            <Link href="/login" className="inline-block px-5 py-2.5 rounded-xl bg-[#115D3F] text-white font-bold text-sm">
              Đăng nhập
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <form onSubmit={handleSaveProfile} className="safco-card p-6 space-y-4">
              <h2 className="font-extrabold text-lg text-[#115D3F] flex items-center gap-2">
                <UserIcon className="w-5 h-5" /> Thông tin tài khoản ({user?.role})
              </h2>

              {msg && (
                <p className="p-3 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4" /> {msg}
                </p>
              )}
              {err && <p className="p-3 rounded-xl bg-red-50 text-red-700 text-xs">{err}</p>}

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Email</label>
                <input
                  disabled
                  value={user?.email || ''}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-500 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Họ và tên</label>
                <input
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#115D3F]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">Số điện thoại</label>
                <input
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#115D3F]"
                />
              </div>

              {user?.role === 'SHIPPER' ? (
                <div className="p-3.5 rounded-xl bg-[#F5FBF6] border border-[#D5E8DA] space-y-2.5">
                  <p className="text-xs font-bold text-[#115D3F] flex items-center gap-1.5">
                    <Bike className="w-4 h-4" /> Thông tin phương tiện giao hàng
                  </p>
                  <input
                    value={vehicleBrand}
                    onChange={(e) => setVehicleBrand(e.target.value)}
                    placeholder="Hiệu xe (VD: Honda Wave Alpha 110cc)"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      value={vehicleColor}
                      onChange={(e) => setVehicleColor(e.target.value)}
                      placeholder="Màu xe"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                    />
                    <input
                      value={vehiclePlate}
                      onChange={(e) => setVehiclePlate(e.target.value)}
                      placeholder="Biển số xe"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm uppercase"
                    />
                  </div>
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Đơn vị / Phòng ban
                    </label>
                    <input
                      value={companyBranch}
                      onChange={(e) => setCompanyBranch(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#115D3F]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      Địa chỉ mặc định
                    </label>
                    <textarea
                      rows={2}
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#115D3F]"
                    />
                  </div>
                </>
              )}

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#115D3F] hover:bg-[#0D4A32] text-white font-bold text-sm"
              >
                Lưu thay đổi
              </button>
            </form>

            <form onSubmit={handleChangePw} className="safco-card p-6 space-y-4 self-start">
              <h2 className="font-extrabold text-lg text-[#115D3F] flex items-center gap-2">
                <KeyRound className="w-5 h-5" /> Đổi mật khẩu
              </h2>
              {pwMsg && (
                <p className="p-3 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-semibold">
                  {pwMsg}
                </p>
              )}
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Mật khẩu hiện tại
                </label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#115D3F]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Mật khẩu mới (≥ 6 ký tự)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#115D3F]"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#72AC48] hover:bg-[#5C9334] text-white font-bold text-sm"
              >
                Cập nhật mật khẩu
              </button>
            </form>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
