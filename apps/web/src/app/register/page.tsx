'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Navbar } from '@/components/Navbar';
import { useAuth } from '@/components/Providers';
import { apiFetch } from '@/lib/api';
import { User } from '@/lib/types';

export default function RegisterPage() {
  const router = useRouter();
  const { loginWithToken } = useAuth();
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    phone: '',
    companyBranch: '',
    address: '',
    password: '',
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ user: User; accessToken: string }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      loginWithToken(res.accessToken, res.user);
      router.push('/');
    } catch (err: any) {
      setError(err.message || 'Đăng ký thất bại');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7FAF8]">
      <Navbar />
      <main className="flex-1 flex items-center justify-center p-4">
        <div className="max-w-lg w-full safco-card p-6 sm:p-8 space-y-5">
          <div className="text-center space-y-1">
            <h1 className="text-2xl font-extrabold text-[#115D3F]">Đăng ký tài khoản khách hàng</h1>
            <p className="text-sm text-slate-500">Đặt suất ăn trưa nhanh chóng từ Bếp SAFCO</p>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Họ và tên</label>
                <input
                  required
                  value={form.fullName}
                  onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                  placeholder="Nguyễn Văn A"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:border-[#115D3F]"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Số điện thoại</label>
                <input
                  required
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="0909123456"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:border-[#115D3F]"
                />
              </div>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="tenban@congty.vn"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:border-[#115D3F]"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">
                Đơn vị / Phòng ban (không bắt buộc)
              </label>
              <input
                value={form.companyBranch}
                onChange={(e) => setForm({ ...form, companyBranch: e.target.value })}
                placeholder="VD: Văn phòng SAFCO Q12"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:border-[#115D3F]"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Địa chỉ giao cơm mặc định</label>
              <input
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                placeholder="Số nhà, đường, quận/huyện..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:border-[#115D3F]"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Mật khẩu (≥ 6 ký tự)</label>
              <input
                type="password"
                required
                minLength={6}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:border-[#115D3F]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-[#115D3F] hover:bg-[#0D4A32] text-white font-bold transition-colors disabled:opacity-60"
            >
              {loading ? 'Đang tạo tài khoản...' : 'Tạo tài khoản'}
            </button>
          </form>

          <p className="text-center text-sm text-slate-600">
            Đã có tài khoản?{' '}
            <Link href="/login" className="font-bold text-[#115D3F] hover:underline">
              Đăng nhập
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
