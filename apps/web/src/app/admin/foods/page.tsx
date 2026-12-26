'use client';

import { useEffect, useState } from 'react';
import { Edit3, FolderPlus, ImagePlus, Loader2, Plus, RefreshCw, Tag, Trash2, X } from 'lucide-react';
import { AdminShell } from '@/components/AdminShell';
import { ConfirmDeleteModal } from '@/components/ConfirmDeleteModal';
import { apiFetch, formatVND } from '@/lib/api';
import { Category, Food } from '@/lib/types';

interface PromotionRow {
  id: string;
  code: string;
  name: string;
  discountType: 'PERCENTAGE' | 'FIXED_AMOUNT';
  discountValue: number;
  minOrderAmount: number;
  isActive: boolean;
  branch?: { id: string; code: string; name: string } | null;
}

export default function AdminFoodsPage() {
  const [foods, setFoods] = useState<Food[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [promotions, setPromotions] = useState<PromotionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');

  // Create / Edit Food
  const [showCreate, setShowCreate] = useState(false);
  const [editingFood, setEditingFood] = useState<Food | null>(null);

  // Create / Edit Category
  const [showCatForm, setShowCatForm] = useState(false);
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [catForm, setCatForm] = useState({ name: '', icon: '🍱', description: '', sortOrder: 10 });

  // Create / Edit Promo
  const [showPromoCreate, setShowPromoCreate] = useState(false);
  const [editingPromo, setEditingPromo] = useState<PromotionRow | null>(null);

  // Delete confirmation modal state
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: 'food' | 'category' | 'promo';
    id: string;
    name: string;
  } | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const [form, setForm] = useState({
    categoryId: '',
    name: '',
    description: '',
    ingredients: '',
    price: 45000,
    costPrice: 20000,
    stock: 50,
    calories: 600,
    imageUrl:
      'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=900&q=80',
    isFeatured: true,
  });

  const [promoForm, setPromoForm] = useState({
    code: '',
    name: '',
    discountType: 'FIXED_AMOUNT' as 'FIXED_AMOUNT' | 'PERCENTAGE',
    discountValue: 10000,
    minOrderAmount: 50000,
  });

  const loadData = async () => {
    setLoading(true);
    try {
      const [foodList, catList, promoList] = await Promise.all([
        apiFetch<Food[]>('/admin/foods'),
        apiFetch<Category[]>('/menu/categories'),
        apiFetch<PromotionRow[]>('/admin/promotions').catch(() => []),
      ]);
      setFoods(foodList);
      setCategories(catList);
      setPromotions(promoList);
      if (catList.length > 0 && !form.categoryId) {
        setForm((prev) => ({ ...prev, categoryId: catList[0].id }));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleUploadFoodImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setUploadError('');
    if (!file.type.startsWith('image/')) {
      setUploadError('Vui lòng chọn tệp hình ảnh (JPG, PNG, WebP...).');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setUploadError('Ảnh tối đa 10 MB.');
      return;
    }

    setUploadingImage(true);
    try {
      const sig = await apiFetch<{
        cloudName: string;
        apiKey: string;
        timestamp: number;
        folder: string;
        signature: string;
      }>('/admin/uploads/cloudinary-signature', { method: 'POST' });

      const body = new FormData();
      body.append('file', file);
      body.append('api_key', sig.apiKey);
      body.append('timestamp', String(sig.timestamp));
      body.append('signature', sig.signature);
      body.append('folder', sig.folder);

      const uploadRes = await fetch(
        `https://api.cloudinary.com/v1_1/${sig.cloudName}/image/upload`,
        { method: 'POST', body },
      );
      const uploaded = await uploadRes.json().catch(() => null);
      if (!uploadRes.ok || !uploaded?.secure_url) {
        throw new Error(uploaded?.error?.message || 'Không thể tải ảnh lên Cloudinary');
      }

      if (editingFood) {
        setEditingFood((prev) => (prev ? { ...prev, imageUrl: uploaded.secure_url } : prev));
      } else {
        setForm((prev) => ({ ...prev, imageUrl: uploaded.secure_url }));
      }
      setNotice('Đã tải ảnh món ăn lên Cloudinary thành công.');
    } catch (err: any) {
      setUploadError(err?.message || 'Lỗi tải ảnh lên Cloudinary');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleAdjustStock = async (foodId: string, nextStock: number) => {
    await apiFetch(`/admin/foods/${foodId}/stock`, {
      method: 'PATCH',
      body: JSON.stringify({ stock: Math.max(0, nextStock) }),
    });
    loadData();
  };

  const handleToggleAvailable = async (food: Food) => {
    await apiFetch(`/admin/foods/${food.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isAvailable: !food.isAvailable }),
    });
    loadData();
  };

  const handleCreateFood = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/admin/foods', {
      method: 'POST',
      body: JSON.stringify({
        ...form,
        price: Number(form.price),
        costPrice: Number(form.costPrice),
        stock: Number(form.stock),
        calories: Number(form.calories),
      }),
    });
    setShowCreate(false);
    setForm((p) => ({ ...p, name: '', description: '', ingredients: '' }));
    setNotice('Đã thêm món ăn mới vào thực đơn.');
    loadData();
  };

  const handleSaveEditFood = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingFood) return;
    await apiFetch(`/admin/foods/${editingFood.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        categoryId: editingFood.categoryId,
        name: editingFood.name,
        description: editingFood.description,
        ingredients: editingFood.ingredients || '',
        price: Number(editingFood.price),
        ...(editingFood.costPrice !== undefined ? { costPrice: Number(editingFood.costPrice) } : {}),
        stock: Number(editingFood.stock),
        calories: editingFood.calories ? Number(editingFood.calories) : undefined,
        imageUrl: editingFood.imageUrl,
        isFeatured: editingFood.isFeatured,
        isAvailable: editingFood.isAvailable,
      }),
    });
    setEditingFood(null);
    setNotice('Đã cập nhật thông tin món ăn.');
    loadData();
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (editingCat) {
      await apiFetch(`/admin/categories/${editingCat.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editingCat.name,
          icon: editingCat.icon || '🍱',
          description: editingCat.description || '',
          sortOrder: Number(editingCat.sortOrder || 0),
        }),
      });
      setEditingCat(null);
      setNotice('Đã cập nhật danh mục.');
    } else {
      await apiFetch('/admin/categories', {
        method: 'POST',
        body: JSON.stringify({ ...catForm, sortOrder: Number(catForm.sortOrder) }),
      });
      setShowCatForm(false);
      setCatForm({ name: '', icon: '🍱', description: '', sortOrder: 10 });
      setNotice('Đã thêm danh mục mới.');
    }
    loadData();
  };

  const handleCreatePromo = async (e: React.FormEvent) => {
    e.preventDefault();
    await apiFetch('/admin/promotions', {
      method: 'POST',
      body: JSON.stringify({
        ...promoForm,
        discountValue: Number(promoForm.discountValue),
        minOrderAmount: Number(promoForm.minOrderAmount),
      }),
    });
    setShowPromoCreate(false);
    setPromoForm({
      code: '',
      name: '',
      discountType: 'FIXED_AMOUNT',
      discountValue: 10000,
      minOrderAmount: 50000,
    });
    setNotice('Đã tạo chương trình khuyến mãi mới.');
    loadData();
  };

  const handleSaveEditPromo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPromo) return;
    await apiFetch(`/admin/promotions/${editingPromo.id}`, {
      method: 'PATCH',
      body: JSON.stringify({
        name: editingPromo.name,
        discountType: editingPromo.discountType,
        discountValue: Number(editingPromo.discountValue),
        minOrderAmount: Number(editingPromo.minOrderAmount),
      }),
    });
    setEditingPromo(null);
    setNotice('Đã cập nhật khuyến mãi.');
    loadData();
  };

  const handleTogglePromo = async (id: string) => {
    await apiFetch(`/admin/promotions/${id}/toggle`, { method: 'PATCH' });
    loadData();
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      if (deleteTarget.kind === 'food') {
        const res = await apiFetch<{ deleted: boolean; disabled?: boolean }>(
          `/admin/foods/${deleteTarget.id}`,
          { method: 'DELETE' },
        );
        setNotice(
          res.disabled
            ? `Món "${deleteTarget.name}" đã có trong lịch sử đơn nên được chuyển sang Tạm ngưng bán.`
            : `Đã xóa món "${deleteTarget.name}".`,
        );
      } else if (deleteTarget.kind === 'category') {
        await apiFetch(`/admin/categories/${deleteTarget.id}`, { method: 'DELETE' });
        setNotice(`Đã xóa danh mục "${deleteTarget.name}".`);
      } else if (deleteTarget.kind === 'promo') {
        const res = await apiFetch<{ deleted: boolean; disabled?: boolean }>(
          `/admin/promotions/${deleteTarget.id}`,
          { method: 'DELETE' },
        );
        setNotice(
          res.disabled
            ? `Mã "${deleteTarget.name}" đã từng áp dụng cho đơn hàng nên được chuyển sang Tắt.`
            : `Đã xóa khuyến mãi "${deleteTarget.name}".`,
        );
      }
      setDeleteTarget(null);
      loadData();
    } catch (err: any) {
      alert(err.message || 'Không thể xóa mục này');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <AdminShell
      title="Quản lý món ăn, danh mục & Khuyến mãi"
      subtitle="Thêm, sửa, xóa món ăn, danh mục và chương trình khuyến mãi"
      actions={
        <div className="flex flex-wrap gap-2">
          <button
            onClick={loadData}
            className="px-3 py-2 rounded-xl border border-[#DCECE0] bg-white text-xs font-bold text-[#115D3F] flex items-center gap-1"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Tải lại
          </button>
          <button
            onClick={() => setShowCatForm(!showCatForm)}
            className="px-3 py-2 rounded-xl border border-[#B8DEC4] bg-[#F5FBF6] text-[#115D3F] text-xs font-bold flex items-center gap-1"
          >
            <FolderPlus className="w-3.5 h-3.5" /> Thêm danh mục
          </button>
          <button
            onClick={() => setShowPromoCreate(!showPromoCreate)}
            className="px-3.5 py-2 rounded-xl bg-[#72AC48] text-white text-xs font-bold flex items-center gap-1 hover:bg-[#5C9334]"
          >
            <Tag className="w-3.5 h-3.5" /> Tạo khuyến mãi
          </button>
          <button
            onClick={() => setShowCreate(!showCreate)}
            className="px-4 py-2 rounded-xl bg-[#115D3F] text-white text-sm font-bold flex items-center gap-1.5 hover:bg-[#0D4A32]"
          >
            <Plus className="w-4 h-4" /> Thêm món mới
          </button>
        </div>
      }
    >
      {notice && (
        <div className="p-3.5 rounded-xl bg-[#E6F4EA] border border-[#B8DEC4] text-sm font-semibold text-[#115D3F] flex items-center justify-between">
          <span>{notice}</span>
          <button onClick={() => setNotice('')} className="text-xs underline">
            Đóng
          </button>
        </div>
      )}

      {/* Create / Edit Category Form */}
      {(showCatForm || editingCat) && (
        <form onSubmit={handleSaveCategory} className="safco-card p-5 space-y-3 border-2 border-[#72AC48]">
          <div className="flex items-center justify-between">
            <h2 className="font-extrabold text-[#115D3F]">
              {editingCat ? `Sửa danh mục: ${editingCat.name}` : 'Thêm danh mục món mới'}
            </h2>
            <button
              type="button"
              onClick={() => {
                setShowCatForm(false);
                setEditingCat(null);
              }}
              className="p-1 rounded-lg hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <input
              required
              placeholder="Tên danh mục"
              value={editingCat ? editingCat.name : catForm.name}
              onChange={(e) =>
                editingCat
                  ? setEditingCat({ ...editingCat, name: e.target.value })
                  : setCatForm({ ...catForm, name: e.target.value })
              }
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm sm:col-span-2"
            />
            <input
              placeholder="Icon (VD: 🍱)"
              value={editingCat ? editingCat.icon || '' : catForm.icon}
              onChange={(e) =>
                editingCat
                  ? setEditingCat({ ...editingCat, icon: e.target.value })
                  : setCatForm({ ...catForm, icon: e.target.value })
              }
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <input
              type="number"
              placeholder="Thứ tự"
              value={editingCat ? editingCat.sortOrder : catForm.sortOrder}
              onChange={(e) =>
                editingCat
                  ? setEditingCat({ ...editingCat, sortOrder: Number(e.target.value) })
                  : setCatForm({ ...catForm, sortOrder: Number(e.target.value) })
              }
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="submit" className="px-5 py-2 rounded-xl bg-[#115D3F] text-white text-sm font-bold">
              Lưu danh mục
            </button>
          </div>
        </form>
      )}

      {/* Categories Strip */}
      <div className="safco-card p-4 space-y-2.5">
        <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
          Danh mục món ăn ({categories.length})
        </p>
        <div className="flex flex-wrap gap-2">
          {categories.map((c) => (
            <div
              key={c.id}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#F5FBF6] border border-[#DCECE0] text-xs font-semibold text-slate-800"
            >
              <span>{c.icon || '🍱'}</span>
              <span>{c.name}</span>
              <span className="text-slate-400">({c._count?.foods ?? 0})</span>
              <button
                onClick={() => setEditingCat(c)}
                className="text-[#115D3F] hover:text-[#72AC48]"
                title="Sửa danh mục"
              >
                <Edit3 className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setDeleteTarget({ kind: 'category', id: c.id, name: c.name })}
                className="text-red-500 hover:text-red-700"
                title="Xóa danh mục"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* Create / Edit Promo */}
      {(showPromoCreate || editingPromo) && (
        <form
          onSubmit={editingPromo ? handleSaveEditPromo : handleCreatePromo}
          className="safco-card p-5 space-y-3 border-2 border-[#72AC48]"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-extrabold text-[#115D3F]">
              {editingPromo ? `Sửa khuyến mãi: ${editingPromo.code}` : 'Tạo chương trình khuyến mãi mới'}
            </h2>
            <button
              type="button"
              onClick={() => {
                setShowPromoCreate(false);
                setEditingPromo(null);
              }}
              className="p-1 rounded-lg hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              required
              disabled={Boolean(editingPromo)}
              placeholder="Mã code (VD: TRUA20K)"
              value={editingPromo ? editingPromo.code : promoForm.code}
              onChange={(e) => setPromoForm({ ...promoForm, code: e.target.value })}
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm uppercase disabled:bg-slate-100"
            />
            <input
              required
              placeholder="Tên chương trình"
              value={editingPromo ? editingPromo.name : promoForm.name}
              onChange={(e) =>
                editingPromo
                  ? setEditingPromo({ ...editingPromo, name: e.target.value })
                  : setPromoForm({ ...promoForm, name: e.target.value })
              }
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm sm:col-span-2"
            />
            <select
              value={editingPromo ? editingPromo.discountType : promoForm.discountType}
              onChange={(e) => {
                const val = e.target.value as 'FIXED_AMOUNT' | 'PERCENTAGE';
                editingPromo
                  ? setEditingPromo({ ...editingPromo, discountType: val })
                  : setPromoForm({ ...promoForm, discountType: val });
              }}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
            >
              <option value="FIXED_AMOUNT">Giảm tiền cố định (VNĐ)</option>
              <option value="PERCENTAGE">Giảm theo phần trăm (%)</option>
            </select>
            <input
              type="number"
              required
              min={1}
              value={editingPromo ? editingPromo.discountValue : promoForm.discountValue}
              onChange={(e) =>
                editingPromo
                  ? setEditingPromo({ ...editingPromo, discountValue: Number(e.target.value) })
                  : setPromoForm({ ...promoForm, discountValue: Number(e.target.value) })
              }
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
            <input
              type="number"
              required
              min={0}
              value={editingPromo ? editingPromo.minOrderAmount : promoForm.minOrderAmount}
              onChange={(e) =>
                editingPromo
                  ? setEditingPromo({ ...editingPromo, minOrderAmount: Number(e.target.value) })
                  : setPromoForm({ ...promoForm, minOrderAmount: Number(e.target.value) })
              }
              className="px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button type="submit" className="px-5 py-2 rounded-xl bg-[#72AC48] text-white text-sm font-bold">
              Lưu khuyến mãi
            </button>
          </div>
        </form>
      )}

      {/* Promotions List */}
      {promotions.length > 0 && (
        <div className="safco-card p-5 space-y-3">
          <h2 className="font-extrabold text-[#115D3F] flex items-center gap-2">
            <Tag className="w-4 h-4 text-[#72AC48]" /> Chương trình khuyến mãi
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {promotions.map((p) => (
              <div
                key={p.id}
                className="p-3.5 rounded-xl bg-[#F5FBF6] border border-[#DCECE0] flex items-start justify-between gap-2"
              >
                <div className="space-y-0.5">
                  <p className="font-extrabold text-sm text-[#115D3F]">{p.code}</p>
                  <p className="text-xs text-slate-700">{p.name}</p>
                  <p className="text-[11px] text-slate-500">
                    Giảm{' '}
                    {p.discountType === 'PERCENTAGE'
                      ? `${p.discountValue}%`
                      : formatVND(p.discountValue)}{' '}
                    · Đơn từ {formatVND(p.minOrderAmount)}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1.5">
                  <button
                    onClick={() => handleTogglePromo(p.id)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                      p.isActive ? 'bg-[#E6F4EA] text-[#115D3F]' : 'bg-slate-200 text-slate-600'
                    }`}
                  >
                    {p.isActive ? 'Đang chạy' : 'Tắt'}
                  </button>
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => setEditingPromo(p)}
                      className="p-1 text-[#115D3F] hover:bg-white rounded"
                      title="Sửa khuyến mãi"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setDeleteTarget({ kind: 'promo', id: p.id, name: p.code })}
                      className="p-1 text-red-600 hover:bg-white rounded"
                      title="Xóa khuyến mãi"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Create / Edit Food Form */}
      {(showCreate || editingFood) && (
        <form
          onSubmit={editingFood ? handleSaveEditFood : handleCreateFood}
          className="safco-card p-5 space-y-4 border-2 border-[#115D3F]"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-extrabold text-[#115D3F]">
              {editingFood ? `Chỉnh sửa món: ${editingFood.name}` : 'Thêm món ăn mới vào thực đơn'}
            </h2>
            <button
              type="button"
              onClick={() => {
                setShowCreate(false);
                setEditingFood(null);
              }}
              className="p-1 rounded-lg hover:bg-slate-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Danh mục</label>
              <select
                value={editingFood ? editingFood.categoryId : form.categoryId}
                onChange={(e) =>
                  editingFood
                    ? setEditingFood({ ...editingFood, categoryId: e.target.value })
                    : setForm({ ...form, categoryId: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Tên món ăn</label>
              <input
                required
                value={editingFood ? editingFood.name : form.name}
                onChange={(e) =>
                  editingFood
                    ? setEditingFood({ ...editingFood, name: e.target.value })
                    : setForm({ ...form, name: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Giá bán (VNĐ)</label>
              <input
                type="number"
                required
                min={1000}
                value={editingFood ? editingFood.price : form.price}
                onChange={(e) =>
                  editingFood
                    ? setEditingFood({ ...editingFood, price: Number(e.target.value) })
                    : setForm({ ...form, price: Number(e.target.value) })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Giá vốn ước tính (VNĐ)</label>
              <input
                type="number"
                min={0}
                value={editingFood ? editingFood.costPrice ?? 0 : form.costPrice}
                onChange={(e) =>
                  editingFood
                    ? setEditingFood({ ...editingFood, costPrice: Number(e.target.value) })
                    : setForm({ ...form, costPrice: Number(e.target.value) })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Số suất tồn kho</label>
              <input
                type="number"
                required
                min={0}
                value={editingFood ? editingFood.stock : form.stock}
                onChange={(e) =>
                  editingFood
                    ? setEditingFood({ ...editingFood, stock: Number(e.target.value) })
                    : setForm({ ...form, stock: Number(e.target.value) })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div className="sm:col-span-2 space-y-2">
              <label className="block text-xs font-semibold text-slate-600">
                Hình ảnh món ăn (Tải từ máy qua Cloudinary hoặc dán link)
              </label>
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <img
                  src={editingFood ? editingFood.imageUrl : form.imageUrl}
                  alt="Xem trước ảnh món"
                  className="w-16 h-16 rounded-xl object-cover border border-slate-200 bg-emerald-50 shrink-0"
                />
                <div className="flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <label
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border cursor-pointer transition-colors ${
                        uploadingImage
                          ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed'
                          : 'bg-[#E6F4EA] hover:bg-[#115D3F] text-[#115D3F] hover:text-white border-[#B8DEC4]'
                      }`}
                    >
                      {uploadingImage ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" /> Đang tải lên Cloudinary...
                        </>
                      ) : (
                        <>
                          <ImagePlus className="w-3.5 h-3.5" /> Chọn ảnh từ máy
                        </>
                      )}
                      <input
                        type="file"
                        accept="image/*"
                        disabled={uploadingImage}
                        onChange={handleUploadFoodImage}
                        className="hidden"
                      />
                    </label>
                    {uploadError && (
                      <span className="text-xs font-semibold text-red-600">{uploadError}</span>
                    )}
                  </div>
                  <input
                    required
                    value={editingFood ? editingFood.imageUrl : form.imageUrl}
                    onChange={(e) =>
                      editingFood
                        ? setEditingFood({ ...editingFood, imageUrl: e.target.value })
                        : setForm({ ...form, imageUrl: e.target.value })
                    }
                    placeholder="https://res.cloudinary.com/..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm"
                  />
                </div>
              </div>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1">Mô tả món</label>
            <textarea
              required
              rows={2}
              value={editingFood ? editingFood.description : form.description}
              onChange={(e) =>
                editingFood
                  ? setEditingFood({ ...editingFood, description: e.target.value })
                  : setForm({ ...form, description: e.target.value })
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowCreate(false);
                setEditingFood(null);
              }}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold"
            >
              Hủy
            </button>
            <button
              type="submit"
              className="px-5 py-2 rounded-xl bg-[#115D3F] text-white text-sm font-bold"
            >
              {editingFood ? 'Lưu cập nhật món' : 'Lưu món ăn'}
            </button>
          </div>
        </form>
      )}

      {/* Foods Table */}
      <div className="safco-card p-5 overflow-x-auto">
        {loading ? (
          <p className="text-sm text-slate-500 py-6 text-center">Đang tải danh sách món ăn...</p>
        ) : (
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-slate-200 text-xs text-slate-500">
                <th className="py-2 pr-3">Món ăn</th>
                <th className="py-2 pr-3">Danh mục</th>
                <th className="py-2 pr-3">Giá bán</th>
                <th className="py-2 pr-3">Tồn kho</th>
                <th className="py-2 pr-3">Đã bán</th>
                <th className="py-2 pr-3">Trạng thái</th>
                <th className="py-2 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {foods.map((f) => (
                <tr key={f.id}>
                  <td className="py-3 pr-3">
                    <div className="flex items-center gap-2.5">
                      <img src={f.imageUrl} alt={f.name} className="w-10 h-10 rounded-lg object-cover" />
                      <span className="font-bold text-slate-900">{f.name}</span>
                    </div>
                  </td>
                  <td className="py-3 pr-3 text-slate-600">{f.category?.name}</td>
                  <td className="py-3 pr-3 font-bold text-[#115D3F]">{formatVND(f.price)}</td>
                  <td className="py-3 pr-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                        f.stock === 0
                          ? 'bg-red-100 text-red-700'
                          : f.stock <= 5
                          ? 'bg-amber-100 text-amber-800'
                          : 'bg-[#E6F4EA] text-[#115D3F]'
                      }`}
                    >
                      {f.stock} suất
                    </span>
                  </td>
                  <td className="py-3 pr-3 text-slate-600">{f.soldCount}</td>
                  <td className="py-3 pr-3">
                    <button
                      onClick={() => handleToggleAvailable(f)}
                      className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                        f.isAvailable
                          ? 'bg-emerald-100 text-[#115D3F]'
                          : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {f.isAvailable ? 'Đang bán' : 'Tạm ngưng'}
                    </button>
                  </td>
                  <td className="py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        onClick={() => handleAdjustStock(f.id, f.stock + 10)}
                        className="px-2 py-1 rounded-lg bg-[#E6F4EA] text-[#115D3F] text-xs font-bold hover:bg-[#115D3F] hover:text-white"
                      >
                        +10
                      </button>
                      <button
                        onClick={() => {
                          setShowCreate(false);
                          setEditingFood(f);
                        }}
                        className="px-2.5 py-1 rounded-lg border border-[#B8DEC4] bg-white text-[#115D3F] text-xs font-bold hover:bg-[#E6F4EA] inline-flex items-center gap-1"
                      >
                        <Edit3 className="w-3 h-3" /> Sửa
                      </button>
                      <button
                        onClick={() => setDeleteTarget({ kind: 'food', id: f.id, name: f.name })}
                        className="px-2.5 py-1 rounded-lg bg-red-50 text-red-700 border border-red-200 text-xs font-bold hover:bg-red-100 inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" /> Xóa
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <ConfirmDeleteModal
        isOpen={Boolean(deleteTarget)}
        title="Xác nhận xóa dữ liệu"
        itemName={deleteTarget?.name || ''}
        warning={
          deleteTarget?.kind === 'food'
            ? 'Nếu món ăn đã từng có trong đơn hàng trước đây, hệ thống sẽ tự động chuyển sang Tạm ngưng bán thay vì xóa mất lịch sử.'
            : undefined
        }
        submitting={deleting}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </AdminShell>
  );
}
