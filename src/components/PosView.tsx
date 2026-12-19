import React, { useMemo, useState } from 'react';
import {
  Printer,
  Edit3,
  CheckCircle2,
  XCircle,
  Plus,
  Minus,
  ShoppingBag,
  ClipboardList,
  Search,
  X,
  User,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  ORDER_STATUS_LABELS,
  Order,
  OrderItem,
  OrderType,
  PAYMENT_METHOD_LABELS,
  PaymentMethod,
} from '../types/pos';
import { ThermalTicketView } from './ThermalTicketView';
import {
  filterOrdersByQuery,
  formatMoney,
  formatOrderTime,
  roundMoney,
} from '../utils/posLogic';

type PosTab = 'orders' | 'quick';

export const PosView: React.FC = () => {
  const {
    language,
    products,
    orders,
    settings,
    placeOrder,
    updateOrderStatus,
    toggleOrderPaid,
    updateOrderPaymentMethod,
    cancelOrder,
    setEditingOrder,
    printOrderTicket,
    updateSettings,
  } = useStore();
  const en = language === 'en';

  const [tab, setTab] = useState<PosTab>('orders');
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Quick POS state
  const [quickCart, setQuickCart] = useState<Record<string, number>>({});
  const [quickType, setQuickType] = useState<OrderType>('dine_in');
  const [quickTarget, setQuickTarget] = useState('');
  const [quickCustomerName, setQuickCustomerName] = useState('');
  const [quickNameError, setQuickNameError] = useState(false);
  const [quickPayMethod, setQuickPayMethod] = useState<PaymentMethod>('cash');
  const [quickPaid, setQuickPaid] = useState(true);

  const posNameMode = settings.customerNamePos || 'optional';

  const activeOrders = useMemo(
    () => orders.filter((o) => o.status !== 'completed' && o.status !== 'cancelled'),
    [orders],
  );

  const isSearching = searchQuery.trim().length > 0;

  const displayedOrders = useMemo(() => {
    if (!isSearching) return activeOrders;
    const completedOrCancelled = orders.filter(
      (o) => o.status === 'completed' || o.status === 'cancelled',
    );
    return filterOrdersByQuery([...activeOrders, ...completedOrCancelled], searchQuery);
  }, [activeOrders, orders, isSearching, searchQuery]);

  const selectedOrder: Order | null = useMemo(() => {
    if (selectedOrderId) {
      return (
        displayedOrders.find((o) => o.id === selectedOrderId) ||
        orders.find((o) => o.id === selectedOrderId) ||
        null
      );
    }
    return displayedOrders[0] || activeOrders[0] || orders[0] || null;
  }, [displayedOrders, activeOrders, orders, selectedOrderId]);

  const quickCartItems = useMemo<OrderItem[]>(() => {
    return Object.entries(quickCart)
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
  }, [quickCart, products, settings.decimals]);

  const quickTotal = useMemo(
    () => roundMoney(quickCartItems.reduce((s, i) => s + i.lineTotal, 0), settings.decimals),
    [quickCartItems, settings.decimals],
  );

  const handleQuickSubmit = async () => {
    if (quickCartItems.length === 0) return;
    if (posNameMode === 'required' && !quickCustomerName.trim()) {
      setQuickNameError(true);
      return;
    }
    setQuickNameError(false);
    const created = await placeOrder({
      source: 'pos',
      orderType: quickType,
      tableNumber: quickType === 'dine_in' ? quickTarget.trim() || undefined : undefined,
      carNumber: quickType === 'car' ? quickTarget.trim() || undefined : undefined,
      deliveryAddress: quickType === 'delivery' ? quickTarget.trim() || undefined : undefined,
      customerName:
        posNameMode !== 'hidden' && quickCustomerName.trim()
          ? quickCustomerName.trim()
          : undefined,
      items: quickCartItems,
      paid: quickPaid,
      paymentMethod: quickPayMethod,
    });
    setQuickCart({});
    setQuickTarget('');
    setQuickCustomerName('');
    setSelectedOrderId(created.id);
    setTab('orders');
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-5">
      {/* Sub-navigation + Auto Print Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid grid-cols-2 sm:flex sm:items-center gap-1 bg-white dark:bg-slate-900 p-1 rounded-xl border border-slate-200 dark:border-slate-800 w-full sm:w-auto">
          {(
            [
              {
                id: 'orders',
                ar: 'الطلبات النشطة',
                en: 'Active Orders',
                Icon: ClipboardList,
                count: activeOrders.length,
              },
              { id: 'quick', ar: 'كاشير سريع', en: 'Quick POS', Icon: ShoppingBag },
            ] as {
              id: PosTab;
              ar: string;
              en: string;
              Icon: React.FC<{ className?: string }>;
              count?: number;
            }[]
          ).map(({ id, ar, en: enLbl, Icon, count }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`flex items-center justify-center gap-1.5 px-3 sm:px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                tab === id
                  ? 'theme-accent-bg shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{en ? enLbl : ar}</span>
              {count !== undefined && (
                <span className="px-1.5 py-0.5 rounded bg-black/15 text-[10px] tabular-nums">
                  {count}
                </span>
              )}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {tab === 'orders' && (
            <div className="flex items-center shrink-0">
              {searchOpen ? (
                <div className="flex items-center gap-1.5 bg-white dark:bg-slate-900 border border-amber-500 rounded-xl px-2.5 h-9 shadow-sm">
                  <Search className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                  <input
                    type="text"
                    inputMode="search"
                    data-testid="cashier-search-input"
                    autoFocus
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        setSearchQuery('');
                        setSearchOpen(false);
                      }
                    }}
                    placeholder={en ? 'Order # or phone...' : 'رقم الطلب أو التلفون...'}
                    aria-label={en ? 'Search by order number or phone' : 'بحث برقم الطلب أو رقم الهاتف'}
                    className="w-36 sm:w-48 bg-transparent text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none"
                  />
                  <button
                    type="button"
                    data-testid="cashier-search-close"
                    onClick={() => {
                      setSearchQuery('');
                      setSearchOpen(false);
                    }}
                    aria-label={en ? 'Clear and close search' : 'مسح وإغلاق البحث'}
                    className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 p-0.5 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  data-testid="cashier-search-toggle"
                  onClick={() => setSearchOpen(true)}
                  title={en ? 'Search order # or phone' : 'بحث برقم الطلب أو التلفون'}
                  aria-label={en ? 'Search order # or phone' : 'بحث برقم الطلب أو التلفون'}
                  className="w-9 h-9 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-500 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer transition-colors"
                >
                  <Search className="w-4 h-4" />
                </button>
              )}
            </div>
          )}

          <label className="flex items-center gap-2 text-[11px] sm:text-xs font-bold text-slate-700 dark:text-slate-300 bg-white dark:bg-slate-900 px-3 sm:px-3.5 min-h-[36px] py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 cursor-pointer flex-1 sm:flex-initial">
            <input
              type="checkbox"
              checked={settings.autoPrintEnabled}
              onChange={(e) => updateSettings({ autoPrintEnabled: e.target.checked })}
              className="accent-amber-500 w-4 h-4 shrink-0"
            />
            <span className="leading-tight">
              {en ? 'Auto-Print New Orders' : 'طباعة حرارية تلقائية للطلبات الجديدة'}
            </span>
          </label>
        </div>
      </div>

      {/* TAB 1: ACTIVE ORDERS & THERMAL RECEIPT PREVIEW */}
      {tab === 'orders' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 space-y-3">
            {isSearching && (
              <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-[11px] font-bold text-amber-900 dark:text-amber-200">
                <span>
                  {en
                    ? `Search results (${displayedOrders.length}) — includes completed orders`
                    : `نتائج البحث (${displayedOrders.length}) — تشمل الطلبات المكتملة`}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSearchOpen(false);
                  }}
                  className="underline cursor-pointer"
                >
                  {en ? 'Clear' : 'مسح'}
                </button>
              </div>
            )}

            {displayedOrders.length === 0 ? (
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center text-slate-500 dark:text-slate-400 font-medium">
                {isSearching
                  ? en
                    ? `No orders matching "${searchQuery}".`
                    : `لا توجد طلبات مطابقة للبحث «${searchQuery}».`
                  : en
                    ? 'No active orders right now.'
                    : 'لا توجد طلبات نشطة حالياً.'}
              </div>
            ) : (
              displayedOrders.map((order) => {
                const isSelected = selectedOrder?.id === order.id;
                return (
                  <article
                    key={order.id}
                    onClick={() => setSelectedOrderId(order.id)}
                    className={`bg-white dark:bg-slate-900 rounded-2xl border-2 p-4 space-y-3 transition-all cursor-pointer ${
                      isSelected
                        ? 'border-amber-500 shadow-md'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-lg font-extrabold text-slate-900 dark:text-white ltr-num">
                            #{order.orderNumber}
                          </span>
                          <span className="text-sm font-bold text-slate-800 dark:text-slate-200">
                            {order.targetLabel}
                          </span>
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                            {en
                              ? ORDER_STATUS_LABELS[order.status].en
                              : ORDER_STATUS_LABELS[order.status].ar}
                          </span>
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 flex flex-wrap items-center gap-2">
                          <span className="ltr-num">{formatOrderTime(order.createdAt)}</span>
                          {order.customerName?.trim() && (
                            <span className="font-bold text-slate-700 dark:text-slate-200">
                              · {order.customerName.trim()}
                            </span>
                          )}
                          {order.customerPhone && (
                            <span className="ltr-num font-mono">· {order.customerPhone}</span>
                          )}
                        </div>
                      </div>

                      <div className="text-end">
                        <div className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums">
                          {formatMoney(order.total, settings.currency, settings.decimals)}
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleOrderPaid(order.id);
                          }}
                          className={`mt-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold cursor-pointer ${
                            order.paid
                              ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                              : 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300'
                          }`}
                        >
                          {order.paid
                            ? en
                              ? 'PAID'
                              : 'مدفوع ✓'
                            : en
                              ? 'UNPAID (Click)'
                              : 'غير مدفوع'}
                        </button>
                      </div>
                    </div>

                    {/* Items preview */}
                    <div className="bg-slate-50 dark:bg-slate-800/50 rounded-xl p-3 space-y-1 text-xs">
                      {order.items.map((it, idx) => (
                        <div key={`${it.productId}-${idx}`} className="flex justify-between font-medium">
                          <span>
                            {it.quantity}x {en ? it.nameEn : it.name}
                          </span>
                          <span className="tabular-nums">
                            {formatMoney(it.lineTotal, settings.currency, settings.decimals)}
                          </span>
                        </div>
                      ))}
                    </div>

                    {order.kitchenNote && (
                      <div className="px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs font-semibold text-amber-900 dark:text-amber-200">
                        {en ? `Note: ${order.kitchenNote}` : `ملاحظة: ${order.kitchenNote}`}
                      </div>
                    )}

                    {/* Cashier Controls: Set Payment Method, Edit/Add-on, Print, Complete, Cancel */}
                    <div
                      className="flex flex-wrap items-center gap-2 pt-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <select
                        value={order.paymentMethod}
                        onChange={(e) =>
                          updateOrderPaymentMethod(order.id, e.target.value as PaymentMethod)
                        }
                        aria-label={en ? 'Payment method' : 'طريقة الدفع'}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold"
                      >
                        {(['cash', 'card', 'transfer'] as PaymentMethod[]).map((m) => (
                          <option key={m} value={m}>
                            {en ? PAYMENT_METHOD_LABELS[m].en : PAYMENT_METHOD_LABELS[m].ar}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        onClick={() => setEditingOrder(order)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        {en ? 'Edit / Add-on' : 'تعديل / إضافة'}
                      </button>

                      <button
                        type="button"
                        onClick={() => printOrderTicket(order, 'receipt', 'manual')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        {en ? 'Print' : 'طباعة'}
                      </button>

                      <button
                        type="button"
                        onClick={() => updateOrderStatus(order.id, 'completed')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold hover:bg-emerald-700 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {en ? 'Received / Complete' : 'تم الاستلام / إكمال'}
                      </button>

                      <button
                        type="button"
                        onClick={() => cancelOrder(order.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-bold cursor-pointer ms-auto"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        {en ? 'Cancel' : 'إلغاء'}
                      </button>
                    </div>
                  </article>
                );
              })
            )}
          </div>

          {/* Sticky B&W Thermal Receipt Preview */}
          <aside className="lg:col-span-5 lg:sticky lg:top-20 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold font-display text-slate-900 dark:text-white">
                {en ? 'Thermal Ticket Preview' : 'معاينة الإيصال الحراري (أبيض وأسود)'}
              </h2>
              {selectedOrder && (
                <button
                  type="button"
                  onClick={() => printOrderTicket(selectedOrder, 'receipt', 'manual')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg theme-accent-bg text-xs font-bold whitespace-nowrap cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  {en ? 'Print Now' : 'طباعة الآن'}
                </button>
              )}
            </div>
            <div className="bg-slate-100 dark:bg-slate-950/70 rounded-xl p-4 overflow-auto max-h-[70vh]">
              {selectedOrder ? (
                <ThermalTicketView order={selectedOrder} settings={settings} ticketType="receipt" />
              ) : (
                <p className="text-sm text-center text-slate-500 py-8">
                  {en ? 'Select an order to preview its receipt.' : 'اختر طلباً لمعاينة الإيصال الحراري.'}
                </p>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* TAB 2: QUICK CASHIER POS */}
      {tab === 'quick' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-3 gap-3">
            {products.map((p) => {
              const qty = quickCart[p.id] || 0;
              return (
                <button
                  key={p.id}
                  type="button"
                  disabled={!p.available}
                  onClick={() =>
                    setQuickCart((prev) => ({ ...prev, [p.id]: (prev[p.id] || 0) + 1 }))
                  }
                  className={`p-4 rounded-2xl border-2 text-start transition-all cursor-pointer disabled:opacity-45 ${
                    qty > 0
                      ? 'bg-amber-50 dark:bg-amber-950/20 border-amber-500'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-amber-400'
                  }`}
                >
                  <div className="flex justify-between items-start gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                      {en ? p.nameEn : p.name}
                    </span>
                    {qty > 0 && (
                      <span className="px-2 py-0.5 rounded-md theme-accent-bg text-xs font-extrabold tabular-nums">
                        {qty}
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {en ? p.name : p.nameEn}
                  </div>
                  <div className="text-base font-extrabold text-amber-700 dark:text-amber-400 tabular-nums mt-3">
                    {formatMoney(p.price, settings.currency, settings.decimals)}
                  </div>
                </button>
              );
            })}
          </div>

          <aside className="lg:col-span-4 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-4">
            <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">
              {en ? 'Quick Order Ticket' : 'فاتورة كاشير سريعة'}
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
              {(['dine_in', 'car', 'takeaway', 'delivery'] as OrderType[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setQuickType(t)}
                  className={`py-2 rounded-lg text-xs font-bold border cursor-pointer ${
                    quickType === t
                      ? 'border-amber-500 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {t === 'dine_in'
                    ? en
                      ? 'Table'
                      : 'طاولة'
                    : t === 'car'
                      ? en
                        ? 'Car'
                        : 'سيارة'
                      : t === 'delivery'
                        ? en
                          ? 'Delivery'
                          : 'توصيل'
                        : en
                          ? 'Takeaway'
                          : 'سفري'}
                </button>
              ))}
            </div>
            {quickType !== 'takeaway' && (
              <input
                type="text"
                value={quickTarget}
                onChange={(e) => setQuickTarget(e.target.value)}
                placeholder={
                  quickType === 'car'
                    ? en
                      ? 'Car plate (e.g. B 4521)'
                      : 'رقم السيارة (مثال: B 4521)'
                    : quickType === 'delivery'
                      ? en
                        ? 'Delivery address / area'
                        : 'عنوان التوصيل / المنطقة'
                      : en
                        ? 'Table # (optional)'
                        : 'رقم الطاولة (اختياري)'
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            )}

            {posNameMode !== 'hidden' && (
              <div className="space-y-1">
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
                  <input
                    type="text"
                    data-testid="pos-customer-name"
                    maxLength={80}
                    value={quickCustomerName}
                    onChange={(e) => {
                      setQuickCustomerName(e.target.value);
                      if (quickNameError && e.target.value.trim()) setQuickNameError(false);
                    }}
                    placeholder={
                      en
                        ? `Customer name${posNameMode === 'required' ? ' *' : ' (optional)'}`
                        : `اسم الشخص${posNameMode === 'required' ? ' *' : ' (اختياري)'}`
                    }
                    className={`w-full ps-9 pe-3 py-2 rounded-xl border bg-white dark:bg-slate-800 text-sm ${
                      quickNameError
                        ? 'border-rose-500 ring-1 ring-rose-500/40'
                        : 'border-slate-300 dark:border-slate-700'
                    }`}
                  />
                </div>
                {quickNameError && (
                  <p className="text-[11px] font-bold text-rose-600">
                    {en ? 'Please enter customer name.' : 'يرجى إدخال اسم الشخص لإتمام الطلب.'}
                  </p>
                )}
              </div>
            )}

            <div className="space-y-2 max-h-60 overflow-y-auto">
              {quickCartItems.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-4">
                  {en ? 'Tap products to add them.' : 'اضغط على الأصناف لإضافتها للفاتورة.'}
                </p>
              ) : (
                quickCartItems.map((it) => (
                  <div key={it.productId} className="flex items-center justify-between gap-2 text-xs font-bold">
                    <span className="truncate flex-1">{en ? it.nameEn : it.name}</span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setQuickCart((prev) => ({
                            ...prev,
                            [it.productId]: Math.max(0, (prev[it.productId] || 0) - 1),
                          }))
                        }
                        className="w-6 h-6 rounded bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-5 text-center tabular-nums">{it.quantity}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setQuickCart((prev) => ({
                            ...prev,
                            [it.productId]: (prev[it.productId] || 0) + 1,
                          }))
                        }
                        className="w-6 h-6 rounded theme-accent-bg flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                    <span className="tabular-nums w-20 text-end">
                      {it.lineTotal.toFixed(settings.decimals)}
                    </span>
                  </div>
                ))
              )}
            </div>

            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
              <div className="flex items-center gap-2">
                <select
                  value={quickPayMethod}
                  onChange={(e) => setQuickPayMethod(e.target.value as PaymentMethod)}
                  className="flex-1 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold"
                >
                  {(['cash', 'card', 'transfer'] as PaymentMethod[]).map((m) => (
                    <option key={m} value={m}>
                      {en ? PAYMENT_METHOD_LABELS[m].en : PAYMENT_METHOD_LABELS[m].ar}
                    </option>
                  ))}
                </select>
                <label className="flex items-center gap-1.5 text-xs font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={quickPaid}
                    onChange={(e) => setQuickPaid(e.target.checked)}
                    className="accent-emerald-600 w-4 h-4"
                  />
                  {en ? 'Paid' : 'مدفوع'}
                </label>
              </div>
              <div className="flex justify-between font-extrabold text-lg">
                <span>{en ? 'Total' : 'الإجمالي'}</span>
                <span className="tabular-nums">
                  {formatMoney(quickTotal, settings.currency, settings.decimals)}
                </span>
              </div>
              <button
                type="button"
                disabled={quickCartItems.length === 0}
                onClick={handleQuickSubmit}
                className="w-full py-3 rounded-xl theme-accent-bg font-bold text-sm disabled:opacity-40 cursor-pointer"
              >
                {en ? 'Save & Print Ticket' : 'حفظ وطباعة الفاتورة'}
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};
