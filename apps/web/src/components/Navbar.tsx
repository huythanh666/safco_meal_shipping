'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BarChart3,
  ChefHat,
  ClipboardList,
  LayoutDashboard,
  LogOut,
  Menu as MenuIcon,
  Receipt,
  ShoppingBag,
  Truck,
  User as UserIcon,
  UtensilsCrossed,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { readLockedBranch } from '@/lib/branchContext';
import { useAuth, useCart } from './Providers';

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const { totalCount } = useCart();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [homeHref, setHomeHref] = useState('/');

  useEffect(() => {
    const locked = readLockedBranch();
    setHomeHref(locked ? `/b/${encodeURIComponent(locked.code)}` : '/');
  }, [pathname]);

  const handleLogout = () => {
    logout();
    router.push('/');
  };

  const navLinkCls = (href: string) =>
    `px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
      pathname === href ||
      (href === homeHref && pathname.startsWith('/b/')) ||
      (href !== '/' && !href.startsWith('/b/') && pathname.startsWith(href))
        ? 'bg-[#E6F4EA] text-[#115D3F] font-semibold'
        : 'text-slate-700 hover:bg-[#F2F9F4] hover:text-[#115D3F]'
    }`;

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-[#DCECE0] shadow-[0_2px_12px_rgba(17,93,63,0.06)]">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-4">
        <Link href={homeHref} className="flex items-center gap-2.5 shrink-0">
          <img
            src="/images/logo_safco.png"
            alt="SAFCO Fine Foods"
            className="h-8 sm:h-10 w-auto object-contain"
          />
          <div className="hidden sm:block border-l border-[#DCECE0] pl-3">
            <p className="text-xs font-bold tracking-wider uppercase text-[#115D3F]">
              SAFCO Meal Delivery
            </p>
            <p className="text-[11px] text-[#5C9334]">
              {user?.branchName ? user.branchName : 'Suất ăn chuẩn sạch mỗi ngày'}
            </p>
          </div>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden md:flex items-center gap-1">
          <Link href={homeHref} className={navLinkCls(homeHref)}>
            Đặt cơm nhanh
          </Link>
          <Link href="/menu" className={navLinkCls('/menu')}>
            Thực đơn
          </Link>
          <Link href="/orders" className={navLinkCls('/orders')}>
            {user ? 'Đơn của tôi' : 'Tra cứu đơn'}
          </Link>
          {user?.role === 'SUPER_ADMIN' && (
            <Link
              href="/admin/executive"
              className="px-3 py-2 rounded-lg text-sm font-semibold bg-[#115D3F] text-white hover:bg-[#0D4A32] flex items-center gap-1.5"
            >
              <BarChart3 className="w-4 h-4" />
              Giám Đốc
            </Link>
          )}
          {user?.role === 'ADMIN' && (
            <Link
              href="/admin"
              className="px-3 py-2 rounded-lg text-sm font-semibold bg-[#115D3F] text-white hover:bg-[#0D4A32] flex items-center gap-1.5"
            >
              <LayoutDashboard className="w-4 h-4" />
              Quản lý CN
            </Link>
          )}
          {user?.role === 'ACCOUNTANT' && (
            <Link
              href="/accountant"
              className="px-3 py-2 rounded-lg text-sm font-semibold bg-[#115D3F] text-white hover:bg-[#0D4A32] flex items-center gap-1.5"
            >
              <Receipt className="w-4 h-4" />
              Kế Toán
            </Link>
          )}
          {user?.role === 'KITCHEN_STAFF' && (
            <Link
              href="/kitchen"
              className="px-3 py-2 rounded-lg text-sm font-semibold bg-[#72AC48] text-white hover:bg-[#5C9334] flex items-center gap-1.5"
            >
              <ChefHat className="w-4 h-4" />
              Màn hình Bếp
            </Link>
          )}
          {user?.role === 'SHIPPER' && (
            <Link
              href="/shipper"
              className="px-3 py-2 rounded-lg text-sm font-semibold bg-[#72AC48] text-white hover:bg-[#5C9334] flex items-center gap-1.5"
            >
              <Truck className="w-4 h-4" />
              Cổng Shipper
            </Link>
          )}
        </nav>

        {/* Right Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2.5">
          {/* Quick Lookup Button directly visible on Mobile */}
          <Link
            href="/orders"
            className="md:hidden inline-flex items-center gap-1 px-2.5 py-2 rounded-xl border border-[#DCECE0] bg-white text-[#115D3F] text-xs font-bold min-h-[40px]"
          >
            <ClipboardList className="w-4 h-4" />
            <span>Tra cứu</span>
          </Link>

          <Link
            href="/cart"
            className="relative flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl border border-[#D5E8DA] bg-[#F5FBF6] text-[#115D3F] hover:bg-[#E6F4EA] transition-colors min-h-[40px]"
          >
            <ShoppingBag className="w-4 h-4" />
            <span className="text-sm font-semibold hidden sm:inline">Giỏ hàng</span>
            {totalCount > 0 && (
              <span className="min-w-5 h-5 px-1.5 rounded-full bg-[#72AC48] text-white text-xs font-bold flex items-center justify-center">
                {totalCount}
              </span>
            )}
          </Link>

          {user ? (
            <div className="hidden md:flex items-center gap-2">
              <Link
                href="/profile"
                className="flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 hover:border-[#72AC48] transition-colors"
              >
                <div className="w-7 h-7 rounded-full bg-[#115D3F] text-white flex items-center justify-center text-xs font-bold">
                  {user.fullName.charAt(0).toUpperCase()}
                </div>
                <div className="text-left leading-tight">
                  <p className="text-xs font-semibold text-slate-800 max-w-[130px] truncate">
                    {user.fullName}
                  </p>
                  <p className="text-[10px] font-semibold text-[#5C9334]">{user.role}</p>
                </div>
              </Link>
              <button
                onClick={handleLogout}
                title="Đăng xuất"
                className="p-2 rounded-xl text-slate-500 hover:text-red-600 hover:bg-red-50 transition-colors"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="hidden md:inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#115D3F] text-white text-sm font-semibold hover:bg-[#0D4A32] transition-colors"
            >
              <UserIcon className="w-4 h-4" />
              Đăng nhập
            </Link>
          )}

          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label="Mở menu"
            className="md:hidden p-2 rounded-xl text-[#115D3F] hover:bg-[#E6F4EA] min-w-[40px] min-h-[40px] flex items-center justify-center"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <MenuIcon className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[#DCECE0] bg-white px-4 py-3 space-y-1.5 shadow-lg">
          <Link href={homeHref} onClick={() => setMobileOpen(false)} className="flex items-center px-3 py-3 rounded-xl text-sm font-semibold text-slate-800 hover:bg-[#F2F9F4]">
            Đặt cơm nhanh
          </Link>
          <Link href="/menu" onClick={() => setMobileOpen(false)} className="flex items-center gap-2.5 px-3 py-3 rounded-xl text-sm font-semibold text-slate-800 hover:bg-[#F2F9F4]">
            <UtensilsCrossed className="w-4 h-4 text-[#115D3F]" /> Thực đơn chi tiết
          </Link>
          <Link href="/orders" onClick={() => setMobileOpen(false)} className="flex items-center gap-2.5 px-3 py-3 rounded-xl text-sm font-semibold text-slate-800 hover:bg-[#F2F9F4]">
            <ClipboardList className="w-4 h-4 text-[#115D3F]" /> {user ? 'Lịch sử đơn hàng' : 'Tra cứu đơn theo SĐT'}
          </Link>
          {user?.role === 'SUPER_ADMIN' && (
            <Link href="/admin/executive" onClick={() => setMobileOpen(false)} className="flex items-center gap-2.5 px-3 py-3 rounded-xl text-sm font-bold text-[#115D3F] bg-[#E6F4EA]">
              <BarChart3 className="w-4 h-4" /> Giám Đốc (Toàn hệ thống)
            </Link>
          )}
          {user?.role === 'ADMIN' && (
            <Link href="/admin" onClick={() => setMobileOpen(false)} className="flex items-center gap-2.5 px-3 py-3 rounded-xl text-sm font-bold text-[#115D3F] bg-[#E6F4EA]">
              <LayoutDashboard className="w-4 h-4" /> Quản lý Chi nhánh
            </Link>
          )}
          {user?.role === 'ACCOUNTANT' && (
            <Link href="/accountant" onClick={() => setMobileOpen(false)} className="flex items-center gap-2.5 px-3 py-3 rounded-xl text-sm font-bold text-[#115D3F] bg-[#E6F4EA]">
              <Receipt className="w-4 h-4" /> Cổng Kế Toán
            </Link>
          )}
          {user?.role === 'KITCHEN_STAFF' && (
            <Link href="/kitchen" onClick={() => setMobileOpen(false)} className="flex items-center gap-2.5 px-3 py-3 rounded-xl text-sm font-bold text-[#115D3F] bg-[#E6F4EA]">
              <ChefHat className="w-4 h-4" /> Màn hình Bếp
            </Link>
          )}
          {user?.role === 'SHIPPER' && (
            <Link href="/shipper" onClick={() => setMobileOpen(false)} className="flex items-center gap-2.5 px-3 py-3 rounded-xl text-sm font-bold text-[#115D3F] bg-[#E6F4EA]">
              <Truck className="w-4 h-4" /> Khu vực Shipper
            </Link>
          )}
          {user ? (
            <>
              <Link href="/profile" onClick={() => setMobileOpen(false)} className="flex items-center gap-2.5 px-3 py-3 rounded-xl text-sm font-semibold text-slate-800 hover:bg-[#F2F9F4]">
                <UserIcon className="w-4 h-4 text-[#115D3F]" /> Tài khoản ({user.fullName})
              </Link>
              <button
                onClick={() => {
                  setMobileOpen(false);
                  handleLogout();
                }}
                className="w-full text-left flex items-center gap-2.5 px-3 py-3 rounded-xl text-sm font-semibold text-red-600 hover:bg-red-50"
              >
                <LogOut className="w-4 h-4" /> Đăng xuất
              </button>
            </>
          ) : (
            <Link href="/login" onClick={() => setMobileOpen(false)} className="block text-center mt-2 px-4 py-3 rounded-xl bg-[#115D3F] text-white text-sm font-bold">
              Đăng nhập nhân viên / khách
            </Link>
          )}
        </div>
      )}
    </header>
  );
}
