import React, { useEffect, useMemo, useState } from 'react';
import {
  Plus,
  Minus,
  Trash2,
  Car,
  Utensils,
  Package,
  Truck,
  CheckCircle2,
  MessageSquareText,
  ShoppingBag,
  Search,
  X,
  Banknote,
  CreditCard,
  Landmark,
  User,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { Order, OrderItem, OrderType, PAYMENT_METHOD_LABELS, PaymentMethod, Product } from '../types/pos';
import { DishMedia } from './DishMedia';
import { formatMoney, roundMoney } from '../utils/posLogic';

export const KioskView: React.FC = () => {
  const { language, categories, products, settings, placeOrder, isAdminUnlocked } = useStore();
  const en = language === 'en';

  const availableOrderTypes = useMemo(() => {
    const list: { id: OrderType; ar: string; en: string; Icon: React.FC<{ className?: string }> }[] = [
      { id: 'dine_in', ar: 'طاولة', en: 'Table', Icon: Utensils },
      { id: 'car', ar: 'سيارة', en: 'Car', Icon: Car },
    ];
    if (settings.enableTakeaway) {
      list.push({ id: 'takeaway', ar: 'سفري', en: 'Takeaway', Icon: Package });
    }
    if (settings.enableDelivery) {
      list.push({ id: 'delivery', ar: 'توصيل', en: 'Delivery', Icon: Truck });
    }
    return list;
  }, [settings.enableTakeaway, settings.enableDelivery]);

  const [activeCategory, setActiveCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [sheetOpen, setSheetOpen] = useState(false);
  const [orderType, setOrderType] = useState<OrderType>('dine_in');
  const [tableNumber, setTableNumber] = useState('');
  const [carCode, setCarCode] = useState('');
  const [carNumber, setCarNumber] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [orderNote, setOrderNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [nameError, setNameError] = useState(false);
  const [completedOrder, setCompletedOrder] = useState<Order | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const customerNameMode = settings.customerNameKiosk || 'optional';

  useEffect(() => {
    if (!availableOrderTypes.some((t) => t.id === orderType)) {
      setOrderType('dine_in');
    }
  }, [availableOrderTypes, orderType]);

  useEffect(() => {
    if (activeCategory !== 'all' && !categories.some((c) => c.id === activeCategory)) {
      setActiveCategory('all');
    }
  }, [categories, activeCategory]);

  useEffect(() => {
    if (!sheetOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSheetOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sheetOpen]);

  const visibleProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (!p.available) return false;
      if (activeCategory !== 'all' && p.category !== activeCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.nameEn.toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q)
      );
    });
  }, [products, activeCategory, searchQuery]);

  const cartItems = useMemo<OrderItem[]>(() => {
    return Object.entries(cart)
      .filter(([, q]) => q > 0)
      .map(([id, qty]) => {
        const p = products.find((x) => x.id === id);
        if (!p) return null;
        return {
          productId: p.id,
          name: p.name,
          nameEn: p.nameEn,
          unitPrice: p.price,
          unitCost: p.cost,
          quantity: qty,
          lineTotal: roundMoney(p.price * qty, settings.decimals),
          lineCost: roundMoney(p.cost * qty, settings.decimals),
        };
      })
      .filter(Boolean) as OrderItem[];
  }, [cart, products, settings.decimals]);

  const cartCount = useMemo(
    () => cartItems.reduce((s, i) => s + i.quantity, 0),
    [cartItems],
  );

  const total = useMemo(
    () => roundMoney(cartItems.reduce((s, i) => s + i.lineTotal, 0), settings.decimals),
    [cartItems, settings.decimals],
  );

  const updateQty = (product: Product, delta: number) => {
    setCart((prev) => {
      const next = Math.max(0, (prev[product.id] || 0) + delta);
      if (next === 0) {
        const copy = { ...prev };
        delete copy[product.id];
        return copy;
      }
      return { ...prev, [product.id]: next };
    });
  };

  const handleConfirm = async () => {
    if (cartItems.length === 0) return;
    if (customerNameMode === 'required' && !customerName.trim()) {
      setNameError(true);
      return;
    }
    setNameError(false);
    setSubmitting(true);
    try {
      const created = await placeOrder({
        source: 'kiosk',
        orderType,
        tableNumber: orderType === 'dine_in' ? tableNumber.trim() || undefined : undefined,
        carCode: orderType === 'car' ? carCode.trim().toUpperCase() || undefined : undefined,
        carNumber: orderType === 'car' ? carNumber.trim() || undefined : undefined,
        deliveryAddress: orderType === 'delivery' ? deliveryAddress.trim() || undefined : undefined,
        customerName:
          customerNameMode !== 'hidden' && customerName.trim()
            ? customerName.trim()
            : undefined,
        kitchenNote: orderNote.trim() || undefined,
        items: cartItems,
        paid: false,
        paymentMethod: settings.enablePaymentMethodSelection ? paymentMethod : 'cash',
      });
      setCompletedOrder(created);
      setCart({});
      setTableNumber('');
      setCarCode('');
      setCarNumber('');
      setDeliveryAddress('');
      setCustomerName('');
      setOrderNote('');
      setPaymentMethod('cash');
      setSheetOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  // Shared Cart & Checkout content used in both Desktop pinned sidebar AND Tablet/Phone slide-up sheet
  const renderOrderPanel = (onCloseSheet?: () => void) => (
    <div className="flex flex-col h-full min-h-0">
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 space-y-3 shrink-0">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <h2 className="text-base sm:text-lg font-bold font-display text-slate-900 dark:text-white truncate">
              {en ? 'iPad Self-Order' : 'طلب الآيباد السريع'}
            </h2>
            {cartCount > 0 && (
              <span className="px-2 py-0.5 rounded-lg theme-accent-bg text-xs font-extrabold tabular-nums">
                {cartCount}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {cartItems.length > 0 && (
              <button
                type="button"
                onClick={() => setCart({})}
                className="text-xs font-bold text-rose-600 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {en ? 'Clear' : 'مسح'}
              </button>
            )}
            {onCloseSheet && (
              <button
                type="button"
                onClick={onCloseSheet}
                aria-label={en ? 'Close order sheet' : 'إغلاق السلة'}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        <div
          className={`grid gap-1.5 ${
            availableOrderTypes.length === 2
              ? 'grid-cols-2'
              : availableOrderTypes.length === 3
                ? 'grid-cols-3'
                : 'grid-cols-2 sm:grid-cols-4 lg:grid-cols-2'
          }`}
        >
          {availableOrderTypes.map(({ id, ar, en: enLbl, Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setOrderType(id)}
              className={`flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                orderType === id
                  ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span>{en ? enLbl : ar}</span>
            </button>
          ))}
        </div>

        {orderType === 'dine_in' && (
          <input
            type="text"
            value={tableNumber}
            onChange={(e) => setTableNumber(e.target.value)}
            placeholder={en ? 'Table # (optional)' : 'رقم الطاولة (اختياري)'}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
        )}

        {orderType === 'car' && (
          <div className="grid grid-cols-3 gap-2">
            <input
              type="text"
              maxLength={4}
              value={carCode}
              onChange={(e) => setCarCode(e.target.value.toUpperCase())}
              placeholder={en ? 'Code' : 'الرمز'}
              className="px-2 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-center font-bold uppercase ltr-num"
            />
            <input
              type="text"
              value={carNumber}
              onChange={(e) => setCarNumber(e.target.value)}
              placeholder={en ? 'Plate # (opt)' : 'رقم اللوحة (اختياري)'}
              className="col-span-2 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-bold ltr-num"
            />
          </div>
        )}

        {orderType === 'delivery' && (
          <input
            type="text"
            value={deliveryAddress}
            onChange={(e) => setDeliveryAddress(e.target.value)}
            placeholder={en ? 'Delivery address / area' : 'عنوان التوصيل / المنطقة'}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
        )}

        {customerNameMode !== 'hidden' && (
          <div className="space-y-1">
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
              <input
                type="text"
                data-testid="kiosk-customer-name"
                maxLength={80}
                value={customerName}
                onChange={(e) => {
                  setCustomerName(e.target.value);
                  if (nameError && e.target.value.trim()) setNameError(false);
                }}
                placeholder={
                  en
                    ? `Customer name${customerNameMode === 'required' ? ' *' : ' (optional)'}`
                    : `اسم الشخص${customerNameMode === 'required' ? ' *' : ' (اختياري)'}`
                }
                className={`w-full ps-9 pe-3 py-2 rounded-xl border bg-white dark:bg-slate-800 text-sm ${
                  nameError
                    ? 'border-rose-500 ring-1 ring-rose-500/40'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              />
            </div>
            {nameError && (
              <p className="text-[11px] font-bold text-rose-600">
                {en ? 'Please enter customer name.' : 'يرجى إدخال اسم الشخص لإتمام الطلب.'}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Scrollable Items List */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4 space-y-2.5">
        {cartItems.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-8 text-slate-400">
            <Package className="w-10 h-10 mb-2 opacity-50" />
            <p className="text-sm font-medium">
              {en ? 'Tap any item to start your order' : 'اضغط على أي صنف للبدء في الطلب'}
            </p>
          </div>
        ) : (
          cartItems.map((it) => {
            const prod = products.find((p) => p.id === it.productId);
            return (
              <div
                key={it.productId}
                className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                    {en ? it.nameEn : it.name}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums ltr-num">
                    {formatMoney(it.lineTotal, settings.currency, settings.decimals)}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => prod && updateQty(prod, -1)}
                    aria-label={en ? 'Decrease quantity' : 'إنقاص الكمية'}
                    className="w-8 h-8 rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 flex items-center justify-center cursor-pointer"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-6 text-center text-sm font-extrabold tabular-nums">
                    {it.quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => prod && updateQty(prod, 1)}
                    aria-label={en ? 'Increase quantity' : 'زيادة الكمية'}
                    className="w-8 h-8 rounded-lg theme-accent-bg flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Pinned Footer: Notes + Total + Confirm Order */}
      <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3 bg-slate-50 dark:bg-slate-900 shrink-0">
        <div className="space-y-1.5">
          <label className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
            <MessageSquareText className="w-3.5 h-3.5 text-amber-600" />
            <span>{en ? 'Order Notes (optional)' : 'ملاحظات الطلب (اختياري)'}</span>
          </label>
          <textarea
            rows={2}
            maxLength={300}
            value={orderNote}
            onChange={(e) => setOrderNote(e.target.value)}
            placeholder={
              en
                ? 'e.g. extra cheese, no sugar, less spicy...'
                : 'مثال: إضافة جبن، بدون سكر، أقل حرارة...'
            }
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 resize-none focus:outline-none focus:ring-2 focus:ring-amber-500/40"
          />
        </div>

        {settings.enablePaymentMethodSelection && (
          <div data-testid="kiosk-payment-methods" className="space-y-1.5">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-bold text-slate-700 dark:text-slate-200">
                {en ? 'Payment Method' : 'طريقة الدفع'}
              </span>
              <span className="font-semibold text-amber-700 dark:text-amber-400">
                {settings.paymentTiming === 'before'
                  ? en
                    ? 'Pay before'
                    : 'الدفع قبل'
                  : en
                    ? 'Pay after'
                    : 'الدفع بعد'}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'cash' as const, Icon: Banknote },
                  { id: 'card' as const, Icon: CreditCard },
                  { id: 'transfer' as const, Icon: Landmark },
                ] as const
              ).map(({ id, Icon }) => {
                const active = paymentMethod === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setPaymentMethod(id)}
                    className={`flex items-center justify-center gap-1 py-2 px-1.5 rounded-xl border text-[11px] font-bold transition-colors cursor-pointer ${
                      active
                        ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                        : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">
                      {en ? PAYMENT_METHOD_LABELS[id].en : PAYMENT_METHOD_LABELS[id].ar}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex items-center justify-between font-extrabold text-lg">
          <span>{en ? 'Total' : 'الإجمالي'}</span>
          <span className="tabular-nums ltr-num">
            {formatMoney(total, settings.currency, settings.decimals)}
          </span>
        </div>

        <button
          type="button"
          disabled={cartItems.length === 0 || submitting}
          onClick={handleConfirm}
          className="w-full py-3.5 rounded-2xl theme-accent-bg font-extrabold text-base hover:opacity-90 disabled:opacity-40 cursor-pointer"
        >
          {submitting
            ? en
              ? 'Confirming...'
              : 'جاري تأكيد الطلب...'
            : en
              ? 'Confirm Order'
              : 'تأكيد الطلب'}
        </button>
      </div>
    </div>
  );

  if (completedOrder) {
    return (
      <div className="min-h-[calc(100vh-4rem)] flex items-center justify-center p-6">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl shadow-xl p-8 sm:p-10 max-w-md w-full text-center space-y-5">
          <div className="w-16 h-16 mx-auto rounded-full bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
            <CheckCircle2 className="w-10 h-10" />
          </div>
          <h1 className="text-2xl font-bold font-display text-slate-900 dark:text-white">
            {en ? 'Order Received Successfully!' : 'تم استلام طلبك بنجاح!'}
          </h1>
          <div className="bg-slate-50 dark:bg-slate-800 rounded-2xl py-6 px-4">
            <div className="text-xs font-bold text-slate-500 dark:text-slate-400 uppercase">
              {en ? 'Order Number' : 'رقم الطلب'}
            </div>
            <div className="text-5xl font-extrabold text-slate-900 dark:text-white ltr-num mt-1">
              #{completedOrder.orderNumber}
            </div>
            <div className="text-sm font-bold text-amber-700 dark:text-amber-400 mt-2 tabular-nums ltr-num">
              {formatMoney(completedOrder.total, settings.currency, settings.decimals)}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setCompletedOrder(null)}
            className="w-full py-3.5 rounded-2xl theme-accent-bg text-sm font-bold cursor-pointer"
          >
            {en ? 'New Order' : 'طلب جديد'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`max-w-[1440px] mx-auto px-3 sm:px-4 lg:h-[calc(100vh-4rem)] lg:overflow-hidden grid grid-cols-1 lg:grid-cols-12 gap-4 ${
        isAdminUnlocked ? 'pb-40 lg:pb-4' : 'pb-28 lg:pb-4'
      }`}
    >
      {/* Left/Main: Sticky Categories + Search + Independently Scrollable Product Grid */}
      <div className="lg:col-span-8 flex flex-col min-h-0">
        {/* Sticky Top Toolbar (categories + search always reachable with 20–50+ items) */}
        <div className="sticky top-16 lg:static z-20 -mx-3 px-3 sm:-mx-4 sm:px-4 lg:mx-0 lg:px-0 py-3 bg-[var(--bg-color,#f6f7f8)]/95 dark:bg-slate-950/95 backdrop-blur-sm border-b border-slate-200/70 dark:border-slate-800/70 lg:border-b-0 space-y-2.5 shrink-0">
          <div className="flex flex-col xl:flex-row gap-2 xl:items-center justify-between">
            <div className="relative w-full xl:w-56 xl:order-2 shrink-0">
              <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={en ? 'Search items...' : 'ابحث عن صنف...'}
                className="w-full ps-9 pe-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs sm:text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
              />
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar pb-0.5 xl:order-1 min-w-0">
              <button
                type="button"
                onClick={() => setActiveCategory('all')}
                className={`px-4 py-2 sm:py-2.5 rounded-2xl text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  activeCategory === 'all'
                    ? 'theme-accent-bg shadow-sm'
                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
                }`}
              >
                {en ? 'All' : 'الكل'}
              </button>
              {categories.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setActiveCategory(c.id)}
                  className={`px-4 py-2 sm:py-2.5 rounded-2xl text-xs sm:text-sm font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    activeCategory === c.id
                      ? 'theme-accent-bg shadow-sm'
                      : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  {en ? c.en : c.ar}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Scrollable Products Grid */}
        <div className="flex-1 min-h-0 lg:overflow-y-auto pt-3 lg:pe-1 lg:pb-4">
          {visibleProducts.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center">
              <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                {en ? 'No matching items found.' : 'لا توجد أصناف مطابقة للبحث.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-3 gap-2.5 sm:gap-3.5">
              {visibleProducts.map((p) => {
                const qty = cart[p.id] || 0;
                return (
                  <div
                    key={p.id}
                    onClick={() => updateQty(p, 1)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        updateQty(p, 1);
                      }
                    }}
                    className={`relative bg-white dark:bg-slate-900 rounded-2xl border-2 overflow-hidden flex flex-col cursor-pointer select-none transition-all ${
                      qty > 0
                        ? 'border-amber-500 shadow-md'
                        : 'border-slate-200 dark:border-slate-800 hover:border-amber-400'
                    }`}
                  >
                    <div className="aspect-[4/3] w-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <DishMedia
                        src={p.imageUrl}
                        alt={en ? p.nameEn : p.name}
                        category={p.category}
                        sku={p.sku}
                      />
                    </div>
                    {qty > 0 && (
                      <div className="absolute top-2 end-2 min-w-[28px] h-7 px-1.5 rounded-full theme-accent-bg font-extrabold text-xs sm:text-sm flex items-center justify-center shadow-md tabular-nums">
                        {qty}
                      </div>
                    )}
                    <div className="p-2.5 sm:p-3.5 flex-1 flex flex-col justify-between gap-1.5">
                      <div className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white leading-snug line-clamp-2">
                        {en ? p.nameEn : p.name}
                      </div>
                      <div className="text-xs sm:text-base font-extrabold text-amber-700 dark:text-amber-400 tabular-nums ltr-num">
                        {formatMoney(p.price, settings.currency, settings.decimals)}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Desktop / iPad Landscape (lg+): Always-Pinned Right Sidebar (Never scrolls away) */}
      <aside className="hidden lg:flex lg:col-span-4 my-3 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden flex-col min-h-0">
        {renderOrderPanel()}
      </aside>

      {/* iPad Portrait & Phone (< lg): Always-Visible Floating Checkout Bar — ZERO scrolling past 50 items! */}
      <div
        className={`lg:hidden fixed inset-x-3 sm:inset-x-4 z-30 flex justify-center pointer-events-none ${
          isAdminUnlocked ? 'bottom-[74px]' : 'bottom-4'
        }`}
      >
        <button
          type="button"
          onClick={() => setSheetOpen(true)}
          className="pointer-events-auto w-full max-w-xl theme-nav text-white rounded-2xl px-4 sm:px-5 py-3.5 shadow-2xl border border-white/15 flex items-center justify-between gap-3 hover:opacity-95 transition-opacity cursor-pointer"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl theme-accent-bg flex items-center justify-center font-extrabold text-sm tabular-nums shrink-0">
              {cartCount}
            </div>
            <div className="text-start min-w-0">
              <div className="text-sm font-bold font-display truncate">
                {cartCount > 0
                  ? en
                    ? 'Review & Confirm Order'
                    : 'مراجعة وتأكيد الطلب'
                  : en
                    ? 'Open Order Summary'
                    : 'السلة وإتمام الطلب'}
              </div>
              <div className="text-[11px] text-white/70 truncate">
                {cartCount > 0
                  ? en
                    ? 'Tap to add notes or confirm instantly'
                    : 'اضغط لإضافة ملاحظات أو تأكيد الطلب فوراً'
                  : en
                    ? 'Tap items above to add to order'
                    : 'اضغط على أي صنف للإضافة للطلب'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <span className="text-sm sm:text-base font-extrabold tabular-nums ltr-num">
              {formatMoney(total, settings.currency, settings.decimals)}
            </span>
            <ShoppingBag className="w-4 h-4 text-amber-400" />
          </div>
        </button>
      </div>

      {/* iPad Portrait & Phone Slide-Up Order Sheet / Modal */}
      {sheetOpen && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => setSheetOpen(false)}
          className="lg:hidden fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full sm:max-w-lg h-[86vh] sm:h-[80vh] flex flex-col overflow-hidden"
          >
            {renderOrderPanel(() => setSheetOpen(false))}
          </div>
        </div>
      )}
    </div>
  );
};
