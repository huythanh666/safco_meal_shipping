'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { History, PackageCheck, Truck } from 'lucide-react';
import { Navbar } from './Navbar';
import { useAuth } from './Providers';

export function ShipperShell({
  title,
  subtitle,
  actions,
  children,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <div className="p-10 text-center text-slate-500">Đang kiểm tra tài khoản Shipper...</div>
      </div>
    );
  }

  if (!user || user.role !== 'SHIPPER') {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-1 flex items-center justify-center p-4">
          <div className="safco-card p-8 max-w-md text-center space-y-4">
            <Truck className="w-10 h-10 text-[#72AC48] mx-auto" />
            <h1 className="text-xl font-extrabold text-[#115D3F]">
              Khu vực nhân viên giao hàng (Shipper)
            </h1>
            <p className="text-sm text-slate-500">
              Vui lòng đăng nhập bằng tài khoản Shipper (`shipper1@safco.vn`) để nhận đơn giao hàng.
            </p>
            <Link
              href="/login"
              className="inline-block px-5 py-2.5 rounded-xl bg-[#115D3F] text-white font-bold text-sm"
            >
              Đăng nhập Shipper
            </Link>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F9F6]">
      <Navbar />
      <div className="max-w-5xl w-full mx-auto px-4 sm:px-6 py-6 flex-1 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#DCECE0] pb-4">
          <div>
            <h1 className="text-2xl font-extrabold text-[#115D3F]">{title}</h1>
            {subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/shipper"
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
                pathname === '/shipper'
                  ? 'bg-[#115D3F] text-white'
                  : 'bg-white border border-[#DCECE0] text-slate-700'
              }`}
            >
              <PackageCheck className="w-4 h-4" /> Đơn được giao
            </Link>
            <Link
              href="/shipper/history"
              className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 ${
                pathname === '/shipper/history'
                  ? 'bg-[#115D3F] text-white'
                  : 'bg-white border border-[#DCECE0] text-slate-700'
              }`}
            >
              <History className="w-4 h-4" /> Lịch sử giao
            </Link>
            {actions}
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}
