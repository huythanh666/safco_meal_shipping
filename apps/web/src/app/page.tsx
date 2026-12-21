'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowRight, Clock, Leaf, Search, ShieldCheck, Truck } from 'lucide-react';
import { FoodCard } from '@/components/FoodCard';
import { Footer } from '@/components/Footer';
import { Navbar } from '@/components/Navbar';
import { apiFetch } from '@/lib/api';
import { Category, Food } from '@/lib/types';

export default function HomePage() {
  const router = useRouter();
  const [categories, setCategories] = useState<Category[]>([]);
  const [featuredFoods, setFeaturedFoods] = useState<Food[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiFetch<Category[]>('/menu/categories'),
      apiFetch<{ items: Food[] }>('/menu/foods?featured=true&limit=8'),
    ])
      .then(([cats, foodsRes]) => {
        setCategories(cats);
        setFeaturedFoods(foodsRes.items);
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, []);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    router.push(`/menu?search=${encodeURIComponent(search.trim())}`);
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />

      {/* Hero Section */}
      <section className="safco-gradient text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-5">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 border border-white/25 text-xs font-semibold tracking-wide">
              <Leaf className="w-3.5 h-3.5 text-[#C5F29E]" />
              SAFCO FINE FOODS · BẾP TRUNG TÂM CHUẨN VIETGAP
            </span>
            <h1 className="text-3xl sm:text-5xl font-extrabold leading-tight">
              Cơm trưa nóng hổi,
              <br />
              <span className="text-[#C5F29E]">tươi sạch mỗi ngày</span> giao tận nơi
            </h1>
            <p className="text-emerald-50/90 text-sm sm:text-base max-w-xl leading-relaxed">
              Đặt suất ăn trưa văn phòng, thực đơn Eat Clean và đồ uống dinh dưỡng trực tiếp từ Bếp Trung Tâm SAFCO. Miễn phí giao hàng cho đơn từ 150.000đ.
            </p>

            <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2.5 max-w-xl">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Tìm cơm sườn, cá thu kho, gạo lứt ức gà..."
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-white text-slate-900 placeholder-slate-400 focus:outline-none shadow-sm"
                />
              </div>
              <button
                type="submit"
                className="px-6 py-3 rounded-xl bg-[#72AC48] hover:bg-[#5C9334] text-white font-bold shadow transition-colors shrink-0"
              >
                Tìm món ngay
              </button>
            </form>

            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                href="/menu"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white text-[#115D3F] font-bold text-sm hover:bg-emerald-50 transition-colors"
              >
                Xem toàn bộ thực đơn <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/orders"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white font-semibold text-sm transition-colors"
              >
                Theo dõi đơn hàng
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5 grid grid-cols-2 gap-3.5">
            <div className="bg-white/10 backdrop-blur border border-white/20 rounded-2xl p-4 space-y-1.5">
              <ShieldCheck className="w-7 h-7 text-[#C5F29E]" />
              <p className="font-bold text-sm">100% Chuẩn VSATTP</p>
              <p className="text-xs text-emerald-100/80">
                Kiểm soát nguồn gốc thịt, cá, rau củ VietGAP từ kho trung tâm.
              </p>
            </div>
            <div className="bg-white/10 backdrop-blur border border-white/20 rounded-2xl p-4 space-y-1.5">
              <Clock className="w-7 h-7 text-[#C5F29E]" />
              <p className="font-bold text-sm">Giao đúng khung giờ</p>
              <p className="text-xs text-emerald-100/80">
                Cam kết giao nóng đúng giờ nghỉ trưa 11:30 – 12:00 & chiều 17:30.
              </p>
            </div>
            <div className="bg-white/10 backdrop-blur border border-white/20 rounded-2xl p-4 space-y-1.5">
              <Truck className="w-7 h-7 text-[#C5F29E]" />
              <p className="font-bold text-sm">Đội Shipper nội bộ</p>
              <p className="text-xs text-emerald-100/80">
                Theo dõi hành trình giao nhận trực tuyến từng phút.
              </p>
            </div>
            <div className="bg-white/10 backdrop-blur border border-white/20 rounded-2xl p-4 space-y-1.5">
              <Leaf className="w-7 h-7 text-[#C5F29E]" />
              <p className="font-bold text-sm">Không lo trùng đơn</p>
              <p className="text-xs text-emerald-100/80">
                Xử lý tồn kho thời gian thực, chống đặt trùng & hết suất minh bạch.
              </p>
            </div>
          </div>
        </div>
      </section>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-10 space-y-12">
        {/* Categories */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#115D3F]">
                Danh mục thực đơn
              </h2>
              <p className="text-sm text-slate-500">Chọn nhanh nhóm món phù hợp nhu cầu của bạn</p>
            </div>
            <Link
              href="/menu"
              className="text-sm font-semibold text-[#115D3F] hover:text-[#72AC48] flex items-center gap-1"
            >
              Tất cả món <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
            {categories.map((cat) => (
              <Link
                key={cat.id}
                href={`/menu?category=${cat.slug}`}
                className="safco-card p-4 hover:border-[#72AC48] hover:bg-[#F5FBF6] transition-all flex flex-col gap-2"
              >
                <span className="text-2xl">{cat.icon || '🍱'}</span>
                <h3 className="font-bold text-sm text-slate-900">{cat.name}</h3>
                <p className="text-xs text-[#5C9334] font-medium">
                  {cat._count?.foods ?? 0} món đang phục vụ
                </p>
              </Link>
            ))}
          </div>
        </section>

        {/* Featured Foods */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#115D3F]">
                Món ngon nổi bật hôm nay
              </h2>
              <p className="text-sm text-slate-500">
                Được đặt nhiều nhất tại Bếp Trung Tâm SAFCO
              </p>
            </div>
            <Link
              href="/menu"
              className="px-4 py-2 rounded-xl bg-[#E6F4EA] text-[#115D3F] text-sm font-bold hover:bg-[#115D3F] hover:text-white transition-colors"
            >
              Xem thực đơn đầy đủ
            </Link>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {[...Array(4)].map((_, i) => (
                <div key={i} className="safco-card h-80 animate-pulse bg-emerald-50/60" />
              ))}
            </div>
          ) : featuredFoods.length === 0 ? (
            <div className="safco-card p-8 text-center text-slate-500">
              Chưa kết nối được máy chủ thực đơn. Hãy khởi động API & PostgreSQL/Redis.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {featuredFoods.map((food) => (
                <FoodCard key={food.id} food={food} />
              ))}
            </div>
          )}
        </section>
      </main>

      <Footer />
    </div>
  );
}
