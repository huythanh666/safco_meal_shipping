import { OrderStatus, PaymentMethod, PaymentStatus, ShipperStatus } from '@/lib/types';

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; badgeClass: string; step: number }
> = {
  PENDING: {
    label: 'Chờ xác nhận',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    step: 1,
  },
  CONFIRMED: {
    label: 'Đã xác nhận',
    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    step: 2,
  },
  PREPARING: {
    label: 'Bếp đang nấu',
    badgeClass: 'bg-lime-50 text-lime-800 border-lime-200',
    step: 2,
  },
  READY_FOR_PICKUP: {
    label: 'Chờ Shipper lấy',
    badgeClass: 'bg-teal-50 text-teal-800 border-teal-200',
    step: 3,
  },
  DELIVERING: {
    label: 'Đang giao hàng',
    badgeClass: 'bg-sky-50 text-sky-800 border-sky-200',
    step: 4,
  },
  COMPLETED: {
    label: 'Giao thành công',
    badgeClass: 'bg-[#E6F4EA] text-[#115D3F] border-[#B8DEC4]',
    step: 5,
  },
  CANCELLED: {
    label: 'Đã hủy',
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
    step: 0,
  },
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const meta = ORDER_STATUS_META[status] || ORDER_STATUS_META.PENDING;
  return (
    <span
      className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold border ${meta.badgeClass}`}
    >
      {meta.label}
    </span>
  );
}

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  COD: 'Tiền mặt khi nhận (COD)',
  BANK_TRANSFER: 'Chuyển khoản VietQR',
  SAFCO_WALLET: 'Ví nội bộ SAFCO',
};

export const PAYMENT_STATUS_LABEL: Record<PaymentStatus, { label: string; cls: string }> = {
  UNPAID: { label: 'Chưa thanh toán', cls: 'text-amber-700 bg-amber-50 border-amber-200' },
  PAID: { label: 'Đã thanh toán', cls: 'text-[#115D3F] bg-[#E6F4EA] border-[#B8DEC4]' },
  REFUNDED: { label: 'Đã hoàn tiền', cls: 'text-slate-700 bg-slate-100 border-slate-200' },
  FAILED: { label: 'Thất bại', cls: 'text-red-700 bg-red-50 border-red-200' },
};

export const SHIPPER_STATUS_META: Record<ShipperStatus, { label: string; cls: string }> = {
  AVAILABLE: { label: 'Sẵn sàng nhận đơn', cls: 'bg-[#E6F4EA] text-[#115D3F] border-[#B8DEC4]' },
  BUSY: { label: 'Đang đi giao', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  OFFLINE: { label: 'Tạm nghỉ', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
};
