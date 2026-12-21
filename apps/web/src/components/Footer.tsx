import Link from 'next/link';

export function Footer() {
  return (
    <footer className="bg-[#0F4C33] text-white mt-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-10 grid grid-cols-1 md:grid-cols-4 gap-8">
        <div className="md:col-span-2 space-y-3">
          <div className="inline-flex items-center bg-white px-3 py-1.5 rounded-xl">
            <img src="/images/logo_safco.png" alt="SAFCO" className="h-8 w-auto" />
          </div>
          <p className="text-sm text-emerald-100/90 max-w-md leading-relaxed">
            Hệ thống đặt cơm trực tuyến và giao nhận suất ăn công nghiệp – văn phòng của
            SAFCO Fine Foods. Nguyên liệu tươi sạch VietGAP mỗi sáng, chế biến khép kín đạt chuẩn VSATTP.
          </p>
        </div>

        <div className="space-y-2 text-sm">
          <h4 className="font-semibold text-[#A6E27E] uppercase text-xs tracking-wider">
            Khách hàng
          </h4>
          <ul className="space-y-1.5 text-emerald-100/85">
            <li><Link href="/menu" className="hover:text-white">Thực đơn hôm nay</Link></li>
            <li><Link href="/cart" className="hover:text-white">Giỏ hàng</Link></li>
            <li><Link href="/orders" className="hover:text-white">Theo dõi & Lịch sử đơn</Link></li>
            <li><Link href="/profile" className="hover:text-white">Tài khoản cá nhân</Link></li>
          </ul>
        </div>

        <div className="space-y-2 text-sm">
          <h4 className="font-semibold text-[#A6E27E] uppercase text-xs tracking-wider">
            Vận hành nội bộ
          </h4>
          <ul className="space-y-1.5 text-emerald-100/85">
            <li><Link href="/admin" className="hover:text-white">Quản trị Bếp (Admin)</Link></li>
            <li><Link href="/shipper" className="hover:text-white">Cổng Shipper giao nhận</Link></li>
            <li><Link href="/login" className="hover:text-white">Đăng nhập Demo nhanh</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10 py-4 text-center text-xs text-emerald-100/70">
        © {new Date().getFullYear()} SAFCO Fine Foods · Next.js + NestJS + PostgreSQL + Redis
      </div>
    </footer>
  );
}
