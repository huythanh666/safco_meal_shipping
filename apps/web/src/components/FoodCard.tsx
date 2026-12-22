'use client';

import Link from 'next/link';
import { Flame, Plus, Check } from 'lucide-react';
import { useState } from 'react';
import { formatVND } from '@/lib/api';
import { Food } from '@/lib/types';
import { useCart } from './Providers';

export function FoodCard({ food }: { food: Food }) {
  const { addItem } = useCart();
  const [added, setAdded] = useState(false);

  const handleAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    if (food.stock <= 0 || !food.isAvailable) return;
    addItem(food, 1);
    setAdded(true);
    setTimeout(() => setAdded(false), 1200);
  };

  const outOfStock = food.stock <= 0 || !food.isAvailable;

  return (
    <div className="safco-card overflow-hidden flex flex-col hover:border-[#72AC48] hover:shadow-md transition-all group">
      <Link href={`/menu/${food.slug}`} className="relative block aspect-[4/3] overflow-hidden bg-emerald-50">
        <img
          src={food.imageUrl}
          alt={food.name}
          loading="lazy"
          decoding="async"
          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
        />
        {food.isFeatured && (
          <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-[#115D3F]/90 text-white text-[11px] font-semibold backdrop-blur">
            Món nổi bật
          </span>
        )}
        {food.stock > 0 && food.stock <= 5 && (
          <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-amber-500 text-white text-[11px] font-bold shadow">
            Chỉ còn {food.stock} suất!
          </span>
        )}
        {outOfStock && (
          <div className="absolute inset-0 bg-slate-900/55 flex items-center justify-center">
            <span className="px-3 py-1.5 rounded-full bg-white text-slate-900 text-xs font-bold">
              Tạm hết suất
            </span>
          </div>
        )}
      </Link>

      <div className="p-4 flex-1 flex flex-col justify-between gap-3">
        <div>
          <div className="flex items-center justify-between gap-2 text-xs text-[#5C9334] font-medium mb-1">
            <span>{food.category?.name || 'Món SAFCO'}</span>
            {food.calories && (
              <span className="inline-flex items-center gap-0.5 text-slate-500">
                <Flame className="w-3.5 h-3.5 text-amber-500" />
                {food.calories} kcal
              </span>
            )}
          </div>
          <Link href={`/menu/${food.slug}`}>
            <h3 className="font-bold text-slate-900 group-hover:text-[#115D3F] line-clamp-2 leading-snug">
              {food.name}
            </h3>
          </Link>
          <p className="text-xs text-slate-500 line-clamp-2 mt-1">{food.description}</p>
        </div>

        <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
          <div>
            <p className="text-base font-extrabold text-[#115D3F]">{formatVND(food.price)}</p>
            <div className="flex items-center gap-2">
              {food.originalPrice && (
                <span className="text-xs text-slate-400 line-through">
                  {formatVND(food.originalPrice)}
                </span>
              )}
              <span className="text-[11px] text-slate-500">Kho: {food.stock}</span>
            </div>
          </div>

          <button
            onClick={handleAdd}
            disabled={outOfStock}
            className={`px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1 transition-all ${
              outOfStock
                ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                : added
                ? 'bg-[#72AC48] text-white'
                : 'bg-[#E6F4EA] text-[#115D3F] hover:bg-[#115D3F] hover:text-white'
            }`}
          >
            {added ? (
              <>
                <Check className="w-4 h-4" /> Đã thêm
              </>
            ) : (
              <>
                <Plus className="w-4 h-4" /> Thêm
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
