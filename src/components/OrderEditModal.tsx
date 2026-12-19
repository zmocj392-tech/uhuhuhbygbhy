import React, { useEffect, useState } from 'react';
import { X, Plus, Minus, Trash2, Printer, Save } from 'lucide-react';
import { Order, OrderItem } from '../types/pos';
import { useStore } from '../context/StoreContext';
import { calculateOrderFinancials, formatMoney, roundMoney } from '../utils/posLogic';

interface OrderEditModalProps {
  order: Order | null;
  onClose: () => void;
}

export const OrderEditModal: React.FC<OrderEditModalProps> = ({ order, onClose }) => {
  const { products, settings, language, updateOrderItems } = useStore();
  const en = language === 'en';

  const [items, setItems] = useState<OrderItem[]>([]);
  const [selectedProdId, setSelectedProdId] = useState('');
  const [customName, setCustomName] = useState('');
  const [customPrice, setCustomPrice] = useState('');

  useEffect(() => {
    if (order) {
      setItems(order.items.map((it) => ({ ...it })));
      setSelectedProdId(products[0]?.id || '');
      setCustomName('');
      setCustomPrice('');
    }
  }, [order, products]);

  if (!order) return null;

  const financials = calculateOrderFinancials(items, settings.decimals);

  const changeQty = (idx: number, delta: number) => {
    setItems((prev) =>
      prev
        .map((it, i) => {
          if (i !== idx) return it;
          const nextQty = it.quantity + delta;
          if (nextQty <= 0) return null;
          return {
            ...it,
            quantity: nextQty,
            lineTotal: roundMoney(it.unitPrice * nextQty, settings.decimals),
            lineCost: roundMoney(it.unitCost * nextQty, settings.decimals),
          };
        })
        .filter(Boolean) as OrderItem[],
    );
  };

  const removeItem = (idx: number) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const addMenuProduct = () => {
    const prod = products.find((p) => p.id === selectedProdId);
    if (!prod) return;
    setItems((prev) => {
      const existingIdx = prev.findIndex((i) => i.productId === prod.id);
      if (existingIdx >= 0) {
        return prev.map((it, i) => {
          if (i !== existingIdx) return it;
          const nextQty = it.quantity + 1;
          return {
            ...it,
            quantity: nextQty,
            lineTotal: roundMoney(it.unitPrice * nextQty, settings.decimals),
            lineCost: roundMoney(it.unitCost * nextQty, settings.decimals),
          };
        });
      }
      return [
        ...prev,
        {
          productId: prod.id,
          name: prod.name,
          nameEn: prod.nameEn,
          unitPrice: prod.price,
          unitCost: prod.cost,
          quantity: 1,
          lineTotal: roundMoney(prod.price, settings.decimals),
          lineCost: roundMoney(prod.cost, settings.decimals),
        },
      ];
    });
  };

  const addCustomAddon = () => {
    const label = customName.trim();
    const price = parseFloat(customPrice);
    if (!label || !Number.isFinite(price) || price <= 0) return;
    setItems((prev) => [
      ...prev,
      {
        productId: `custom-${Date.now()}`,
        name: label,
        nameEn: label,
        unitPrice: roundMoney(price, settings.decimals),
        unitCost: 0,
        quantity: 1,
        lineTotal: roundMoney(price, settings.decimals),
        lineCost: 0,
      },
    ]);
    setCustomName('');
    setCustomPrice('');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 font-display">
              {en ? `Edit Order #${order.orderNumber}` : `تعديل / إضافة على طلب #${order.orderNumber}`}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {order.targetLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={en ? 'Close' : 'إغلاق'}
            className="w-9 h-9 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Current Items */}
          <div className="space-y-2">
            <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
              {en ? 'Order Items' : 'أصناف الطلب الحالية'}
            </h3>
            {items.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400 py-3 text-center bg-slate-50 dark:bg-slate-800/50 rounded-xl">
                {en ? 'No items in order.' : 'لا توجد أصناف في الفاتورة.'}
              </p>
            ) : (
              items.map((it, idx) => (
                <div
                  key={`${it.productId}-${idx}`}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                      {en ? it.nameEn : it.name}
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {formatMoney(it.lineTotal, settings.currency, settings.decimals)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => changeQty(idx, -1)}
                      className="w-7 h-7 rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 flex items-center justify-center cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="w-7 text-center text-sm font-bold tabular-nums">{it.quantity}</span>
                    <button
                      type="button"
                      onClick={() => changeQty(idx, 1)}
                      className="w-7 h-7 rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeItem(idx)}
                      className="w-7 h-7 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Add Menu Item */}
          <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
              {en ? 'Add from Menu' : 'إضافة صنف من القائمة'}
            </h3>
            <div className="flex gap-2">
              <select
                value={selectedProdId}
                onChange={(e) => setSelectedProdId(e.target.value)}
                className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {en ? p.nameEn : p.name} ({p.price.toFixed(settings.decimals)})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={addMenuProduct}
                className="px-4 py-2 rounded-xl theme-accent-bg text-sm font-bold whitespace-nowrap cursor-pointer"
              >
                {en ? 'Add' : 'إضافة'}
              </button>
            </div>
          </div>

          {/* Add Custom Freeform Add-on */}
          <div className="space-y-2 pt-3 border-t border-slate-200 dark:border-slate-800">
            <h3 className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wide">
              {en ? 'Custom Add-on' : 'إضافة مبلغ / صنف خاص'}
            </h3>
            <div className="flex gap-2">
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder={en ? 'e.g. Extra bread' : 'مثال: خبز إضافي'}
                className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100"
              />
              <input
                type="number"
                step="0.005"
                min="0"
                value={customPrice}
                onChange={(e) => setCustomPrice(e.target.value)}
                placeholder="0.100"
                className="w-24 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-slate-100 tabular-nums"
              />
              <button
                type="button"
                onClick={addCustomAddon}
                className="px-3 py-2 rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-sm font-bold whitespace-nowrap cursor-pointer"
              >
                +
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 space-y-3">
          <div className="flex items-center justify-between text-sm font-bold">
            <span className="text-slate-600 dark:text-slate-300">{en ? 'New Total' : 'الإجمالي الجديد'}</span>
            <span className="text-lg text-slate-900 dark:text-white tabular-nums">
              {formatMoney(financials.total, settings.currency, settings.decimals)}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={items.length === 0}
              onClick={() => updateOrderItems(order.id, items, false)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-sm font-bold disabled:opacity-40 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {en ? 'Save Only' : 'حفظ فقط'}
            </button>
            <button
              type="button"
              disabled={items.length === 0}
              onClick={() => updateOrderItems(order.id, items, true)}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl theme-accent-bg text-sm font-bold disabled:opacity-40 cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              {en ? 'Save & Print' : 'حفظ وطباعة'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
