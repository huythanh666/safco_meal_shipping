'use client';

import { useSearchParams, useRouter } from 'next/navigation';
import { Suspense, useEffect, useState } from 'react';
import { Search, Zap } from 'lucide-react';
import { FoodCard } from '@/components/FoodCard';
import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';
import { apiFetch, apiFetchWithMeta } from '@/lib/api';
import { Category, Food } from '@/lib/types';

function MenuListingContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const initialCat = searchParams.get('category') || 'all';
  const initialSearch = searchParams.get('search') || '';

  const [categories, setCategories] = useState<Category[]>([]);
  const [foods, setFoods] = useState<Food[]>([]);
  const [selectedCat, setSelectedCat] = useState(initialCat);
  const [search, setSearch] = useState(initialSearch);
  const [sort, setSort] = useState('featured');
  const [cacheHeader, setCacheHeader] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<Category[]>('/menu/categories')
      .then(setCategories)
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    setLoading(true);
    const params = new URLSearchParams();
    if (selectedCat !== 'all') params.set('category', selectedCat);
    if (search.trim()) params.set('search', search.trim());
    if (sort) params.set('sort', sort);
    params.set('limit', '48');

    apiFetchWithMeta<{ items: Food[] }>(`/menu/foods?${params.toString()}`)
      .then(({ data, headers }) => {
        setFoods(data.items);
        setCacheHeader(headers.get('X-Cache'));
      })
      .catch(() => setFoods([]))
      .finally(() => setLoading(false));
  }, [selectedCat, search, sort]);

  const selectCategory = (slug: string) => {
    setSelectedCat(slug);
    const params = new URLSearchParams(searchParams.toString());
    if (slug === 'all') params.delete('category');
    else params.set('category', slug);
    router.replace(`/menu?${params.toString()}`);
  };

  return (
    <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#115D3F]">
            Danh sách món ăn SAFCO
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Thực đơn được cache qua Redis giúp tải siêu nhanh dưới tải cao
          </p>
        </div>

        {cacheHeader && (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#E6F4EA] text-[#115D3F] border border-[#B8DEC4] self-start">
            <Zap className="w-3.5 h-3.5 text-[#72AC48]" />
            Redis Cache: {cacheHeader}
          </span>
        )}
      </div>

      {/* Filter & Search Bar */}
      <div className="safco-card p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo tên món ăn hoặc mô tả..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 focus:outline-none focus:border-[#115D3F] text-sm"
          />
        </div>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 focus:outline-none focus:border-[#115D3F]"
        >
          <option value="featured">Sắp xếp: Nổi bật nhất</option>
          <option value="popular">Bán chạy nhất</option>
          <option value="price_asc">Giá: Thấp đến cao</option>
          <option value="price_desc">Giá: Cao đến thấp</option>
        </select>
      </div>

      {/* Category Pills */}
      <div className="flex flex-wrap gap-2">
        <button
          onClick={() => selectCategory('all')}
          className={`px-4 py-2 rounded-full text-sm font-semibold transition-colors ${
            selectedCat === 'all'
              ? 'bg-[#115D3F] text-white'
              : 'bg-white border border-[#DCECE0] text-slate-700 hover:bg-[#F2F9F4]'
          }`}
        >
          Tất cả món
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            onClick={() => selectCategory(cat.slug)}
            className={`px-4 py-2 rounded-full text-sm font-semibold transition-colors flex items-center gap-1.5 ${
              selectedCat === cat.slug
                ? 'bg-[#115D3F] text-white'
                : 'bg-white border border-[#DCECE0] text-slate-700 hover:bg-[#F2F9F4]'
            }`}
          >
            <span>{cat.icon || '🍱'}</span>
            <span>{cat.name}</span>
          </button>
        ))}
      </div>

      {/* Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[...Array(8)].map((_, i) => (
            <div key={i} className="safco-card h-80 animate-pulse bg-emerald-50/50" />
          ))}
        </div>
      ) : foods.length === 0 ? (
        <div className="safco-card p-12 text-center space-y-2">
          <p className="font-bold text-slate-800">Không tìm thấy món ăn phù hợp</p>
          <p className="text-sm text-slate-500">Hãy thử từ khóa khác hoặc chọn tất cả danh mục.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {foods.map((food) => (
            <FoodCard key={food.id} food={food} />
          ))}
        </div>
      )}
    </main>
  );
}

export default function MenuPage() {
  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <Suspense fallback={<div className="p-10 text-center text-slate-500">Đang tải thực đơn...</div>}>
        <MenuListingContent />
      </Suspense>
      <Footer />
    </div>
  );
}
