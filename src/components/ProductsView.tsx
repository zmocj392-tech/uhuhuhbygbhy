import React, { useEffect, useRef, useState } from 'react';
import { Edit3, Trash2, QrCode, Upload, Copy, Plus } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { Product } from '../types/pos';
import { formatMoney, roundMoney, validateProductInput } from '../utils/posLogic';

function resizeImageFile(file: File, maxSize = 420): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(String(reader.result));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.78));
      };
      img.onerror = reject;
      img.src = String(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export const ProductsView: React.FC = () => {
  const {
    language,
    categories,
    addCategory,
    deleteCategory,
    products,
    settings,
    upsertProduct,
    toggleProductAvailability,
    deleteProduct,
    notify,
  } = useStore();
  const en = language === 'en';

  const [newCatAr, setNewCatAr] = useState('');
  const [newCatEn, setNewCatEn] = useState('');
  const [qrTableNum, setQrTableNum] = useState('1');

  const [editingProdId, setEditingProdId] = useState<string | null>(null);
  const [pName, setPName] = useState('');
  const [pNameEn, setPNameEn] = useState('');
  const [pCat, setPCat] = useState(categories[0]?.id || 'chai');
  const [pCost, setPCost] = useState('');
  const [pPrice, setPPrice] = useState('');
  const [pImageUrl, setPImageUrl] = useState('');
  const [pError, setPError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (categories.length > 0 && !categories.some((c) => c.id === pCat)) {
      setPCat(categories[0].id);
    }
  }, [categories, pCat]);

  const startEditProduct = (p: Product) => {
    setEditingProdId(p.id);
    setPName(p.name);
    setPNameEn(p.nameEn);
    setPCat(p.category);
    setPCost(String(p.cost));
    setPPrice(String(p.price));
    setPImageUrl(p.imageUrl);
    setPError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resetProductForm = () => {
    setEditingProdId(null);
    setPName('');
    setPNameEn('');
    setPCat(categories[0]?.id || 'chai');
    setPCost('');
    setPPrice('');
    setPImageUrl('');
    setPError(null);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    const costNum = parseFloat(pCost || '0');
    const priceNum = parseFloat(pPrice || '0');
    const validation = validateProductInput({
      name: pName,
      nameEn: pNameEn,
      cost: costNum,
      price: priceNum,
    });
    if (!validation.valid) {
      setPError(validation.error || 'بيانات غير صحيحة');
      return;
    }

    const existing = editingProdId ? products.find((p) => p.id === editingProdId) : undefined;
    const prod: Product = {
      id: existing?.id || `cafe-${Date.now()}`,
      name: pName.trim(),
      nameEn: pNameEn.trim(),
      description: existing?.description || '',
      category: pCat,
      cost: roundMoney(costNum, settings.decimals),
      price: roundMoney(priceNum, settings.decimals),
      imageUrl: pImageUrl,
      available: existing ? existing.available : true,
      prepMinutes: existing?.prepMinutes || 5,
      sku: existing?.sku || `ITM-${Math.floor(100 + Math.random() * 899)}`,
      sortOrder: existing?.sortOrder || products.length + 1,
      featured: existing?.featured ?? true,
    };
    await upsertProduct(prod);
    resetProductForm();
  };

  const handleProductImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageFile(file);
      setPImageUrl(dataUrl);
    } catch {
      notify(en ? 'Could not read image.' : 'تعذر قراءة الصورة.');
    } finally {
      e.target.value = '';
    }
  };

  const qrLink =
    typeof window !== 'undefined'
      ? `${window.location.origin}/?table=${encodeURIComponent(qrTableNum.trim() || '1')}`
      : `?table=${qrTableNum}`;

  const copyQrLink = async () => {
    try {
      await navigator.clipboard.writeText(qrLink);
      notify(en ? 'Table QR link copied!' : 'تم نسخ رابط الطاولة بنجاح!');
    } catch {
      notify(qrLink);
    }
  };

  const liveProfit = roundMoney((parseFloat(pPrice) || 0) - (parseFloat(pCost) || 0), settings.decimals);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-5">
      <div>
        <h1 className="text-xl font-bold font-display text-slate-900 dark:text-white">
          {en ? 'Products, Cost & Categories' : 'إدارة المنتجات والأكلات والتكلفة'}
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          {en
            ? 'Add dishes, upload photos, set cost & selling price, manage categories, and generate table QR links.'
            : 'أضف الأكلات والمشروبات، ارفع الصور، حدد التكلفة وسعر البيع لحساب صافي الربح تلقائياً.'}
        </p>
      </div>

      {/* Add / Edit Product Form */}
      <form
        onSubmit={handleSaveProduct}
        className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Plus className="w-4 h-4 text-amber-600" />
            <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">
              {editingProdId
                ? en
                  ? 'Edit Product'
                  : 'تعديل صنف'
                : en
                  ? 'Add New Dish / Drink'
                  : 'إضافة أكلة / منتج جديد'}
            </h2>
          </div>
          {editingProdId && (
            <button
              type="button"
              onClick={resetProductForm}
              className="text-xs font-bold text-slate-500 hover:underline cursor-pointer"
            >
              {en ? 'Cancel Edit' : 'إلغاء التعديل'}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <input
            type="text"
            dir="rtl"
            value={pName}
            onChange={(e) => setPName(e.target.value)}
            placeholder={en ? 'Arabic Name *' : 'اسم الأكلة بالعربي *'}
            className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
          <input
            type="text"
            dir="ltr"
            value={pNameEn}
            onChange={(e) => setPNameEn(e.target.value)}
            placeholder={en ? 'English Name *' : 'اسم الأكلة بالإنجليزي *'}
            className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
          <select
            value={pCat}
            onChange={(e) => setPCat(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          >
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {en ? c.en : c.ar}
              </option>
            ))}
          </select>
          <input
            type="number"
            step="0.005"
            min="0"
            value={pCost}
            onChange={(e) => setPCost(e.target.value)}
            placeholder={en ? `Cost (${settings.currency})` : `التكلفة (${settings.currency})`}
            className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm tabular-nums"
          />
          <input
            type="number"
            step="0.005"
            min="0"
            value={pPrice}
            onChange={(e) => setPPrice(e.target.value)}
            placeholder={en ? `Price (${settings.currency}) *` : `سعر البيع (${settings.currency}) *`}
            className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm tabular-nums"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              onChange={handleProductImageUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              {en ? 'Upload Photo' : 'رفع صورة من المعرض'}
            </button>
            {pImageUrl && (
              <img
                src={pImageUrl}
                alt="Preview"
                className="w-9 h-9 rounded-lg object-cover border border-slate-300 dark:border-slate-700"
              />
            )}
            <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
              {en ? 'Net profit/unit:' : 'صافي ربح القطعة:'}{' '}
              {formatMoney(liveProfit, settings.currency, settings.decimals)}
            </span>
          </div>

          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl theme-accent-bg text-sm font-bold cursor-pointer"
          >
            {editingProdId ? (en ? 'Update Product' : 'تحديث الصنف') : en ? 'Save Product' : 'حفظ الصنف'}
          </button>
        </div>
        {pError && <p className="text-xs font-bold text-rose-600">{pError}</p>}
      </form>

      {/* Categories & QR Generator Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <h2 className="text-sm font-bold font-display text-slate-900 dark:text-white">
            {en ? 'Categories' : 'إدارة الأقسام'}
          </h2>
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => (
              <div
                key={c.id}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold"
              >
                <span>{en ? c.en : c.ar}</span>
                <button
                  type="button"
                  onClick={() => deleteCategory(c.id)}
                  className="text-rose-500 hover:text-rose-700 cursor-pointer"
                  aria-label={`Delete ${c.en}`}
                >
                  ×
                </button>
              </div>
            ))}
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              dir="rtl"
              value={newCatAr}
              onChange={(e) => setNewCatAr(e.target.value)}
              placeholder={en ? 'Arabic name' : 'اسم القسم بالعربي'}
              className="flex-1 min-w-0 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
            />
            <input
              type="text"
              dir="ltr"
              value={newCatEn}
              onChange={(e) => setNewCatEn(e.target.value)}
              placeholder={en ? 'English name' : 'اسم القسم بالإنجليزي'}
              className="flex-1 min-w-0 w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs"
            />
            <button
              type="button"
              onClick={() => {
                addCategory(newCatAr, newCatEn);
                setNewCatAr('');
                setNewCatEn('');
              }}
              className="shrink-0 px-3.5 py-2 rounded-xl theme-accent-bg text-xs font-bold whitespace-nowrap cursor-pointer"
            >
              {en ? 'Add' : 'إضافة'}
            </button>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <div className="flex items-center gap-2">
            <QrCode className="w-4 h-4 text-amber-600" />
            <h2 className="text-sm font-bold font-display text-slate-900 dark:text-white">
              {en ? 'Table QR Link Generator' : 'توليد رابط QR للطاولات'}
            </h2>
          </div>
          <div className="flex gap-2">
            <input
              type="number"
              min="1"
              value={qrTableNum}
              onChange={(e) => setQrTableNum(e.target.value)}
              className="w-20 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-bold text-center ltr-num"
            />
            <input
              type="text"
              readOnly
              dir="ltr"
              value={qrLink}
              className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-xs font-mono"
            />
            <button
              type="button"
              onClick={copyQrLink}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              {en ? 'Copy' : 'نسخ'}
            </button>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {en
              ? 'Opening this link fills the table number automatically on the customer menu.'
              : 'فتح هذا الرابط يعبي رقم الطاولة تلقائياً للزبون في المتجر.'}
          </p>
        </div>
      </div>

      {/* Products Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs font-bold text-slate-600 dark:text-slate-300">
              <tr>
                <th className="text-start px-4 py-3">{en ? 'Product' : 'الصنف'}</th>
                <th className="text-start px-4 py-3">{en ? 'Cost' : 'التكلفة'}</th>
                <th className="text-start px-4 py-3">{en ? 'Price' : 'السعر'}</th>
                <th className="text-start px-4 py-3">{en ? 'Profit' : 'الربح'}</th>
                <th className="text-start px-4 py-3">{en ? 'Status' : 'الحالة'}</th>
                <th className="text-end px-4 py-3">{en ? 'Actions' : 'إجراءات'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {products.map((p) => {
                const unitProfit = roundMoney(p.price - p.cost, settings.decimals);
                return (
                  <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">
                      <div>{en ? p.nameEn : p.name}</div>
                      <div className="text-xs text-slate-500 font-normal">{en ? p.name : p.nameEn}</div>
                    </td>
                    <td className="px-4 py-3 tabular-nums text-slate-600 dark:text-slate-300">
                      {p.cost.toFixed(settings.decimals)}
                    </td>
                    <td className="px-4 py-3 tabular-nums font-bold text-slate-900 dark:text-white">
                      {p.price.toFixed(settings.decimals)}
                    </td>
                    <td className="px-4 py-3 tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                      {unitProfit.toFixed(settings.decimals)}
                    </td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => toggleProductAvailability(p.id)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                          p.available
                            ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                            : 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300'
                        }`}
                      >
                        {p.available ? (en ? 'Available' : 'متاح') : en ? 'Sold Out' : 'نفذ'}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-end space-x-1 space-x-reverse whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => startEditProduct(p)}
                        className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteProduct(p.id)}
                        className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
