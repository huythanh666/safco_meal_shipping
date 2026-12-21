'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  ChefHat,
  Receipt,
  ShieldCheck,
  Truck,
  User as UserIcon,
} from 'lucide-react';
import { Navbar } from '@/components/Navbar';
import { useAuth } from '@/components/Providers';
import { apiFetch } from '@/lib/api';
import { User } from '@/lib/types';

export default function LoginPage() {
  const router = useRouter();
  const { loginWithToken } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const performLogin = async (loginEmail: string, loginPass: string) => {
    setError('');
    setLoading(true);
    try {
      const res = await apiFetch<{ user: User; accessToken: string }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: loginEmail, password: loginPass }),
      });
      loginWithToken(res.accessToken, res.user);
      if (res.user.role === 'SUPER_ADMIN') router.push('/admin/executive');
      else if (res.user.role === 'ADMIN') router.push('/admin');
      else if (res.user.role === 'ACCOUNTANT') router.push('/accountant');
      else if (res.user.role === 'KITCHEN_STAFF') router.push('/kitchen');
      else if (res.user.role === 'SHIPPER') router.push('/shipper');
      else router.push('/');
    } catch (err: any) {
      setError(err.message || 'Đăng nhập thất bại');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    performLogin(email, password);
  };

  const demoAccounts = [
    {
      label: 'Giám Đốc (Super Admin)',
      email: 'giamdoc@safco.vn',
      desc: 'Toàn hệ thống · P&L · Phân quyền',
      icon: BarChart3,
    },
    {
      label: 'Quản lý Chi Nhánh Q12 (Admin)',
      email: 'admin@safco.vn',
      desc: 'Dữ liệu riêng chi nhánh Q12',
      icon: ShieldCheck,
    },
    {
      label: 'Kế Toán (Accountant)',
      email: 'ketoan@safco.vn',
      desc: 'Giá vốn · Công nợ · Hoàn tiền · CSV',
      icon: Receipt,
    },
    {
      label: 'Nhân Viên Bếp Q12 (Kitchen)',
      email: 'bep@safco.vn',
      desc: 'Món cần làm · BOM (ẩn giá vốn/LN)',
      icon: ChefHat,
    },
    {
      label: 'Shipper (Lê Hoàng Nam)',
      email: 'shipper1@safco.vn',
      desc: 'Wave Alpha · 59C1-889.21',
      icon: Truck,
    },
    {
      label: 'Khách hàng (Nguyễn Minh Tuấn)',
      email: 'khachhang@safco.vn',
      desc: 'Đặt cơm & theo dõi giao nhận',
      icon: UserIcon,
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F7FAF8]">
      <Navbar />
      <main className="flex-1 flex items-center justify-center p-4 py-8">
        <div className="max-w-lg w-full safco-card p-6 sm:p-8 space-y-6">
          <div className="text-center space-y-2">
            <img src="/images/logo_safco.png" alt="SAFCO" className="h-12 mx-auto object-contain" />
            <h1 className="text-2xl font-extrabold text-[#115D3F]">Đăng nhập hệ thống</h1>
            <p className="text-sm text-slate-500">
              Hệ thống phân quyền đa chi nhánh SAFCO Fine Foods
            </p>
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="email@safco.vn"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:border-[#115D3F]"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Mật khẩu</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:outline-none focus:border-[#115D3F]"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="w-full py-2.5 rounded-xl bg-[#115D3F] hover:bg-[#0D4A32] text-white font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              {loading ? 'Đang xử lý...' : 'Đăng nhập'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="border-t border-slate-200 pt-5 space-y-2.5">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 text-center">
              Đăng nhập nhanh 6 vai trò Demo (Mật khẩu: Safco@2026)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {demoAccounts.map((acc) => {
                const Icon = acc.icon;
                return (
                  <button
                    key={acc.email}
                    type="button"
                    disabled={loading}
                    onClick={() => performLogin(acc.email, 'Safco@2026')}
                    className="p-3 rounded-xl border border-[#D5E8DA] bg-[#F5FBF6] hover:bg-[#E6F4EA] text-left transition-colors space-y-0.5"
                  >
                    <p className="flex items-center gap-1.5 text-xs font-bold text-[#115D3F]">
                      <Icon className="w-3.5 h-3.5 shrink-0" />
                      <span className="truncate">{acc.label}</span>
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">{acc.desc}</p>
                    <p className="text-[10px] font-medium text-[#5C9334]">{acc.email}</p>
                  </button>
                );
              })}
            </div>
          </div>

          <p className="text-center text-sm text-slate-600">
            Chưa có tài khoản?{' '}
            <Link href="/register" className="font-bold text-[#115D3F] hover:underline">
              Đăng ký ngay
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
