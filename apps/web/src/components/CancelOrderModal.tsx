'use client';

import { useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { formatVND } from '@/lib/api';

const PRESET_REASONS = [
  'Thay đổi món ăn / đặt lại đơn khác',
  'Đổi địa chỉ hoặc khung giờ nhận cơm',
  'Đặt nhầm số lượng',
  'Khách yêu cầu hủy qua điện thoại',
];

export function CancelOrderModal({
  isOpen,
  orderCode,
  totalAmount,
  submitting,
  onClose,
  onConfirm,
}: {
  isOpen: boolean;
  orderCode: string;
  totalAmount?: number;
  submitting?: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState(PRESET_REASONS[0]);
  const [customReason, setCustomReason] = useState('');

  if (!isOpen) return null;

  const finalReason = reason === 'CUSTOM' ? customReason.trim() || 'Khách hàng hủy đơn' : reason;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        <div className="px-5 py-4 bg-red-50 border-b border-red-100 flex items-center justify-between">
          <div className="flex items-center gap-2.5 text-red-700">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <h3 className="font-extrabold text-base">Xác nhận hủy đơn hàng lần cuối</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="p-1 rounded-lg text-red-500 hover:bg-red-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-sm space-y-1">
            <p className="text-slate-600">
              Mã đơn: <strong className="text-[#115D3F]">{orderCode}</strong>
            </p>
            {typeof totalAmount === 'number' && (
              <p className="text-slate-600">
                Giá trị đơn: <strong className="text-slate-900">{formatVND(totalAmount)}</strong>
              </p>
            )}
            <p className="text-xs text-red-600 pt-1">
              Lưu ý: Thao tác này không thể hoàn tác. Suất ăn sẽ được hoàn lại tồn kho và ghi nhận vào lịch sử kiểm soát.
            </p>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600">
              Chọn lý do hủy đơn
            </label>
            <div className="space-y-1.5">
              {PRESET_REASONS.map((item) => (
                <label
                  key={item}
                  className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-sm cursor-pointer transition-colors ${
                    reason === item
                      ? 'border-red-400 bg-red-50/70 text-red-900 font-medium'
                      : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                  }`}
                >
                  <input
                    type="radio"
                    name="cancelReason"
                    checked={reason === item}
                    onChange={() => setReason(item)}
                    className="accent-red-600"
                  />
                  <span>{item}</span>
                </label>
              ))}
              <label
                className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-sm cursor-pointer transition-colors ${
                  reason === 'CUSTOM'
                    ? 'border-red-400 bg-red-50/70 text-red-900 font-medium'
                    : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                }`}
              >
                <input
                  type="radio"
                  name="cancelReason"
                  checked={reason === 'CUSTOM'}
                  onChange={() => setReason('CUSTOM')}
                  className="accent-red-600"
                />
                <span>Lý do khác...</span>
              </label>
            </div>

            {reason === 'CUSTOM' && (
              <textarea
                rows={2}
                value={customReason}
                onChange={(e) => setCustomReason(e.target.value)}
                placeholder="Nhập lý do hủy đơn cụ thể..."
                className="w-full mt-2 px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:border-red-500"
              />
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2.5 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Giữ lại đơn
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => onConfirm(finalReason)}
              className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold transition-colors disabled:opacity-60"
            >
              {submitting ? 'Đang hủy đơn...' : 'Xác nhận hủy đơn'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
