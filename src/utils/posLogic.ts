import {
  Language,
  ORDER_SOURCE_LABELS,
  ORDER_TYPE_LABELS,
  Order,
  OrderItem,
  OrderStatus,
  PAYMENT_METHOD_LABELS,
  Product,
  ReportPeriod,
  SocialLinks,
  SocialPlatform,
  StoreSettings,
} from '../types/pos';
import { formatPhoneWithCountryCode } from '../data/currencies';

export function roundMoney(value: number, decimals = 3): number {
  if (!Number.isFinite(value)) return 0;
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function formatMoney(amount: number, currency = 'OMR', decimals = 3): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${safe.toFixed(decimals)} ${currency}`;
}

export function calculateOrderFinancials(items: Pick<OrderItem, 'lineTotal' | 'lineCost'>[], decimals = 3) {
  const total = roundMoney(
    items.reduce((sum, item) => sum + Math.max(0, Number(item.lineTotal) || 0), 0),
    decimals,
  );
  const costTotal = roundMoney(
    items.reduce((sum, item) => sum + Math.max(0, Number(item.lineCost) || 0), 0),
    decimals,
  );
  const netProfit = roundMoney(total - costTotal, decimals);
  const profitMarginPercent = total > 0 ? roundMoney((netProfit / total) * 100, 1) : 0;
  return { subtotal: total, costTotal, total, netProfit, profitMarginPercent };
}

export function computeProfitReport(
  orders: Order[],
  period: ReportPeriod,
  statusFilter: 'all' | 'paid' | 'unpaid',
  now = new Date(),
  decimals = 3,
) {
  const filtered = orders.filter((o) => {
    if (o.status === 'cancelled') return false;
    const d = new Date(o.createdAt);
    const diffDays = (now.getTime() - d.getTime()) / (1000 * 60 * 60 * 24);
    let inPeriod = true;
    if (period === 'daily') inPeriod = d.toDateString() === now.toDateString();
    else if (period === 'weekly') inPeriod = diffDays <= 7;
    else if (period === 'monthly') inPeriod = diffDays <= 30;
    if (!inPeriod) return false;
    if (statusFilter === 'paid') return o.paid;
    if (statusFilter === 'unpaid') return !o.paid;
    return true;
  });

  let revenue = 0;
  let cost = 0;
  let unpaidTotal = 0;
  let unpaidCount = 0;
  let cashTotal = 0;
  let cardTotal = 0;
  let transferTotal = 0;

  for (const o of filtered) {
    const t = Number(o.total) || 0;
    const c = Number(o.costTotal) || 0;
    revenue += t;
    cost += c;
    if (!o.paid) {
      unpaidTotal += t;
      unpaidCount += 1;
    } else {
      if (o.paymentMethod === 'card') cardTotal += t;
      else if (o.paymentMethod === 'transfer') transferTotal += t;
      else cashTotal += t;
    }
  }

  revenue = roundMoney(revenue, decimals);
  cost = roundMoney(cost, decimals);
  const netProfit = roundMoney(revenue - cost, decimals);
  const marginPercent = revenue > 0 ? roundMoney((netProfit / revenue) * 100, 1) : 0;

  return {
    filteredOrders: filtered,
    orderCount: filtered.length,
    revenue,
    cost,
    netProfit,
    marginPercent,
    unpaidTotal: roundMoney(unpaidTotal, decimals),
    unpaidCount,
    cashTotal: roundMoney(cashTotal, decimals),
    cardTotal: roundMoney(cardTotal, decimals),
    transferTotal: roundMoney(transferTotal, decimals),
  };
}

export function generateNextOrderNumber(orders: Pick<Order, 'orderNumber'>[]): number {
  const maxExisting = orders.reduce((max, ord) => Math.max(max, Number(ord.orderNumber) || 0), 0);
  return maxExisting + 1;
}

const ALLOWED_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  new: ['preparing', 'ready', 'completed', 'cancelled'],
  preparing: ['ready', 'completed', 'cancelled'],
  ready: ['completed', 'preparing', 'cancelled'],
  completed: [],
  cancelled: [],
};

export function canTransitionStatus(from: OrderStatus, to: OrderStatus, isAdmin = true): boolean {
  if (from === to) return false;
  if (isAdmin) return true;
  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function buildTargetLabel(
  orderType: Order['orderType'],
  tableNumber?: string,
  carCode?: string,
  carNumber?: string,
  lang: Language = 'ar',
  deliveryAddress?: string,
): string {
  if (orderType === 'dine_in') {
    const cleanTable = (tableNumber || '').trim();
    if (!cleanTable) return lang === 'en' ? 'In-Store Counter' : 'كاشير داخلي';
    return lang === 'en' ? `Table ${cleanTable}` : `طاولة ${cleanTable}`;
  }
  if (orderType === 'car') {
    const plate = `${(carCode || '').trim().toUpperCase()} ${(carNumber || '').trim()}`.trim();
    if (!plate) return lang === 'en' ? 'Car Order' : 'طلب سيارة';
    return lang === 'en' ? `Car ${plate}` : `سيارة ${plate}`;
  }
  if (orderType === 'delivery') {
    const addr = (deliveryAddress || '').trim();
    if (!addr) return lang === 'en' ? 'Delivery' : 'توصيل';
    return lang === 'en' ? `Delivery: ${addr}` : `توصيل: ${addr}`;
  }
  return lang === 'en' ? 'Takeaway' : 'سفري';
}

export function formatOrderTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

export function formatOrderDateTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const d = date.toLocaleDateString('en-CA');
  const t = date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  return `${d} ${t}`;
}

export function elapsedMinutes(iso: string, nowMs = Date.now()): number {
  const created = new Date(iso).getTime();
  if (Number.isNaN(created)) return 0;
  return Math.max(0, Math.floor((nowMs - created) / 60_000));
}

export function sanitizeCsvCell(val: string | number | undefined): string {
  const str = String(val ?? '');
  return `"${str.replace(/"/g, '""')}"`;
}

export function exportOrdersToCsv(orders: Order[], settings: Pick<StoreSettings, 'currency' | 'decimals'>): string {
  const headers = [
    'رقم الفاتورة',
    'التاريخ والوقت',
    'القناة',
    'النوع',
    'الطاولة / السيارة',
    'الهاتف',
    'الحالة',
    'الدفع',
    `المبيعات (${settings.currency})`,
    `التكلفة (${settings.currency})`,
    `صافي الربح (${settings.currency})`,
  ];

  const rows = orders.map((o) => {
    const profit = roundMoney(o.total - o.costTotal, settings.decimals);
    return [
      sanitizeCsvCell(`#${o.orderNumber}`),
      sanitizeCsvCell(formatOrderDateTime(o.createdAt)),
      sanitizeCsvCell(ORDER_SOURCE_LABELS[o.source].ar),
      sanitizeCsvCell(ORDER_TYPE_LABELS[o.orderType].ar),
      sanitizeCsvCell(o.targetLabel),
      sanitizeCsvCell(o.customerPhone || '-'),
      sanitizeCsvCell(o.paid ? 'مدفوع' : 'غير مدفوع'),
      sanitizeCsvCell(PAYMENT_METHOD_LABELS[o.paymentMethod].ar),
      sanitizeCsvCell(o.total.toFixed(settings.decimals)),
      sanitizeCsvCell(o.costTotal.toFixed(settings.decimals)),
      sanitizeCsvCell(profit.toFixed(settings.decimals)),
    ];
  });

  return '\uFEFF' + [headers.map(sanitizeCsvCell).join(','), ...rows.map((r) => r.join(','))].join('\n');
}

export function formatThermalTicketText(
  order: Order,
  settings: Pick<
    StoreSettings,
    'storeNameAr' | 'storeNameEn' | 'currency' | 'decimals' | 'paperWidth' | 'receiptFooter'
  > &
    Partial<Pick<StoreSettings, 'enablePaymentMethodSelection'>>,
): string {
  const width = settings.paperWidth === '58mm' ? 32 : 42;
  const line = '-'.repeat(width);
  const dbl = '='.repeat(width);
  const lines: string[] = [
    dbl,
    settings.storeNameEn.toUpperCase(),
    settings.storeNameAr,
    `ORDER #${order.orderNumber}`,
    formatOrderDateTime(order.createdAt),
    line,
    `TYPE: ${ORDER_TYPE_LABELS[order.orderType].en.toUpperCase()} | ${order.targetLabel}`,
  ];
  if (order.customerName?.trim()) lines.push(`NAME: ${order.customerName.trim()}`);
  const formattedPhone = order.customerPhone
    ? formatPhoneWithCountryCode(order.customerPhone, settings.currency)
    : '';
  if (formattedPhone) lines.push(`PHONE: ${formattedPhone}`);
  lines.push(line);
  for (const item of order.items) {
    lines.push(`${item.quantity}x ${item.nameEn}  ${item.lineTotal.toFixed(settings.decimals)}`);
    lines.push(`   ${item.name}`);
    if (item.note) lines.push(`   * ${item.note}`);
  }
  lines.push(line);
  lines.push(`TOTAL: ${formatMoney(order.total, settings.currency, settings.decimals)}`);
  if (settings.enablePaymentMethodSelection) {
    lines.push(`METHOD: ${PAYMENT_METHOD_LABELS[order.paymentMethod].en.toUpperCase()}`);
  }
  lines.push(line);
  lines.push(settings.receiptFooter);
  lines.push(dbl);
  return lines.join('\n');
}

export function validateProductInput(input: {
  name: string;
  nameEn: string;
  cost: number;
  price: number;
}): { valid: boolean; error?: string } {
  if (input.name.trim().length < 2) {
    return { valid: false, error: 'اسم المنتج بالعربي يجب أن يكون حرفين على الأقل.' };
  }
  if (input.nameEn.trim().length < 2) {
    return { valid: false, error: 'اسم المنتج بالإنجليزي مطلوب.' };
  }
  if (!Number.isFinite(input.cost) || input.cost < 0) {
    return { valid: false, error: 'قيمة التكلفة غير صحيحة.' };
  }
  if (!Number.isFinite(input.price) || input.price <= 0) {
    return { valid: false, error: 'سعر البيع يجب أن يكون أكبر من صفر.' };
  }
  return { valid: true };
}

export type DetectedRouteMode = 'storefront' | 'kiosk' | 'admin';

export function normalizeSlug(raw: string): string {
  return (raw || '')
    .trim()
    .replace(/^[/?#]+/, '')
    .replace(/\/+$/, '')
    .toLowerCase();
}

export function detectSecretRouteMode(
  urlParts: { pathname: string; search: string; hash: string },
  adminSlug: string,
  kioskSlug: string,
): DetectedRouteMode {
  const cleanAdmin = normalizeSlug(adminSlug || 'admin');
  const cleanKiosk = normalizeSlug(kioskSlug || '12');

  const pathSeg = normalizeSlug(urlParts.pathname.split('/').filter(Boolean).pop() || '');
  const hashSeg = normalizeSlug(urlParts.hash);
  const searchRaw = urlParts.search.replace(/^\?/, '').trim();
  const params = new URLSearchParams(urlParts.search);
  const searchFirstKey = normalizeSlug(searchRaw.split('&')[0]?.split('=')[0] || '');

  if (cleanAdmin) {
    if (
      pathSeg === cleanAdmin ||
      hashSeg === cleanAdmin ||
      searchFirstKey === cleanAdmin ||
      params.has(cleanAdmin) ||
      normalizeSlug(params.get('mode') || '') === cleanAdmin
    ) {
      return 'admin';
    }
  }

  if (cleanKiosk) {
    if (
      pathSeg === cleanKiosk ||
      hashSeg === cleanKiosk ||
      searchFirstKey === cleanKiosk ||
      params.has(cleanKiosk) ||
      normalizeSlug(params.get('kiosk') || '') === cleanKiosk ||
      normalizeSlug(params.get('mode') || '') === cleanKiosk
    ) {
      return 'kiosk';
    }
  }

  return 'storefront';
}

export function mergeCatalogProducts(input: {
  seedProducts: Product[];
  localProducts: Product[];
  cloudProducts: Product[];
  deletedIds: Set<string>;
  knownCloudIds: Set<string>;
}): Product[] {
  const { seedProducts, localProducts, cloudProducts, deletedIds, knownCloudIds } = input;
  const seedIdSet = new Set(seedProducts.map((p) => p.id));
  const hasCloudSeed = cloudProducts.some((p) => seedIdSet.has(p.id));
  const merged = new Map<string, Product>();

  // Heal unseeded or partially-written Firestore snapshots with default menu items (unless explicitly deleted)
  if (!hasCloudSeed) {
    for (const sp of seedProducts) {
      if (!deletedIds.has(sp.id)) {
        merged.set(sp.id, sp);
      }
    }
  }

  // Keep local products that weren't deleted and aren't stale copies of items removed from a seeded cloud catalog
  for (const lp of localProducts) {
    if (deletedIds.has(lp.id)) continue;
    if (hasCloudSeed) {
      if (seedIdSet.has(lp.id) || knownCloudIds.has(lp.id)) {
        // Still keep image lookup below when merging cloud doc
        continue;
      }
    }
    merged.set(lp.id, lp);
  }

  const localById = new Map(localProducts.map((p) => [p.id, p]));

  // Merge cloud products, preserving local uploaded image data URLs when cloud stripped imageUrl to empty
  for (const cp of cloudProducts) {
    if (deletedIds.has(cp.id)) continue;
    const localMatch = localById.get(cp.id) || merged.get(cp.id);
    merged.set(cp.id, {
      ...cp,
      imageUrl: cp.imageUrl || localMatch?.imageUrl || '',
    });
  }

  return Array.from(merged.values()).sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));
}

export const FIREBASE_SPARK_LIMITS = {
  firestoreStorageBytes: 1024 * 1024 * 1024, // 1 GiB
  firebaseStorageBytes: 5 * 1024 * 1024 * 1024, // 5 GiB (info reference)
  dailyReads: 50_000,
  dailyWrites: 20_000,
  dailyDeletes: 20_000,
  monthlyBandwidthGB: 10,
  localStorageLimitBytes: 5 * 1024 * 1024, // 5 MiB typical browser limit
} as const;

export function formatBytes(bytes: number): string {
  const safe = Math.max(0, Number.isFinite(bytes) ? bytes : 0);
  if (safe < 1024) return `${Math.round(safe)} B`;
  if (safe < 1024 * 1024) return `${(safe / 1024).toFixed(1)} KB`;
  if (safe < 1024 * 1024 * 1024) return `${(safe / (1024 * 1024)).toFixed(2)} MB`;
  return `${(safe / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function measureUtf8Bytes(value: string): number {
  if (!value) return 0;
  return new TextEncoder().encode(value).byteLength;
}

export interface DatabaseCapacityStats {
  productCount: number;
  categoryCount: number;
  orderCount: number;
  imagesCount: number;
  uploadedImagesCount: number;
  imagesBytes: number;
  productsBytes: number;
  ordersBytes: number;
  settingsBytes: number;
  totalDbBytes: number;
  firestoreLimitBytes: number;
  dbUsedPercent: number;
  imagesUsedPercentOfDb: number;
  avgOrderBytes: number;
  estimatedMaxOrders: number;
  estimatedMaxImagesInDb: number;
  localStorageBytes: number;
  localStorageLimitBytes: number;
  localUsedPercent: number;
}

export function computeDatabaseCapacityStats(input: {
  products: Pick<Product, 'imageUrl'>[];
  orders: Order[];
  categories: unknown[];
  settings: StoreSettings;
  localStorageBytes?: number;
}): DatabaseCapacityStats {
  const { products, orders, categories, settings } = input;
  const localStorageBytes = Math.max(0, input.localStorageBytes || 0);

  let imagesCount = 0;
  let uploadedImagesCount = 0;
  let imagesBytes = 0;

  for (const p of products) {
    const url = (p.imageUrl || '').trim();
    if (!url) continue;
    imagesCount += 1;
    if (url.startsWith('data:')) {
      uploadedImagesCount += 1;
      imagesBytes += measureUtf8Bytes(url);
    }
  }

  if (settings.logoDataUrl && settings.logoDataUrl.trim()) {
    imagesCount += 1;
    if (settings.logoDataUrl.startsWith('data:')) {
      uploadedImagesCount += 1;
      imagesBytes += measureUtf8Bytes(settings.logoDataUrl);
    }
  }

  const productsBytes = measureUtf8Bytes(JSON.stringify(products));
  const ordersBytes = measureUtf8Bytes(JSON.stringify(orders));
  const categoriesBytes = measureUtf8Bytes(JSON.stringify(categories));
  const settingsBytes = measureUtf8Bytes(JSON.stringify(settings));
  const totalDbBytes = productsBytes + ordersBytes + categoriesBytes + settingsBytes;

  const firestoreLimitBytes = FIREBASE_SPARK_LIMITS.firestoreStorageBytes;
  const localStorageLimitBytes = FIREBASE_SPARK_LIMITS.localStorageLimitBytes;

  const avgOrderBytes =
    orders.length > 0 ? Math.max(900, Math.round(ordersBytes / orders.length)) : 1800;
  const estimatedMaxOrders = Math.floor(firestoreLimitBytes / avgOrderBytes);

  // Use average uploaded image size when available, otherwise assume ~150 KB compressed photo
  const avgImageBytes =
    uploadedImagesCount > 0 ? Math.max(20 * 1024, Math.round(imagesBytes / uploadedImagesCount)) : 150 * 1024;
  // Reserve 70% of 1 GB Firestore space for images estimate (rest for orders/catalog)
  const estimatedMaxImagesInDb = Math.floor((firestoreLimitBytes * 0.7) / avgImageBytes);

  const dbUsedPercent = Math.min(100, (totalDbBytes / firestoreLimitBytes) * 100);
  const imagesUsedPercentOfDb = Math.min(100, (imagesBytes / (firestoreLimitBytes * 0.7)) * 100);
  const localUsedPercent = Math.min(100, (localStorageBytes / localStorageLimitBytes) * 100);

  return {
    productCount: products.length,
    categoryCount: categories.length,
    orderCount: orders.length,
    imagesCount,
    uploadedImagesCount,
    imagesBytes,
    productsBytes,
    ordersBytes,
    settingsBytes,
    totalDbBytes,
    firestoreLimitBytes,
    dbUsedPercent,
    imagesUsedPercentOfDb,
    avgOrderBytes,
    estimatedMaxOrders,
    estimatedMaxImagesInDb,
    localStorageBytes,
    localStorageLimitBytes,
    localUsedPercent,
  };
}

export function normalizeSocialUrl(platform: SocialPlatform, raw: string): string {
  const value = (raw || '').trim();
  if (!value) return '';

  // Explicitly block dangerous schemes
  if (/^(javascript|data|vbscript|file):/i.test(value)) return '';

  if (platform === 'email') {
    const cleanEmail = value.replace(/^mailto:/i, '').trim();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) return '';
    return `mailto:${cleanEmail}`;
  }

  if (/^https?:\/\//i.test(value)) {
    try {
      const parsed = new URL(value);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return parsed.toString();
      }
      return '';
    } catch {
      return '';
    }
  }

  // Handle common bare domains without protocol (e.g. wa.me/968..., instagram.com/...)
  if (/^(www\.)?(wa\.me|api\.whatsapp\.com|t\.me|telegram\.me|snapchat\.com|instagram\.com|tiktok\.com|youtube\.com|youtu\.be)\//i.test(value)) {
    return `https://${value}`;
  }

  const cleanHandle = value.replace(/^@+/, '').trim();
  if (!cleanHandle) return '';

  switch (platform) {
    case 'whatsapp': {
      const digits = value.replace(/[^\d]/g, '');
      return digits.length >= 6 ? `https://wa.me/${digits}` : '';
    }
    case 'telegram':
      return `https://t.me/${encodeURIComponent(cleanHandle)}`;
    case 'snapchat':
      return `https://www.snapchat.com/add/${encodeURIComponent(cleanHandle)}`;
    case 'instagram':
      return `https://www.instagram.com/${encodeURIComponent(cleanHandle)}`;
    case 'tiktok':
      return `https://www.tiktok.com/@${encodeURIComponent(cleanHandle)}`;
    case 'youtube':
      return `https://www.youtube.com/@${encodeURIComponent(cleanHandle)}`;
  }
}

export function mergeSocialLinks(
  base: SocialLinks,
  incoming?: Partial<Record<SocialPlatform, Partial<{ enabled: boolean; url: string }>>> | null,
): SocialLinks {
  const platforms: SocialPlatform[] = [
    'whatsapp',
    'telegram',
    'snapchat',
    'instagram',
    'tiktok',
    'youtube',
    'email',
  ];
  const result = { ...base };
  if (!incoming || typeof incoming !== 'object') return result;

  for (const key of platforms) {
    const entry = incoming[key];
    if (entry && typeof entry === 'object') {
      result[key] = {
        enabled: typeof entry.enabled === 'boolean' ? entry.enabled : base[key].enabled,
        url: typeof entry.url === 'string' ? entry.url.slice(0, 300) : base[key].url,
      };
    }
  }
  return result;
}

export function filterOrdersByQuery(orders: Order[], query: string): Order[] {
  const raw = (query || '').trim().toLowerCase();
  if (!raw) return orders;

  const explicitOrderNumber = raw.startsWith('#');
  const cleanNoHash = raw.replace(/^#+/, '').trim();
  const queryDigits = raw.replace(/\D/g, '');
  if (!cleanNoHash && !queryDigits) return orders;

  return orders.filter((order) => {
    const numStr = String(order.orderNumber);
    if (explicitOrderNumber) {
      return cleanNoHash ? numStr.includes(cleanNoHash) : true;
    }

    if (cleanNoHash && numStr.includes(cleanNoHash)) return true;

    const phoneDigits = (order.customerPhone || '').replace(/\D/g, '');
    if (queryDigits && phoneDigits.includes(queryDigits)) return true;

    if ((order.targetLabel || '').toLowerCase().includes(raw)) return true;
    if ((order.customerName || '').toLowerCase().includes(raw)) return true;
    return false;
  });
}
