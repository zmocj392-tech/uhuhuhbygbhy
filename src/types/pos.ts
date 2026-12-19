export type Language = 'ar' | 'en';

export type OrderSource = 'storefront' | 'kiosk' | 'pos';

export type OrderType = 'dine_in' | 'car' | 'takeaway' | 'delivery';

export type PaymentMethod = 'cash' | 'card' | 'transfer';

export type PaymentTiming = 'before' | 'after';

export type CustomerNameMode = 'hidden' | 'optional' | 'required';

export type OrderStatus = 'new' | 'preparing' | 'ready' | 'completed' | 'cancelled';

export type AppView = 'storefront' | 'kiosk' | 'pos' | 'products' | 'reports' | 'settings';

export type PaperWidth = '80mm' | '58mm';

export type AutoPrintMode = 'direct' | 'preview';

export type PrinterConnectionType = 'usb' | 'bluetooth' | 'wifi';

export type ProductLayout = 'grid' | 'horizontal';

export type SocialPlatform =
  | 'whatsapp'
  | 'telegram'
  | 'snapchat'
  | 'instagram'
  | 'tiktok'
  | 'youtube'
  | 'email';

export interface SocialLinkConfig {
  enabled: boolean;
  url: string;
}

export type SocialLinks = Record<SocialPlatform, SocialLinkConfig>;

export type ReportPeriod = 'daily' | 'weekly' | 'monthly' | 'all';

export interface StoreCategory {
  id: string;
  ar: string;
  en: string;
}

export interface Product {
  id: string;
  name: string;
  nameEn: string;
  description?: string;
  category: string;
  cost: number;
  price: number;
  imageUrl: string;
  available: boolean;
  prepMinutes: number;
  sku: string;
  sortOrder: number;
  featured: boolean;
  updatedAt?: string;
}

export interface OrderItem {
  productId: string;
  name: string;
  nameEn: string;
  unitPrice: number;
  unitCost: number;
  quantity: number;
  note?: string;
  lineTotal: number;
  lineCost: number;
}

export interface CartItem extends OrderItem {
  cartKey: string;
  imageUrl?: string;
  category?: string;
}

export interface Order {
  id: string;
  orderNumber: number;
  source: OrderSource;
  orderType: OrderType;
  tableNumber?: string;
  carCode?: string;
  carNumber?: string;
  deliveryAddress?: string;
  targetLabel: string;
  customerName?: string;
  customerPhone?: string;
  items: OrderItem[];
  subtotal: number;
  costTotal: number;
  total: number;
  paid: boolean;
  paymentMethod: PaymentMethod;
  status: OrderStatus;
  kitchenNote?: string;
  ownerId: string;
  printCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ThemePreset {
  id: string;
  labelAr: string;
  labelEn: string;
  bgColor: string;
  navColor: string;
  accentColor: string;
  accentText: string;
  welcomeBg: string;
  welcomeTitleColor: string;
  welcomeSubColor: string;
}

export interface StoreSettings {
  storeNameAr: string;
  storeNameEn: string;
  logoDataUrl: string;
  showWelcome: boolean;
  welcomeTitleAr: string;
  welcomeSubAr: string;
  welcomeTitleEn: string;
  welcomeSubEn: string;
  branchName: string;
  phone: string;
  currency: string;
  decimals: number;
  paperWidth: PaperWidth;
  autoPrintEnabled: boolean;
  autoPrintMode: AutoPrintMode;
  printerConnectionType: PrinterConnectionType;
  printerWifiHost: string;
  printerWifiPort: number;
  soundEnabled: boolean;
  receiptFooter: string;
  darkMode: boolean;
  bgColor: string;
  navColor: string;
  accentColor: string;
  accentText: string;
  welcomeBg: string;
  welcomeTitleColor: string;
  welcomeSubColor: string;
  adminLockEnabled: boolean;
  adminUsername: string;
  adminPassword: string;
  adminSlug: string;
  kioskSlug: string;
  enableTakeaway: boolean;
  enableDelivery: boolean;
  paymentTiming: PaymentTiming;
  enablePaymentMethodSelection: boolean;
  customerNameStorefront: CustomerNameMode;
  customerNameKiosk: CustomerNameMode;
  customerNamePos: CustomerNameMode;
  productLayout: ProductLayout;
  socialLinks: SocialLinks;
}

export interface PrintLogEntry {
  id: string;
  orderId: string;
  orderNumber: number;
  ticketType: 'kitchen' | 'receipt';
  source: OrderSource;
  trigger: 'auto' | 'manual';
  paperWidth: PaperWidth;
  printedAt: string;
  status: 'sent' | 'queued' | 'reprinted';
}

export const ORDER_TYPE_LABELS: Record<OrderType, { ar: string; en: string }> = {
  dine_in: { ar: 'داخل المحل', en: 'In-Store' },
  car: { ar: 'طلب سيارة', en: 'Car Order' },
  takeaway: { ar: 'سفري', en: 'Takeaway' },
  delivery: { ar: 'توصيل', en: 'Delivery' },
};

export const ORDER_SOURCE_LABELS: Record<OrderSource, { ar: string; en: string }> = {
  storefront: { ar: 'المتجر', en: 'Store' },
  kiosk: { ar: 'الآيباد', en: 'iPad Kiosk' },
  pos: { ar: 'الكاشير', en: 'Cashier' },
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, { ar: string; en: string }> = {
  cash: { ar: 'كاش', en: 'Cash' },
  card: { ar: 'بطاقة', en: 'Card' },
  transfer: { ar: 'تحويل بنكي', en: 'Transfer' },
};

export const ORDER_STATUS_LABELS: Record<OrderStatus, { ar: string; en: string }> = {
  new: { ar: 'جديد', en: 'New' },
  preparing: { ar: 'قيد التحضير', en: 'Preparing' },
  ready: { ar: 'جاهز', en: 'Ready' },
  completed: { ar: 'مكتمل', en: 'Completed' },
  cancelled: { ar: 'ملغي', en: 'Cancelled' },
};
