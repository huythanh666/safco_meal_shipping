'use client';

import Link from 'next/link';
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';
import { useCart } from '@/components/Providers';
import { formatVND } from '@/lib/api';

export default function CartPage() {
  const { items, subtotal, shippingFee, totalAmount, updateQuantity, updateNote, removeItem } =
    useCart();

  const freeShipRemaining = Math.max(0, 150000 - subtotal);

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        <h1 className="text-2xl sm:text-3xl font-extrabold text-[#115D3F]">
          Giỏ hàng của bạn
        </h1>

        {items.length === 0 ? (
          <div className="safco-card p-12 text-center space-y-4">
            <ShoppingBag className="w-12 h-12 text-[#72AC48] mx-auto" />
            <h2 className="text-lg font-bold text-slate-800">Giỏ hàng đang trống</h2>
            <p className="text-sm text-slate-500">
              Hãy chọn những suất cơm nóng hổi từ thực đơn SAFCO hôm nay!
            </p>
            <Link
              href="/menu"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#115D3F] text-white font-bold text-sm hover:bg-[#0D4A32]"
            >
              Khám phá thực đơn <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 space-y-3.5">
              {freeShipRemaining > 0 ? (
                <div className="p-3.5 rounded-xl bg-[#E6F4EA] border border-[#B8DEC4] text-sm text-[#115D3F]">
                  Mua thêm <strong>{formatVND(freeShipRemaining)}</strong> để được{' '}
                  <strong>Miễn phí giao hàng</strong> (đơn từ 150.000 đ).
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-[#E6F4EA] border border-[#B8DEC4] text-sm text-[#115D3F] font-semibold">
                  Đơn hàng của bạn đã đủ điều kiện Miễn phí giao hàng!
                </div>
              )}

              {items.map((item) => (
                <div
                  key={item.foodId}
                  className="safco-card p-4 flex flex-col sm:flex-row gap-4 items-start sm:items-center"
                >
                  <img
                    src={item.imageUrl}
                    alt={item.name}
                    className="w-24 h-20 rounded-xl object-cover shrink-0 bg-emerald-50"
                  />
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <Link
                      href={`/menu/${item.slug}`}
                      className="font-bold text-slate-900 hover:text-[#115D3F] block truncate"
                    >
                      {item.name}
                    </Link>
                    <p className="text-sm font-bold text-[#115D3F]">{formatVND(item.price)}</p>
                    <input
                      value={item.note || ''}
                      onChange={(e) => updateNote(item.foodId, e.target.value)}
                      placeholder="Ghi chú riêng cho món này..."
                      className="w-full px-3 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:border-[#115D3F]"
                    />
                  </div>

                  <div className="flex items-center gap-3 self-end sm:self-center">
                    <div className="flex items-center border border-slate-200 rounded-xl">
                      <button
                        onClick={() => updateQuantity(item.foodId, item.quantity - 1)}
                        className="p-2 hover:bg-slate-100 rounded-l-xl"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <span className="px-3 text-sm font-bold">{item.quantity}</span>
                      <button
                        onClick={() => updateQuantity(item.foodId, item.quantity + 1)}
                        className="p-2 hover:bg-slate-100 rounded-r-xl"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="w-24 text-right font-bold text-sm text-slate-900">
                      {formatVND(item.price * item.quantity)}
                    </p>
                    <button
                      onClick={() => removeItem(item.foodId)}
                      className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg"
                      title="Xóa món"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            <div className="lg:col-span-4">
              <div className="safco-card p-5 space-y-4 sticky top-24">
                <h2 className="font-extrabold text-lg text-[#115D3F]">Tóm tắt đơn hàng</h2>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between text-slate-600">
                    <span>Tạm tính</span>
                    <span className="font-semibold text-slate-900">{formatVND(subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Phí giao hàng</span>
                    <span className="font-semibold text-slate-900">
                      {shippingFee === 0 ? 'Miễn phí' : formatVND(shippingFee)}
                    </span>
                  </div>
                  <div className="border-t border-slate-200 pt-2.5 flex justify-between text-base font-extrabold text-[#115D3F]">
                    <span>Tổng cộng</span>
                    <span>{formatVND(totalAmount)}</span>
                  </div>
                </div>

                <Link
                  href="/checkout"
                  className="w-full py-3 rounded-xl bg-[#115D3F] hover:bg-[#0D4A32] text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  Tiến hành thanh toán <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
