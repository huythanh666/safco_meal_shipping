'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowLeft, Check, Flame, Minus, Plus, ShoppingBag, Sparkles } from 'lucide-react';
import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';
import { useCart } from '@/components/Providers';
import { apiFetch, formatVND } from '@/lib/api';
import { Food } from '@/lib/types';

export default function FoodDetailPage() {
  const params = useParams<{ slug: string }>();
  const router = useRouter();
  const { addItem } = useCart();

  const [food, setFood] = useState<Food | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [note, setNote] = useState('');
  const [added, setAdded] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!params?.slug) return;
    apiFetch<Food>(`/menu/foods/${params.slug}`)
      .then(setFood)
      .catch(() => setFood(null))
      .finally(() => setLoading(false));
  }, [params?.slug]);

  const handleAdd = (goToCart = false) => {
    if (!food || food.stock <= 0 || !food.isAvailable) return;
    addItem(food, quantity, note.trim() || undefined);
    if (goToCart) {
      router.push('/cart');
    } else {
      setAdded(true);
      setTimeout(() => setAdded(false), 1500);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8">
        <Link
          href="/menu"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#115D3F] hover:underline mb-6"
        >
          <ArrowLeft className="w-4 h-4" /> Quay lại thực đơn
        </Link>

        {loading ? (
          <div className="safco-card h-96 animate-pulse bg-emerald-50/50" />
        ) : !food ? (
          <div className="safco-card p-10 text-center">Không tìm thấy món ăn này.</div>
        ) : (
          <div className="safco-card overflow-hidden grid grid-cols-1 lg:grid-cols-12">
            <div className="lg:col-span-6 bg-emerald-50 aspect-[4/3] lg:aspect-auto relative">
              <img
                src={food.imageUrl}
                alt={food.name}
                className="w-full h-full object-cover"
              />
              {food.stock <= 5 && food.stock > 0 && (
                <span className="absolute top-4 left-4 px-3 py-1.5 rounded-full bg-amber-500 text-white text-xs font-bold shadow">
                  Chỉ còn {food.stock} suất cuối cùng!
                </span>
              )}
            </div>

            <div className="lg:col-span-6 p-6 sm:p-8 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-3 py-1 rounded-full bg-[#E6F4EA] text-[#115D3F] text-xs font-bold">
                    {food.category?.icon} {food.category?.name}
                  </span>
                  {food.calories && (
                    <span className="px-3 py-1 rounded-full bg-amber-50 text-amber-800 text-xs font-semibold flex items-center gap-1">
                      <Flame className="w-3.5 h-3.5" /> {food.calories} kcal
                    </span>
                  )}
                  <span className="px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-medium">
                    Đã bán {food.soldCount} suất
                  </span>
                </div>

                <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">{food.name}</h1>

                <div className="flex items-baseline gap-3">
                  <span className="text-3xl font-extrabold text-[#115D3F]">
                    {formatVND(food.price)}
                  </span>
                  {food.originalPrice && (
                    <span className="text-base text-slate-400 line-through">
                      {formatVND(food.originalPrice)}
                    </span>
                  )}
                </div>

                <p className="text-sm text-slate-600 leading-relaxed">{food.description}</p>

                {food.ingredients && (
                  <div className="p-3.5 rounded-xl bg-[#F5FBF6] border border-[#DCECE0]">
                    <p className="text-xs font-bold text-[#115D3F] uppercase tracking-wider mb-1">
                      Thành phần dinh dưỡng
                    </p>
                    <p className="text-sm text-slate-700">{food.ingredients}</p>
                  </div>
                )}

                {food.tags?.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {food.tags.map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-[#115D3F] text-xs font-medium"
                      >
                        <Sparkles className="w-3 h-3 text-[#72AC48]" /> {tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-4 border-t border-slate-200 pt-5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-slate-700">
                    Tồn kho hiện tại:{' '}
                    <strong className={food.stock > 0 ? 'text-[#115D3F]' : 'text-red-600'}>
                      {food.stock > 0 ? `${food.stock} suất` : 'Hết suất'}
                    </strong>
                  </span>

                  <div className="flex items-center border border-slate-300 rounded-xl overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      className="w-11 h-11 flex items-center justify-center hover:bg-slate-100"
                    >
                      <Minus className="w-4 h-4" />
                    </button>
                    <span className="px-4 font-bold text-base">{quantity}</span>
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.min(Math.max(1, food.stock), q + 1))}
                      className="w-11 h-11 flex items-center justify-center hover:bg-slate-100"
                    >
                      <Plus className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Ghi chú cho bếp (tùy chọn)
                  </label>
                  <input
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="VD: Ít cơm, không hành, để riêng nước chấm..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:border-[#115D3F] min-h-[44px]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <button
                    type="button"
                    disabled={food.stock <= 0 || !food.isAvailable}
                    onClick={() => handleAdd(false)}
                    className="py-3 px-4 rounded-xl border-2 border-[#115D3F] text-[#115D3F] hover:bg-[#E6F4EA] font-bold text-sm flex items-center justify-center gap-2 transition-colors disabled:opacity-40 min-h-[48px]"
                  >
                    {added ? <Check className="w-4 h-4" /> : <ShoppingBag className="w-4 h-4" />}
                    {added ? 'Đã thêm vào giỏ' : 'Thêm vào giỏ hàng'}
                  </button>
                  <button
                    type="button"
                    disabled={food.stock <= 0 || !food.isAvailable}
                    onClick={() => handleAdd(true)}
                    className="py-3 px-4 rounded-xl bg-[#115D3F] hover:bg-[#0D4A32] text-white font-bold text-sm transition-colors disabled:opacity-40 min-h-[48px]"
                  >
                    Đặt món ngay
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
}
