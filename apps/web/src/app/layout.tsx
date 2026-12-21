import type { Metadata } from 'next';
import './globals.css';
import { AppProviders } from '@/components/Providers';

export const metadata: Metadata = {
  title: 'SAFCO Fine Foods — Đặt Cơm Trực Tuyến & Giao Hàng Nhanh',
  description:
    'Hệ thống đặt cơm trưa văn phòng, suất ăn sạch chuẩn VietGAP và điều phối giao nhận SAFCO Fine Foods.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body className="min-h-screen flex flex-col antialiased">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
