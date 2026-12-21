'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Activity,
  ArrowLeft,
  BarChart3,
  Building2,
  ChefHat,
  ClipboardList,
  LayoutDashboard,
  Receipt,
  ShieldCheck,
  Truck,
  Users,
  UtensilsCrossed,
} from 'lucide-react';
import { Navbar } from './Navbar';
import { useAuth } from './Providers';

export function AdminShell({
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
        <div className="p-10 text-center text-slate-500">Đang kiểm tra quyền quản trị...</div>
      </div>
    );
  }

  const isAllowed = user && (user.role === 'SUPER_ADMIN' || user.role === 'ADMIN');

  if (!isAllowed) {
    return (
      <div className="min-h-screen flex flex-col">
        <Navbar />
        <main className="flex-1 flex items-center justify-center p-4">
          <div className="safco-card p-8 max-w-md text-center space-y-4">
            <h1 className="text-xl font-extrabold text-[#115D3F]">
              Khu vực dành riêng cho Giám đốc & Quản lý chi nhánh
            </h1>
            <p className="text-sm text-slate-500">
              Vui lòng đăng nhập bằng tài khoản Giám đốc (`giamdoc@safco.vn`) hoặc Quản lý chi nhánh (`admin@safco.vn`).
            </p>
            <Link
              href="/login"
              className="inline-block px-5 py-2.5 rounded-xl bg-[#115D3F] text-white font-bold text-sm"
            >
              Đăng nhập ngay
            </Link>
          </div>
        </main>
      </div>
    );
  }

  const isSuperAdmin = user.role === 'SUPER_ADMIN';
  const canProfit = isSuperAdmin || user.permissions.includes('profit.view');

  const navItems = [
    ...(canProfit
      ? [{ href: '/admin/executive', label: isSuperAdmin ? 'Báo cáo Giám đốc' : 'Báo cáo Chi nhánh', icon: BarChart3 }]
      : []),
    { href: '/admin', label: 'Dashboard vận hành', icon: LayoutDashboard },
    { href: '/admin/orders', label: 'Quản lý đơn hàng', icon: ClipboardList },
    { href: '/admin/foods', label: 'Món ăn & Khuyến mãi', icon: UtensilsCrossed },
    { href: '/admin/customers', label: 'Khách hàng', icon: Users },
    { href: '/admin/shippers', label: 'Shipper & Phương tiện', icon: Truck },
    { href: '/admin/staff', label: 'Nhân viên & Phân quyền', icon: ShieldCheck },
    ...(isSuperAdmin ? [{ href: '/admin/branches', label: 'Quản lý chi nhánh', icon: Building2 }] : []),
    { href: '/admin/audit-logs', label: 'Nhật ký hoạt động', icon: Activity },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F5F9F6]">
      <Navbar />
      <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6">
        <aside className="lg:col-span-3 space-y-2">
          <div className="safco-card p-4 space-y-1">
            <div className="px-3 py-2 mb-1 rounded-xl bg-[#F5FBF6] border border-[#DCECE0]">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#5C9334]">
                {isSuperAdmin ? 'Giám Đốc · Toàn hệ thống' : `Quản lý · ${user.branchName || 'Chi nhánh'}`}
              </p>
              <p className="text-xs font-bold text-[#115D3F] truncate">{user.fullName}</p>
            </div>

            {navItems.map((item) => {
              const active = pathname === item.href;
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                    active
                      ? 'bg-[#115D3F] text-white'
                      : 'text-slate-700 hover:bg-[#E6F4EA] hover:text-[#115D3F]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {item.label}
                </Link>
              );
            })}

            <div className="pt-2 border-t border-slate-100 mt-2 space-y-1">
              <Link
                href="/kitchen"
                className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-[#F2F9F4] hover:text-[#115D3F]"
              >
                <ChefHat className="w-3.5 h-3.5" /> Xem màn hình Bếp
              </Link>
              {isSuperAdmin && (
                <Link
                  href="/accountant"
                  className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-[#F2F9F4] hover:text-[#115D3F]"
                >
                  <Receipt className="w-3.5 h-3.5" /> Xem cổng Kế toán
                </Link>
              )}
              <Link
                href="/"
                className="flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-slate-500 hover:text-[#115D3F]"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Về trang đặt cơm
              </Link>
            </div>
          </div>
        </aside>

        <section className="lg:col-span-9 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-extrabold text-[#115D3F]">{title}</h1>
              {subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}
            </div>
            {actions}
          </div>
          {children}
        </section>
      </div>
    </div>
  );
}
