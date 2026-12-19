import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Minus,
  ShoppingBag,
  Car,
  Utensils,
  Package,
  Truck,
  X,
  CheckCircle2,
  Phone,
  MapPin,
  Banknote,
  CreditCard,
  Landmark,
  User,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { Order, OrderItem, OrderType, PAYMENT_METHOD_LABELS, PaymentMethod, Product } from '../types/pos';
import { DishMedia } from './DishMedia';
import { SOCIAL_PLATFORMS, SocialBrandIcon } from './SocialIcons';
import { DEFAULT_SOCIAL_LINKS } from '../data/seedCatalog';
import { formatPhoneWithCountryCode, getDialCodeForCurrency } from '../data/currencies';
import { formatMoney, normalizeSocialUrl, roundMoney } from '../utils/posLogic';

interface StorefrontViewProps {
  initialTable?: string;
}

export const StorefrontView: React.FC<StorefrontViewProps> = ({ initialTable = '' }) => {
  const { language, categories, products, settings, placeOrder, isAdminUnlocked } = useStore();
  const en = language === 'en';

  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [checkoutOpen, setCheckoutOpen] = useState(false);

  const [orderType, setOrderType] = useState<OrderType>(initialTable ? 'dine_in' : 'dine_in');
  const [tableNumber, setTableNumber] = useState(initialTable);
  const [carCode, setCarCode] = useState('');
  const [carNumber, setCarNumber] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);

  const customerNameMode = settings.customerNameStorefront || 'optional';

  const activeDialCode = useMemo(
    () => getDialCodeForCurrency(settings.currency),
    [settings.currency],
  );

  const availableOrderTypes = useMemo(() => {
    const list: { id: OrderType; ar: string; en: string; Icon: React.FC<{ className?: string }> }[] = [
      { id: 'dine_in', ar: 'داخل المحل', en: 'In-Store', Icon: Utensils },
      { id: 'car', ar: 'طلب سيارة', en: 'Car Order', Icon: Car },
    ];
    if (settings.enableTakeaway) {
      list.push({ id: 'takeaway', ar: 'سفري', en: 'Takeaway', Icon: Package });
    }
    if (settings.enableDelivery) {
      list.push({ id: 'delivery', ar: 'توصيل', en: 'Delivery', Icon: Truck });
    }
    return list;
  }, [settings.enableTakeaway, settings.enableDelivery]);

  useEffect(() => {
    if (!availableOrderTypes.some((t) => t.id === orderType)) {
      setOrderType('dine_in');
    }
  }, [availableOrderTypes, orderType]);

  useEffect(() => {
    if (selectedCategory !== 'all' && !categories.some((c) => c.id === selectedCategory)) {
      setSelectedCategory('all');
    }
  }, [categories, selectedCategory]);

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory !== 'all' && p.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.nameEn.toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q)
      );
    });
  }, [products, selectedCategory, searchQuery]);

  const cartItems = useMemo<OrderItem[]>(() => {
    return Object.entries(cart)
      .filter(([, qty]) => qty > 0)
      .map(([productId, qty]) => {
        const prod = products.find((p) => p.id === productId);
        if (!prod) return null;
        return {
          productId: prod.id,
          name: prod.name,
          nameEn: prod.nameEn,
          unitPrice: prod.price,
          unitCost: prod.cost,
          quantity: qty,
          lineTotal: roundMoney(prod.price * qty, settings.decimals),
          lineCost: roundMoney(prod.cost * qty, settings.decimals),
        };
      })
      .filter(Boolean) as OrderItem[];
  }, [cart, products, settings.decimals]);

  const cartCount = useMemo(
    () => cartItems.reduce((sum, it) => sum + it.quantity, 0),
    [cartItems],
  );
  const cartTotal = useMemo(
    () => roundMoney(cartItems.reduce((sum, it) => sum + it.lineTotal, 0), settings.decimals),
    [cartItems, settings.decimals],
  );

  const activeSocialLinks = useMemo(() => {
    const links = settings.socialLinks || DEFAULT_SOCIAL_LINKS;
    return SOCIAL_PLATFORMS.map((platform) => {
      const entry = links[platform.id];
      if (!entry?.enabled) return null;
      const href = normalizeSocialUrl(platform.id, entry.url);
      if (!href) return null;
      return { ...platform, href };
    }).filter(Boolean) as Array<(typeof SOCIAL_PLATFORMS)[number] & { href: string }>;
  }, [settings.socialLinks]);

  const updateQty = (product: Product, delta: number) => {
    if (!product.available && delta > 0) return;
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

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cartItems.length === 0) return;
    setFormError(null);

    if (orderType === 'dine_in' && !tableNumber.trim()) {
      setFormError(en ? 'Please enter your table number.' : 'يرجى إدخال رقم الطاولة.');
      return;
    }
    if (orderType === 'car' && (!carCode.trim() || !carNumber.trim())) {
      setFormError(en ? 'Please enter car plate code and number.' : 'يرجى إدخال رمز ورقم لوحة السيارة.');
      return;
    }
    if (orderType === 'delivery' && !deliveryAddress.trim()) {
      setFormError(en ? 'Please enter your delivery address.' : 'يرجى إدخال عنوان التوصيل أو المنطقة.');
      return;
    }
    if (customerNameMode === 'required' && !customerName.trim()) {
      setFormError(en ? 'Please enter your name.' : 'يرجى إدخال الاسم.');
      return;
    }
    if (!customerPhone.trim()) {
      setFormError(en ? 'Please enter your phone number.' : 'يرجى إدخال رقم الهاتف.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await placeOrder({
        source: 'storefront',
        orderType,
        tableNumber: orderType === 'dine_in' ? tableNumber.trim() : undefined,
        carCode: orderType === 'car' ? carCode.trim().toUpperCase() : undefined,
        carNumber: orderType === 'car' ? carNumber.trim() : undefined,
        deliveryAddress: orderType === 'delivery' ? deliveryAddress.trim() : undefined,
        customerName:
          customerNameMode !== 'hidden' && customerName.trim()
            ? customerName.trim()
            : undefined,
        customerPhone: formatPhoneWithCountryCode(customerPhone.trim(), settings.currency),
        items: cartItems,
        paid: false,
        paymentMethod: settings.enablePaymentMethodSelection ? paymentMethod : 'cash',
      });
      setConfirmedOrder(created);
      setCart({});
      setDeliveryAddress('');
      setCustomerName('');
      setPaymentMethod('cash');
      setCheckoutOpen(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-5 pb-36 lg:pb-24 space-y-4 sm:space-y-6">
      {/* Text-only Welcome Banner (toggleable from Settings, no image or badge) */}
      {settings.showWelcome ? (
        <section className="theme-welcome rounded-2xl overflow-hidden shadow-sm border border-black/10 p-4 sm:p-7 flex flex-col justify-center gap-1.5 sm:gap-2">
          <h1 className="text-lg sm:text-2xl font-bold font-display theme-welcome-title leading-tight">
            {en ? settings.welcomeTitleEn : settings.welcomeTitleAr}
          </h1>
          <p className="text-xs sm:text-base theme-welcome-sub max-w-3xl leading-relaxed">
            {en ? settings.welcomeSubEn : settings.welcomeSubAr}
          </p>
          {initialTable && (
            <div className="mt-1 inline-flex items-center gap-2 self-start px-3 py-1.5 rounded-lg bg-white/15 text-white text-xs font-bold">
              <Utensils className="w-3.5 h-3.5" />
              <span>
                {en ? `Ordering for Table ${initialTable}` : `أنت تطلب الآن من طاولة ${initialTable}`}
              </span>
            </div>
          )}
          {activeSocialLinks.length > 0 && (
            <div
              aria-label={en ? 'Social Media Links' : 'روابط التواصل الاجتماعي'}
              className="mt-1.5 pt-2 border-t border-white/10 flex flex-wrap items-center gap-1.5"
            >
              {activeSocialLinks.map((item) => {
                const isMail = item.id === 'email';
                return (
                  <a
                    key={item.id}
                    href={item.href}
                    target={isMail ? undefined : '_blank'}
                    rel={isMail ? undefined : 'noopener noreferrer'}
                    aria-label={en ? item.labelEn : item.labelAr}
                    title={en ? item.labelEn : item.labelAr}
                    className="w-8 h-8 rounded-lg theme-welcome-sub bg-white/10 border border-current/20 inline-flex items-center justify-center hover:bg-white/20 active:scale-95 transition-all"
                  >
                    <SocialBrandIcon platform={item.id} className="w-4 h-4" />
                  </a>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        initialTable && (
          <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl theme-nav text-white text-xs font-bold shadow-sm">
            <Utensils className="w-3.5 h-3.5 text-amber-400" />
            <span>
              {en ? `Ordering for Table ${initialTable}` : `أنت تطلب الآن من طاولة ${initialTable}`}
            </span>
          </div>
        )
      )}

      {/* Search & Categories Toolbar */}
      <div className="flex flex-col md:flex-row gap-2.5 sm:gap-3 items-stretch md:items-center justify-between">
        <div className="flex items-center gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar pb-1 -mx-0.5 px-0.5">
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              selectedCategory === 'all'
                ? 'theme-accent-bg shadow-sm'
                : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {en ? 'All Items' : 'جميع الأصناف'}
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => setSelectedCategory(cat.id)}
              className={`px-3.5 sm:px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                selectedCategory === cat.id
                  ? 'theme-accent-bg shadow-sm'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              {en ? cat.en : cat.ar}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72 shrink-0">
          <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={en ? 'Search menu...' : 'ابحث في القائمة...'}
            className="w-full ps-9 pe-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
          />
        </div>
      </div>

      {/* Product Grid / Horizontal Cards (selectable in Settings) */}
      {filteredProducts.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center">
          <p className="text-slate-500 dark:text-slate-400 font-medium">
            {en ? 'No matching items found.' : 'لا توجد أصناف مطابقة للبحث.'}
          </p>
        </div>
      ) : settings.productLayout === 'horizontal' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 sm:gap-4">
          {filteredProducts.map((product) => {
            const qty = cart[product.id] || 0;
            return (
              <article
                key={product.id}
                className={`bg-white dark:bg-slate-900 rounded-2xl border p-3 sm:p-3.5 flex items-center gap-3 sm:gap-3.5 transition-all hover:shadow-md ${
                  qty > 0
                    ? 'border-amber-400 ring-1 ring-amber-400/40 shadow-sm'
                    : 'border-slate-200/90 dark:border-slate-800 hover:border-amber-300 dark:hover:border-amber-700'
                } ${!product.available ? 'opacity-65' : ''}`}
              >
                {/* Thumbnail (Start side: right in RTL, left in LTR) */}
                <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0">
                  <DishMedia
                    src={product.imageUrl}
                    alt={en ? product.nameEn : product.name}
                    category={product.category}
                    sku={product.sku}
                    compact
                  />
                  {!product.available && (
                    <div className="absolute inset-0 bg-slate-950/60 flex items-center justify-center p-1 text-center">
                      <span className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[10px] font-bold">
                        {en ? 'Sold Out' : 'نفذ'}
                      </span>
                    </div>
                  )}
                </div>

                {/* Details + Price + Add Button */}
                <div className="flex-1 min-w-0 self-stretch flex flex-col justify-between py-0.5">
                  <div className="min-w-0">
                    <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100 font-display leading-snug truncate">
                      {en ? product.nameEn : product.name}
                    </h2>
                    <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                      {en ? product.name : product.nameEn || product.description || ''}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2">
                    <span className="text-sm sm:text-base font-extrabold text-amber-700 dark:text-amber-400 tabular-nums ltr-num whitespace-nowrap">
                      {formatMoney(product.price, settings.currency, settings.decimals)}
                    </span>

                    {qty === 0 ? (
                      <button
                        type="button"
                        disabled={!product.available}
                        onClick={() => updateQty(product, 1)}
                        className="inline-flex items-center gap-1 px-3.5 py-1.5 sm:py-2 rounded-xl theme-accent-bg text-xs font-bold whitespace-nowrap shrink-0 hover:opacity-90 disabled:opacity-40 transition-opacity cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{en ? 'Add' : 'أضف'}</span>
                      </button>
                    ) : (
                      <div className="inline-flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 sm:p-1 rounded-xl shrink-0">
                        <button
                          type="button"
                          onClick={() => updateQty(product, -1)}
                          aria-label={en ? 'Decrease quantity' : 'إنقاص الكمية'}
                          className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-white dark:bg-slate-700 text-slate-900 dark:text-white flex items-center justify-center shadow-sm cursor-pointer"
                        >
                          <Minus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                        </button>
                        <span className="w-5 sm:w-6 text-center text-xs sm:text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                          {qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQty(product, 1)}
                          aria-label={en ? 'Increase quantity' : 'زيادة الكمية'}
                          className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg theme-accent-bg flex items-center justify-center shadow-sm cursor-pointer"
                        >
                          <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 sm:gap-4">
          {filteredProducts.map((product) => {
            const qty = cart[product.id] || 0;
            return (
              <article
                key={product.id}
                className={`bg-white dark:bg-slate-900 rounded-2xl border overflow-hidden flex flex-col transition-all hover:shadow-md ${
                  qty > 0
                    ? 'border-amber-400 ring-1 ring-amber-400/40 shadow-sm'
                    : 'border-slate-200 dark:border-slate-800'
                } ${!product.available ? 'opacity-65' : ''}`}
              >
                <div className="relative aspect-[4/3] sm:aspect-[16/10] w-full overflow-hidden bg-slate-100 dark:bg-slate-800">
                  <DishMedia
                    src={product.imageUrl}
                    alt={en ? product.nameEn : product.name}
                    category={product.category}
                    sku={product.sku}
                  />
                  {!product.available && (
                    <div className="absolute inset-0 bg-slate-950/55 flex items-center justify-center">
                      <span className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] sm:text-xs font-bold">
                        {en ? 'Sold Out' : 'نفذت الكمية'}
                      </span>
                    </div>
                  )}
                </div>

                <div className="p-2.5 sm:p-4 flex-1 flex flex-col justify-between gap-2 sm:gap-3">
                  <div className="min-w-0">
                    <h2 className="text-[13px] sm:text-base font-bold text-slate-900 dark:text-slate-100 font-display leading-snug line-clamp-1 sm:line-clamp-2">
                      {en ? product.nameEn : product.name}
                    </h2>
                    <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 mt-0.5 sm:mt-1 line-clamp-1 sm:line-clamp-2">
                      {en ? product.name : product.description || product.nameEn}
                    </p>
                  </div>

                  <div className="flex flex-col xs:flex-row sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <span className="text-xs sm:text-base font-extrabold text-amber-700 dark:text-amber-400 sm:text-slate-900 sm:dark:text-white tabular-nums ltr-num whitespace-nowrap">
                      {formatMoney(product.price, settings.currency, settings.decimals)}
                    </span>

                    {qty === 0 ? (
                      <button
                        type="button"
                        disabled={!product.available}
                        onClick={() => updateQty(product, 1)}
                        className="w-full sm:w-auto inline-flex items-center justify-center gap-1 px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl theme-accent-bg text-[11px] sm:text-xs font-bold whitespace-nowrap hover:opacity-90 disabled:opacity-40 transition-opacity cursor-pointer"
                      >
                        <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                        <span>{en ? 'Add' : 'أضف'}</span>
                      </button>
                    ) : (
                      <div className="w-full sm:w-auto inline-flex items-center justify-between sm:justify-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 sm:p-1 rounded-xl">
                        <button
                          type="button"
                          onClick={() => updateQty(product, -1)}
                          aria-label={en ? 'Decrease quantity' : 'إنقاص الكمية'}
                          className="w-7 h-7 rounded-lg bg-white dark:bg-slate-700 text-slate-900 dark:text-white flex items-center justify-center shadow-sm cursor-pointer"
                        >
                          <Minus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                        </button>
                        <span className="w-6 text-center text-xs sm:text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                          {qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQty(product, 1)}
                          aria-label={en ? 'Increase quantity' : 'زيادة الكمية'}
                          className="w-7 h-7 rounded-lg theme-accent-bg flex items-center justify-center shadow-sm cursor-pointer"
                        >
                          <Plus className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Floating Cart Bar */}
      {cartCount > 0 && (
        <div className="fixed bottom-20 md:bottom-4 inset-x-4 z-30 flex justify-center pointer-events-none">
          <button
            type="button"
            onClick={() => setCheckoutOpen(true)}
            className="pointer-events-auto w-full max-w-lg theme-nav text-white rounded-2xl px-5 py-3.5 shadow-xl border border-white/15 flex items-center justify-between gap-4 hover:opacity-95 transition-opacity cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl theme-accent-bg flex items-center justify-center font-extrabold text-sm tabular-nums">
                {cartCount}
              </div>
              <div className="text-start">
                <div className="text-sm font-bold font-display">
                  {en ? 'Review Order & Checkout' : 'مراجعة الطلب وإرساله'}
                </div>
                <div className="text-xs text-white/70">
                  {en ? 'Tap to choose table or car' : 'اختر طاولة أو طلب سيارة'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-base font-extrabold tabular-nums">
                {formatMoney(cartTotal, settings.currency, settings.decimals)}
              </span>
              <ShoppingBag className="w-4 h-4" />
            </div>
          </button>
        </div>
      )}

      {/* Checkout Modal */}
      {checkoutOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <form
            onSubmit={handlePlaceOrder}
            className="bg-white dark:bg-slate-900 rounded-t-3xl sm:rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-lg max-h-[92vh] flex flex-col overflow-hidden"
          >
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">
                {en ? 'Complete Your Order' : 'إتمام الطلب'}
              </h2>
              <button
                type="button"
                onClick={() => setCheckoutOpen(false)}
                className="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {/* Order Type Toggle */}
              <div
                className={`grid gap-2 ${
                  availableOrderTypes.length === 2
                    ? 'grid-cols-2'
                    : availableOrderTypes.length === 3
                      ? 'grid-cols-3'
                      : 'grid-cols-2 sm:grid-cols-4'
                }`}
              >
                {availableOrderTypes.map(({ id, ar, en: enLbl, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setOrderType(id)}
                    className={`flex flex-col items-center justify-center gap-1.5 py-3 px-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                      orderType === id
                        ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{en ? enLbl : ar}</span>
                  </button>
                ))}
              </div>

              {/* Conditional Target Fields */}
              {orderType === 'dine_in' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    {en ? 'Table Number *' : 'رقم الطاولة *'}
                  </label>
                  <input
                    type="text"
                    value={tableNumber}
                    onChange={(e) => setTableNumber(e.target.value)}
                    placeholder={en ? 'e.g. 4' : 'مثال: 4'}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              )}

              {orderType === 'car' && (
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      {en ? 'Plate Code *' : 'الرمز *'}
                    </label>
                    <input
                      type="text"
                      maxLength={4}
                      value={carCode}
                      onChange={(e) => setCarCode(e.target.value.toUpperCase())}
                      placeholder="B"
                      className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm uppercase text-center font-bold ltr-num"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                      {en ? 'Plate Number *' : 'رقم السيارة *'}
                    </label>
                    <input
                      type="text"
                      value={carNumber}
                      onChange={(e) => setCarNumber(e.target.value)}
                      placeholder="4521"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-bold ltr-num"
                    />
                  </div>
                </div>
              )}

              {orderType === 'delivery' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    {en ? 'Delivery Address / Area *' : 'عنوان التوصيل / المنطقة *'}
                  </label>
                  <div className="relative">
                    <MapPin className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
                    <input
                      type="text"
                      value={deliveryAddress}
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                      placeholder={en ? 'Area, street, house #' : 'المنطقة، الشارع، رقم المنزل'}
                      className="w-full ps-9 pe-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              )}

              {/* Customer Name (configurable: hidden / optional / required) */}
              {customerNameMode !== 'hidden' && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                    {en
                      ? `Customer Name${customerNameMode === 'required' ? ' *' : ' (optional)'}`
                      : `اسم الشخص${customerNameMode === 'required' ? ' *' : ' (اختياري)'}`}
                  </label>
                  <div className="relative">
                    <User className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
                    <input
                      type="text"
                      data-testid="storefront-customer-name"
                      required={customerNameMode === 'required'}
                      maxLength={80}
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder={en ? 'Enter your name' : 'اكتب اسمك'}
                      className="w-full ps-9 pe-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              )}

              {/* Phone (Required, auto country dial code from currency) */}
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">
                  {en ? 'Phone Number *' : 'رقم الهاتف *'}
                </label>
                <div
                  dir="ltr"
                  className="flex items-stretch rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 overflow-hidden focus-within:ring-2 focus-within:ring-amber-500/40"
                >
                  <span
                    data-testid="storefront-dial-code"
                    className="inline-flex items-center gap-1.5 px-3 bg-slate-100 dark:bg-slate-700/80 border-r border-slate-200 dark:border-slate-600 text-xs font-extrabold text-slate-700 dark:text-slate-200 tabular-nums shrink-0"
                  >
                    <Phone className="w-3.5 h-3.5 text-slate-500 dark:text-slate-300" />
                    <span>{activeDialCode}</span>
                  </span>
                  <input
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="91234567"
                    className="flex-1 min-w-0 px-3 py-2.5 bg-transparent text-sm text-slate-900 dark:text-white ltr-num focus:outline-none"
                  />
                </div>
              </div>

              {/* Payment Method Selector (only when enabled in Settings) */}
              {settings.enablePaymentMethodSelection && (
                <div data-testid="storefront-payment-methods" className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                      {en ? 'Payment Method' : 'طريقة الدفع'}
                    </label>
                    <span className="text-[11px] font-semibold text-amber-700 dark:text-amber-400">
                      {settings.paymentTiming === 'before'
                        ? en
                          ? 'Pay before order'
                          : 'الدفع قبل استلام الطلب'
                        : en
                          ? 'Pay on pickup'
                          : 'الدفع عند الاستلام'}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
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
                          className={`flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                            active
                              ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                          }`}
                        >
                          <Icon className="w-4 h-4" />
                          <span>{en ? PAYMENT_METHOD_LABELS[id].en : PAYMENT_METHOD_LABELS[id].ar}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Items Summary */}
              <div className="bg-slate-50 dark:bg-slate-800/60 rounded-xl p-3.5 space-y-2 border border-slate-200 dark:border-slate-700">
                {cartItems.map((it) => (
                  <div key={it.productId} className="flex items-center justify-between text-xs font-semibold">
                    <span className="text-slate-700 dark:text-slate-200">
                      {it.quantity}x {en ? it.nameEn : it.name}
                    </span>
                    <span className="tabular-nums text-slate-900 dark:text-white">
                      {formatMoney(it.lineTotal, settings.currency, settings.decimals)}
                    </span>
                  </div>
                ))}
                <div className="pt-2 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between font-extrabold text-sm">
                  <span>{en ? 'Total' : 'الإجمالي'}</span>
                  <span className="tabular-nums">
                    {formatMoney(cartTotal, settings.currency, settings.decimals)}
                  </span>
                </div>
              </div>

              {formError && (
                <p className="text-xs font-bold text-rose-600 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 rounded-lg">
                  {formError}
                </p>
              )}
            </div>

            <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 rounded-xl theme-accent-bg font-bold text-sm hover:opacity-90 disabled:opacity-50 cursor-pointer"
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
          </form>
        </div>
      )}

      {/* Order Confirmed Modal */}
      {confirmedOrder && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-sm p-6 text-center space-y-4">
            <div className="w-14 h-14 mx-auto rounded-full bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <div>
              <h2 className="text-lg font-bold font-display text-slate-900 dark:text-white">
                {en ? 'Order Received Successfully!' : 'تم استلام طلبك بنجاح!'}
              </h2>
            </div>
            <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-4 space-y-1">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                {en ? 'Order Number' : 'رقم الطلب'}
              </div>
              <div className="text-3xl font-extrabold text-slate-900 dark:text-white ltr-num">
                #{confirmedOrder.orderNumber}
              </div>
              <div className="text-sm font-bold text-slate-700 dark:text-slate-300">
                {confirmedOrder.targetLabel}
              </div>
              <div className="text-sm font-bold text-amber-700 dark:text-amber-400 tabular-nums pt-1">
                {formatMoney(confirmedOrder.total, settings.currency, settings.decimals)}
              </div>
            </div>
            <button
              type="button"
              onClick={() => setConfirmedOrder(null)}
              className="w-full py-2.5 rounded-xl theme-accent-bg font-bold text-sm cursor-pointer"
            >
              {en ? 'Order More' : 'العودة إلى القائمة'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
