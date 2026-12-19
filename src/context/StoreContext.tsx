import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_SOCIAL_LINKS,
  DEFAULT_STORE_SETTINGS,
  SEED_PRODUCTS,
  createInitialSeedOrders,
} from '../data/seedCatalog';
import {
  Language,
  Order,
  OrderItem,
  OrderSource,
  OrderStatus,
  OrderType,
  PaymentMethod,
  PrintLogEntry,
  Product,
  StoreCategory,
  StoreSettings,
} from '../types/pos';
import {
  ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  testConnection,
} from '../lib/firebase';
import { playKitchenChime } from '../lib/audio';
import {
  sendEscPosText,
  startAutoPrinterDetection,
  triggerBrowserThermalPrint,
} from '../lib/printer';
import {
  buildTargetLabel,
  calculateOrderFinancials,
  canTransitionStatus,
  formatThermalTicketText,
  generateNextOrderNumber,
  mergeCatalogProducts,
  mergeSocialLinks,
  roundMoney,
} from '../utils/posLogic';

const STORAGE_KEYS = {
  lang: 'karak_pos_lang_v1',
  categories: 'karak_pos_categories_v1',
  products: 'karak_pos_products_v1',
  orders: 'karak_pos_orders_v1',
  settings: 'karak_pos_settings_v2',
  printLog: 'karak_pos_print_log_v1',
  printedIds: 'karak_pos_printed_ids_v1',
  deletedProductIds: 'karak_pos_deleted_products_v1',
  adminUnlocked: 'karak_pos_admin_unlocked_v1',
};

const BROADCAST_CHANNEL_NAME = 'karak_realtime_v1';

export interface PlaceOrderPayload {
  source: OrderSource;
  orderType: OrderType;
  tableNumber?: string;
  carCode?: string;
  carNumber?: string;
  deliveryAddress?: string;
  customerName?: string;
  customerPhone?: string;
  items: OrderItem[];
  paid?: boolean;
  paymentMethod: PaymentMethod;
  kitchenNote?: string;
}

interface ActivePrintJob {
  order: Order;
  ticketType: 'kitchen' | 'receipt';
  trigger: 'auto' | 'manual';
  silent?: boolean;
}

interface StoreContextValue {
  language: Language;
  setLanguage: (lang: Language) => void;
  toggleDarkMode: () => void;
  categories: StoreCategory[];
  addCategory: (ar: string, en: string) => void;
  deleteCategory: (id: string) => void;
  products: Product[];
  orders: Order[];
  settings: StoreSettings;
  printLog: PrintLogEntry[];
  activePrintJob: ActivePrintJob | null;
  editingOrder: Order | null;
  setEditingOrder: (order: Order | null) => void;
  lastCreatedOrder: Order | null;
  toastMessage: string | null;
  cloudStatus: 'local' | 'connected' | 'syncing';
  authReady: boolean;
  user: User | null;
  isStaffUser: boolean;
  isAdminUser: boolean;
  isAdminUnlocked: boolean;
  adminLoginModalOpen: boolean;
  setAdminLoginModalOpen: (open: boolean) => void;
  unlockAdmin: (username: string, password: string) => boolean;
  lockAdmin: () => void;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  seedDatabaseToCloud: () => Promise<void>;
  placeOrder: (payload: PlaceOrderPayload) => Promise<Order>;
  updateOrderStatus: (orderId: string, status: OrderStatus) => Promise<boolean>;
  toggleOrderPaid: (orderId: string) => Promise<void>;
  updateOrderPaymentMethod: (orderId: string, method: PaymentMethod) => Promise<void>;
  updateOrderItems: (orderId: string, items: OrderItem[], shouldPrint?: boolean) => Promise<void>;
  cancelOrder: (orderId: string) => Promise<void>;
  clearAllOrders: () => Promise<void>;
  upsertProduct: (product: Product) => Promise<void>;
  toggleProductAvailability: (productId: string) => Promise<void>;
  deleteProduct: (productId: string) => Promise<void>;
  updateSettings: (partial: Partial<StoreSettings>) => Promise<void>;
  printOrderTicket: (
    order: Order,
    ticketType: 'kitchen' | 'receipt',
    trigger?: 'auto' | 'manual',
    options?: { silent?: boolean },
  ) => void;
  closePrintPreview: () => void;
  executePhysicalPrint: (order: Order, ticketType: 'kitchen' | 'receipt') => Promise<void>;
  dismissToast: () => void;
  clearLastCreatedOrder: () => void;
  notify: (msg: string) => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

function loadJson<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function saveJson<T>(key: string, val: T): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // Storage quota full or unavailable
  }
}

function buildOrderId(): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `ord-${Date.now()}-${rand}`;
}

function safeCloudImageUrl(url: string): string {
  if (!url) return '';
  if (url.startsWith('data:') || url.length > 500) return '';
  return url.trim();
}

export const StoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<Language>(() => {
    if (typeof window === 'undefined') return 'ar';
    const saved = window.localStorage.getItem(STORAGE_KEYS.lang);
    return saved === 'en' ? 'en' : 'ar';
  });
  const [categories, setCategories] = useState<StoreCategory[]>(() =>
    loadJson<StoreCategory[]>(STORAGE_KEYS.categories, DEFAULT_CATEGORIES),
  );
  const [products, setProducts] = useState<Product[]>(() => {
    const stored = loadJson<Product[]>(STORAGE_KEYS.products, SEED_PRODUCTS);
    const deleted = new Set(loadJson<string[]>(STORAGE_KEYS.deletedProductIds, []));
    return mergeCatalogProducts({
      seedProducts: SEED_PRODUCTS,
      localProducts: stored,
      cloudProducts: [],
      deletedIds: deleted,
      knownCloudIds: new Set<string>(),
    });
  });
  const [orders, setOrders] = useState<Order[]>(() =>
    loadJson<Order[]>(STORAGE_KEYS.orders, createInitialSeedOrders()),
  );
  const [settings, setSettings] = useState<StoreSettings>(() => {
    const saved = loadJson<Partial<StoreSettings>>(STORAGE_KEYS.settings, {});
    return {
      ...DEFAULT_STORE_SETTINGS,
      ...saved,
      socialLinks: mergeSocialLinks(DEFAULT_SOCIAL_LINKS, saved.socialLinks),
    };
  });
  const [printLog, setPrintLog] = useState<PrintLogEntry[]>(() =>
    loadJson<PrintLogEntry[]>(STORAGE_KEYS.printLog, []),
  );
  const [activePrintJob, setActivePrintJob] = useState<ActivePrintJob | null>(null);
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [lastCreatedOrder, setLastCreatedOrder] = useState<Order | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [cloudStatus, setCloudStatus] = useState<'local' | 'connected' | 'syncing'>('local');
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [isStaffUser, setIsStaffUser] = useState(false);
  const [isAdminUser, setIsAdminUser] = useState(false);
  const [isAdminUnlocked, setIsAdminUnlocked] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.sessionStorage.getItem(STORAGE_KEYS.adminUnlocked) === 'true';
  });
  const [adminLoginModalOpen, setAdminLoginModalOpen] = useState(false);

  const printedIdsRef = useRef<Set<string>>(
    new Set(loadJson<string[]>(STORAGE_KEYS.printedIds, ['ord-cafe-101', 'ord-cafe-102', 'ord-cafe-103'])),
  );
  const deletedProductIdsRef = useRef<Set<string>>(
    new Set(loadJson<string[]>(STORAGE_KEYS.deletedProductIds, [])),
  );
  const knownCloudProductIdsRef = useRef<Set<string>>(new Set());
  const productsRef = useRef<Product[]>(products);
  const ordersRef = useRef<Order[]>(orders);
  const settingsRef = useRef<StoreSettings>(settings);
  const languageRef = useRef<Language>(language);
  const isAdminUnlockedRef = useRef<boolean>(isAdminUnlocked);
  const isStaffUserRef = useRef<boolean>(isStaffUser);
  const channelRef = useRef<BroadcastChannel | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const silentPrintTimerRef = useRef<number | null>(null);
  const initialOrdersSnapshotHandledRef = useRef(false);

  productsRef.current = products;
  ordersRef.current = orders;
  settingsRef.current = settings;
  languageRef.current = language;
  isAdminUnlockedRef.current = isAdminUnlocked;
  isStaffUserRef.current = isStaffUser;

  const notify = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 3600);
  }, []);

  const dismissToast = useCallback(() => {
    setToastMessage(null);
  }, []);

  const clearLastCreatedOrder = useCallback(() => {
    setLastCreatedOrder(null);
  }, []);

  const closePrintPreview = useCallback(() => {
    setActivePrintJob(null);
  }, []);

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(STORAGE_KEYS.lang, lang);
    }
  }, []);

  // Apply lang/dir to documentElement
  useEffect(() => {
    document.documentElement.lang = language;
    document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
  }, [language]);

  // Silently auto-detect previously paired USB/Bluetooth printers and watch plug/unplug events
  useEffect(() => {
    startAutoPrinterDetection();
  }, []);

  // Apply dark mode + dynamic CSS theme tokens
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', Boolean(settings.darkMode));
    root.style.setProperty('--theme-bg', settings.darkMode ? '#0b1120' : settings.bgColor);
    root.style.setProperty('--theme-nav', settings.navColor);
    root.style.setProperty('--theme-accent', settings.accentColor);
    root.style.setProperty('--theme-accent-text', settings.accentText);
    root.style.setProperty('--theme-welcome-bg', settings.welcomeBg);
    root.style.setProperty('--theme-welcome-title', settings.welcomeTitleColor);
    root.style.setProperty('--theme-welcome-sub', settings.welcomeSubColor);
  }, [settings]);

  // Persist local state
  useEffect(() => {
    saveJson(STORAGE_KEYS.categories, categories);
  }, [categories]);

  useEffect(() => {
    saveJson(STORAGE_KEYS.products, products);
  }, [products]);

  useEffect(() => {
    saveJson(STORAGE_KEYS.orders, orders);
  }, [orders]);

  useEffect(() => {
    saveJson(STORAGE_KEYS.settings, settings);
  }, [settings]);

  useEffect(() => {
    saveJson(STORAGE_KEYS.printLog, printLog.slice(0, 60));
  }, [printLog]);

  const recordPrintLog = useCallback(
    (order: Order, ticketType: 'kitchen' | 'receipt', trigger: 'auto' | 'manual', status: PrintLogEntry['status']) => {
      const entry: PrintLogEntry = {
        id: `prt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        orderId: order.id,
        orderNumber: order.orderNumber,
        ticketType,
        source: order.source,
        trigger,
        paperWidth: settingsRef.current.paperWidth,
        printedAt: new Date().toISOString(),
        status,
      };
      setPrintLog((prev) => [entry, ...prev].slice(0, 60));
    },
    [],
  );

  const printOrderTicket = useCallback(
    (
      order: Order,
      ticketType: 'kitchen' | 'receipt',
      trigger: 'auto' | 'manual' = 'manual',
      options?: { silent?: boolean },
    ) => {
      const currentSettings = settingsRef.current;
      const silent = Boolean(options?.silent);
      const isReprint = printedIdsRef.current.has(order.id) && trigger === 'manual' && ticketType === 'kitchen';

      if (silentPrintTimerRef.current) {
        window.clearTimeout(silentPrintTimerRef.current);
        silentPrintTimerRef.current = null;
      }

      setActivePrintJob({ order, ticketType, trigger, silent });
      recordPrintLog(
        order,
        ticketType,
        trigger,
        isReprint
          ? 'reprinted'
          : silent || currentSettings.autoPrintMode === 'direct'
            ? 'sent'
            : 'queued',
      );

      if (ticketType === 'kitchen') {
        printedIdsRef.current.add(order.id);
        saveJson(STORAGE_KEYS.printedIds, Array.from(printedIdsRef.current).slice(-200));

        setOrders((prev) =>
          prev.map((o) =>
            o.id === order.id ? { ...o, printCount: o.printCount + 1 } : o,
          ),
        );

        if (isStaffUser && auth.currentUser) {
          updateDoc(doc(db, 'orders', order.id), {
            printCount: order.printCount + 1,
            updatedAt: serverTimestamp(),
          }).catch(() => {});
        }
      }

      if (trigger === 'auto' && currentSettings.soundEnabled) {
        playKitchenChime();
      }

      if (trigger === 'manual' || silent || currentSettings.autoPrintMode === 'direct') {
        const text = formatThermalTicketText(order, currentSettings);
        sendEscPosText(text, {
          type: currentSettings.printerConnectionType || 'usb',
          wifiHost: currentSettings.printerWifiHost,
          wifiPort: currentSettings.printerWifiPort,
        }).then((sentDirect) => {
          if (!sentDirect) {
            triggerBrowserThermalPrint(currentSettings.paperWidth);
          }
        });
      }

      if (silent) {
        silentPrintTimerRef.current = window.setTimeout(() => {
          setActivePrintJob((prev) =>
            prev && prev.silent && prev.order.id === order.id ? null : prev,
          );
          silentPrintTimerRef.current = null;
        }, 1800);
      }
    },
    [isStaffUser, recordPrintLog],
  );

  const executePhysicalPrint = useCallback(
    async (order: Order, ticketType: 'kitchen' | 'receipt') => {
      const currentSettings = settingsRef.current;
      const text = formatThermalTicketText(order, currentSettings);
      const sentDirect = await sendEscPosText(text, {
        type: currentSettings.printerConnectionType || 'usb',
        wifiHost: currentSettings.printerWifiHost,
        wifiPort: currentSettings.printerWifiPort,
      });
      if (!sentDirect) {
        triggerBrowserThermalPrint(currentSettings.paperWidth);
      }
      recordPrintLog(order, ticketType, 'manual', 'sent');
      notify(
        languageRef.current === 'en'
          ? `Order #${order.orderNumber} sent to thermal printer (${currentSettings.paperWidth}).`
          : `تم إرسال الطلب #${order.orderNumber} إلى الطابعة الحرارية (${currentSettings.paperWidth}).`,
      );
    },
    [notify, recordPrintLog],
  );

  const handleIncomingNewOrderAutoPrint = useCallback(
    (order: Order, options?: { forceSilent?: boolean; allowUnauthenticated?: boolean }) => {
      if (order.status !== 'new') return;
      if (printedIdsRef.current.has(order.id)) return;
      const canPrintHere =
        Boolean(options?.allowUnauthenticated) ||
        isAdminUnlockedRef.current ||
        isStaffUserRef.current ||
        !settingsRef.current.adminLockEnabled;
      if (!canPrintHere) return;
      if (!settingsRef.current.autoPrintEnabled) {
        if (settingsRef.current.soundEnabled) playKitchenChime();
        return;
      }
      printOrderTicket(order, 'kitchen', 'auto', {
        silent: Boolean(options?.forceSilent) || order.source === 'kiosk',
      });
    },
    [printOrderTicket],
  );

  // Startup connection validation & cross-tab real-time broadcast bus
  useEffect(() => {
    testConnection();

    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(BROADCAST_CHANNEL_NAME);
      channelRef.current = ch;
      ch.onmessage = (event) => {
        const data = event.data as
          | { type: 'NEW_ORDER'; order: Order }
          | { type: 'ORDER_UPDATE'; order: Order }
          | { type: 'ORDERS_CLEAR' }
          | { type: 'CATEGORIES_SYNC'; categories: StoreCategory[] }
          | { type: 'PRODUCTS_SYNC'; products: Product[] }
          | { type: 'SETTINGS_SYNC'; settings: StoreSettings };

        if (data?.type === 'NEW_ORDER') {
          setOrders((prev) => {
            if (prev.some((o) => o.id === data.order.id)) return prev;
            return [data.order, ...prev];
          });
          handleIncomingNewOrderAutoPrint(data.order);
        } else if (data?.type === 'ORDER_UPDATE') {
          setOrders((prev) => prev.map((o) => (o.id === data.order.id ? data.order : o)));
        } else if (data?.type === 'ORDERS_CLEAR') {
          setOrders([]);
        } else if (data?.type === 'CATEGORIES_SYNC') {
          setCategories(data.categories);
        } else if (data?.type === 'PRODUCTS_SYNC') {
          setProducts(data.products);
        } else if (data?.type === 'SETTINGS_SYNC') {
          setSettings(data.settings);
        }
      };
      return () => {
        ch.close();
        channelRef.current = null;
      };
    }
  }, [handleIncomingNewOrderAutoPrint]);

  // Firebase Auth listener & role check
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      if (currentUser && currentUser.emailVerified) {
        if (currentUser.email === ADMIN_EMAIL) {
          setIsAdminUser(true);
          setIsStaffUser(true);
        } else {
          try {
            const staffDoc = await getDoc(doc(db, 'staff', currentUser.uid));
            if (staffDoc.exists() && staffDoc.data().active === true) {
              setIsStaffUser(true);
              setIsAdminUser(staffDoc.data().role === 'admin');
            } else {
              setIsStaffUser(false);
              setIsAdminUser(false);
            }
          } catch {
            setIsStaffUser(false);
            setIsAdminUser(false);
          }
        }
      } else {
        setIsStaffUser(false);
        setIsAdminUser(false);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Firestore real-time catalog & settings (public zero-PII reads)
  useEffect(() => {
    if (!authReady) return;

    const prodQuery = query(collection(db, 'products'), orderBy('sortOrder', 'asc'), limit(100));
    const unsubProducts = onSnapshot(
      prodQuery,
      (snap) => {
        if (!snap.empty) {
          const loaded: Product[] = snap.docs.map((d) => {
            const data = d.data();
            return {
              id: d.id,
              name: String(data.name || ''),
              nameEn: String(data.nameEn || data.name || ''),
              description: String(data.description || ''),
              category: String(data.category || 'chai'),
              cost: Number(data.cost || 0),
              price: Number(data.price || 0),
              imageUrl: String(data.imageUrl || ''),
              available: Boolean(data.available),
              prepMinutes: Number(data.prepMinutes || 5),
              sku: String(data.sku || 'ITM-001'),
              sortOrder: Number(data.sortOrder || 0),
              featured: Boolean(data.featured),
              updatedAt: data.updatedAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
            };
          });
          setProducts((prev) => {
            const merged = mergeCatalogProducts({
              seedProducts: SEED_PRODUCTS,
              localProducts: prev,
              cloudProducts: loaded,
              deletedIds: deletedProductIdsRef.current,
              knownCloudIds: knownCloudProductIdsRef.current,
            });
            knownCloudProductIdsRef.current = new Set(loaded.map((p) => p.id));
            return merged;
          });
          setCloudStatus('connected');
        }
      },
      () => {},
    );

    const unsubSettings = onSnapshot(
      doc(db, 'settings', 'store'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data();
          setSettings((prev) => ({
            ...prev,
            storeNameAr: String(data.storeNameAr || data.storeName || prev.storeNameAr),
            storeNameEn: String(data.storeNameEn || prev.storeNameEn),
            branchName: String(data.branchName || prev.branchName),
            phone: String(data.phone || prev.phone),
            currency: String(data.currency || prev.currency),
            decimals: Number.isFinite(Number(data.decimals)) ? Number(data.decimals) : prev.decimals,
            paperWidth: data.paperWidth === '58mm' ? '58mm' : '80mm',
            autoPrintEnabled: Boolean(data.autoPrintEnabled ?? prev.autoPrintEnabled),
            soundEnabled: Boolean(data.soundEnabled ?? prev.soundEnabled),
            receiptFooter: String(data.receiptFooter || prev.receiptFooter),
            enableTakeaway:
              typeof data.enableTakeaway === 'boolean' ? data.enableTakeaway : prev.enableTakeaway,
            enableDelivery:
              typeof data.enableDelivery === 'boolean' ? data.enableDelivery : prev.enableDelivery,
            paymentTiming:
              data.paymentTiming === 'before' || data.paymentTiming === 'after'
                ? data.paymentTiming
                : prev.paymentTiming,
            enablePaymentMethodSelection:
              typeof data.enablePaymentMethodSelection === 'boolean'
                ? data.enablePaymentMethodSelection
                : prev.enablePaymentMethodSelection,
            customerNameStorefront:
              data.customerNameStorefront === 'hidden' ||
              data.customerNameStorefront === 'optional' ||
              data.customerNameStorefront === 'required'
                ? data.customerNameStorefront
                : prev.customerNameStorefront,
            customerNameKiosk:
              data.customerNameKiosk === 'hidden' ||
              data.customerNameKiosk === 'optional' ||
              data.customerNameKiosk === 'required'
                ? data.customerNameKiosk
                : prev.customerNameKiosk,
            customerNamePos:
              data.customerNamePos === 'hidden' ||
              data.customerNamePos === 'optional' ||
              data.customerNamePos === 'required'
                ? data.customerNamePos
                : prev.customerNamePos,
            productLayout:
              data.productLayout === 'horizontal' || data.productLayout === 'grid'
                ? data.productLayout
                : prev.productLayout,
            socialLinks:
              data.socialLinks && typeof data.socialLinks === 'object'
                ? mergeSocialLinks(prev.socialLinks || DEFAULT_SOCIAL_LINKS, data.socialLinks)
                : prev.socialLinks,
          }));
        }
      },
      () => {},
    );

    return () => {
      unsubProducts();
      unsubSettings();
    };
  }, [authReady]);

  // Firestore real-time orders listener for verified staff/admin
  useEffect(() => {
    if (!authReady || !user || !isStaffUser) return;
    initialOrdersSnapshotHandledRef.current = false;

    const ordQuery = query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(120));
    const unsubOrders = onSnapshot(
      ordQuery,
      (snap) => {
        setCloudStatus('connected');
        if (snap.empty) {
          initialOrdersSnapshotHandledRef.current = true;
          return;
        }

        const cloudOrders: Order[] = snap.docs.map((d) => {
          const data = d.data();
          const orderType: OrderType =
            data.orderType === 'car' || data.orderType === 'takeaway' || data.orderType === 'delivery'
              ? data.orderType
              : 'dine_in';
          return {
            id: d.id,
            orderNumber: Number(data.orderNumber || 1),
            source: data.source || 'storefront',
            orderType,
            tableNumber: data.tableNumber ? String(data.tableNumber) : undefined,
            carCode: data.carCode ? String(data.carCode) : undefined,
            carNumber: data.carNumber ? String(data.carNumber) : undefined,
            deliveryAddress: data.deliveryAddress ? String(data.deliveryAddress) : undefined,
            targetLabel: String(
              data.targetLabel ||
                buildTargetLabel(
                  orderType,
                  data.tableNumber,
                  data.carCode,
                  data.carNumber,
                  'ar',
                  data.deliveryAddress,
                ),
            ),
            customerPhone: data.customerPhone ? String(data.customerPhone) : undefined,
            items: Array.isArray(data.items) ? data.items : [],
            subtotal: Number(data.subtotal || 0),
            costTotal: Number(data.costTotal || 0),
            total: Number(data.total || 0),
            paid: Boolean(data.paid),
            paymentMethod: data.paymentMethod === 'card' || data.paymentMethod === 'transfer' ? data.paymentMethod : 'cash',
            status: data.status || 'new',
            kitchenNote: data.kitchenNote ? String(data.kitchenNote) : undefined,
            ownerId: String(data.ownerId || 'guest'),
            printCount: Number(data.printCount || 0),
            createdAt: data.createdAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
            updatedAt: data.updatedAt?.toDate?.()?.toISOString?.() || new Date().toISOString(),
          };
        });

        setOrders(cloudOrders);

        if (!initialOrdersSnapshotHandledRef.current) {
          cloudOrders.forEach((o) => printedIdsRef.current.add(o.id));
          initialOrdersSnapshotHandledRef.current = true;
        } else {
          snap.docChanges().forEach((change) => {
            if (change.type === 'added') {
              const incoming = cloudOrders.find((o) => o.id === change.doc.id);
              if (incoming && incoming.status === 'new') {
                handleIncomingNewOrderAutoPrint(incoming);
              }
            }
          });
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'orders');
      },
    );

    return unsubOrders;
  }, [authReady, user, isStaffUser, handleIncomingNewOrderAutoPrint]);

  const unlockAdmin = useCallback((username: string, password: string): boolean => {
    const s = settingsRef.current;
    if (username.trim() === s.adminUsername && password === s.adminPassword) {
      setIsAdminUnlocked(true);
      setAdminLoginModalOpen(false);
      if (typeof window !== 'undefined') {
        window.sessionStorage.setItem(STORAGE_KEYS.adminUnlocked, 'true');
      }
      notify(languageRef.current === 'en' ? 'Admin access unlocked.' : 'تم فتح لوحة الإدارة بنجاح.');
      return true;
    }
    return false;
  }, [notify]);

  const lockAdmin = useCallback(() => {
    setIsAdminUnlocked(false);
    if (typeof window !== 'undefined') {
      window.sessionStorage.removeItem(STORAGE_KEYS.adminUnlocked);
    }
    notify(languageRef.current === 'en' ? 'Admin panel locked.' : 'تم قفل لوحة الإدارة.');
  }, [notify]);

  const signInWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      notify(
        languageRef.current === 'en'
          ? 'Signed in and cloud sync enabled.'
          : 'تم تسجيل الدخول وتفعيل المزامنة السحابية.',
      );
    } catch {
      notify(
        languageRef.current === 'en'
          ? 'Sign-in cancelled or blocked.'
          : 'تم إلغاء تسجيل الدخول أو تعذر فتح نافذة المصادقة.',
      );
    }
  }, [notify]);

  const signOutUser = useCallback(async () => {
    await firebaseSignOut(auth);
    setCloudStatus('local');
    notify(languageRef.current === 'en' ? 'Signed out.' : 'تم تسجيل الخروج بنجاح.');
  }, [notify]);

  const seedDatabaseToCloud = useCallback(async () => {
    if (!auth.currentUser || !isAdminUser) {
      notify(
        languageRef.current === 'en'
          ? 'Sign in with admin Google account first.'
          : 'يرجى تسجيل الدخول بحساب المدير لتهيئة قاعدة البيانات السحابية.',
      );
      return;
    }
    setCloudStatus('syncing');
    try {
      const batch = writeBatch(db);
      for (const p of products) {
        batch.set(doc(db, 'products', p.id), {
          name: p.name.slice(0, 100),
          nameEn: p.nameEn.slice(0, 100),
          description: (p.description || '').slice(0, 320),
          category: p.category.slice(0, 40),
          cost: roundMoney(p.cost, settingsRef.current.decimals),
          price: roundMoney(p.price, settingsRef.current.decimals),
          imageUrl: safeCloudImageUrl(p.imageUrl),
          available: p.available,
          prepMinutes: p.prepMinutes,
          sku: p.sku.toUpperCase().slice(0, 32),
          sortOrder: p.sortOrder,
          featured: p.featured,
          updatedAt: serverTimestamp(),
        });
      }
      batch.set(doc(db, 'settings', 'store'), {
        storeNameAr: settingsRef.current.storeNameAr.slice(0, 80),
        storeNameEn: settingsRef.current.storeNameEn.slice(0, 80),
        branchName: settingsRef.current.branchName.slice(0, 80),
        phone: settingsRef.current.phone.slice(0, 32),
        currency: settingsRef.current.currency.slice(0, 12),
        decimals: settingsRef.current.decimals,
        paperWidth: settingsRef.current.paperWidth,
        autoPrintEnabled: settingsRef.current.autoPrintEnabled,
        soundEnabled: settingsRef.current.soundEnabled,
        receiptFooter: settingsRef.current.receiptFooter.slice(0, 160),
        enableTakeaway: Boolean(settingsRef.current.enableTakeaway),
        enableDelivery: Boolean(settingsRef.current.enableDelivery),
        paymentTiming: settingsRef.current.paymentTiming === 'before' ? 'before' : 'after',
        enablePaymentMethodSelection: Boolean(settingsRef.current.enablePaymentMethodSelection),
        customerNameStorefront: settingsRef.current.customerNameStorefront || 'optional',
        customerNameKiosk: settingsRef.current.customerNameKiosk || 'optional',
        customerNamePos: settingsRef.current.customerNamePos || 'optional',
        productLayout: settingsRef.current.productLayout === 'horizontal' ? 'horizontal' : 'grid',
        socialLinks: mergeSocialLinks(DEFAULT_SOCIAL_LINKS, settingsRef.current.socialLinks),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setCloudStatus('connected');
      notify(
        languageRef.current === 'en'
          ? 'Catalog and store settings synced to Firestore.'
          : 'تم رفع القائمة وإعدادات المتجر إلى قاعدة البيانات بنجاح.',
      );
    } catch (err) {
      setCloudStatus('local');
      handleFirestoreError(err, OperationType.WRITE, 'products');
    }
  }, [isAdminUser, notify, products]);

  const addCategory = useCallback(
    (ar: string, en: string) => {
      const cleanAr = ar.trim();
      const cleanEn = en.trim();
      if (!cleanAr || !cleanEn) return;
      const id = `cat_${Date.now()}`;
      const next = [...categories, { id, ar: cleanAr, en: cleanEn }];
      setCategories(next);
      channelRef.current?.postMessage({ type: 'CATEGORIES_SYNC', categories: next });
      notify(languageRef.current === 'en' ? 'Category added.' : 'تمت إضافة القسم بنجاح.');
    },
    [categories, notify],
  );

  const deleteCategory = useCallback(
    (id: string) => {
      if (categories.length <= 1) {
        notify(languageRef.current === 'en' ? 'At least one category must remain.' : 'يجب إبقاء قسم واحد على الأقل.');
        return;
      }
      const next = categories.filter((c) => c.id !== id);
      setCategories(next);
      channelRef.current?.postMessage({ type: 'CATEGORIES_SYNC', categories: next });
      notify(languageRef.current === 'en' ? 'Category deleted.' : 'تم حذف القسم.');
    },
    [categories, notify],
  );

  const placeOrder = useCallback(
    async (payload: PlaceOrderPayload): Promise<Order> => {
      const nowIso = new Date().toISOString();
      const orderId = buildOrderId();
      const nextNum = generateNextOrderNumber(ordersRef.current);
      const ownerId = auth.currentUser?.uid || 'guest';
      const decimals = settingsRef.current.decimals;

      const sanitizedItems: OrderItem[] = payload.items.slice(0, 40).map((it) => {
        const qty = Math.max(1, Math.min(99, Math.floor(it.quantity)));
        const unitPrice = roundMoney(Math.max(0, Number(it.unitPrice) || 0), decimals);
        const unitCost = roundMoney(Math.max(0, Number(it.unitCost) || 0), decimals);
        return {
          productId: it.productId.slice(0, 128),
          name: it.name.slice(0, 120),
          nameEn: (it.nameEn || it.name).slice(0, 120),
          unitPrice,
          unitCost,
          quantity: qty,
          ...(it.note ? { note: it.note.slice(0, 200) } : {}),
          lineTotal: roundMoney(unitPrice * qty, decimals),
          lineCost: roundMoney(unitCost * qty, decimals),
        };
      });

      const financials = calculateOrderFinancials(sanitizedItems, decimals);
      const targetLabel = buildTargetLabel(
        payload.orderType,
        payload.tableNumber,
        payload.carCode,
        payload.carNumber,
        'ar',
        payload.deliveryAddress,
      );

      const newOrder: Order = {
        id: orderId,
        orderNumber: nextNum,
        source: payload.source,
        orderType: payload.orderType,
        ...(payload.tableNumber ? { tableNumber: payload.tableNumber.trim().slice(0, 20) } : {}),
        ...(payload.carCode ? { carCode: payload.carCode.trim().toUpperCase().slice(0, 10) } : {}),
        ...(payload.carNumber ? { carNumber: payload.carNumber.trim().slice(0, 20) } : {}),
        ...(payload.deliveryAddress ? { deliveryAddress: payload.deliveryAddress.trim().slice(0, 200) } : {}),
        targetLabel,
        ...(payload.customerName?.trim()
          ? { customerName: payload.customerName.trim().slice(0, 80) }
          : {}),
        ...(payload.customerPhone ? { customerPhone: payload.customerPhone.trim().slice(0, 32) } : {}),
        items: sanitizedItems,
        subtotal: financials.subtotal,
        costTotal: financials.costTotal,
        total: financials.total,
        paid: Boolean(payload.paid),
        paymentMethod: payload.paymentMethod,
        status: 'new',
        ...(payload.kitchenNote ? { kitchenNote: payload.kitchenNote.trim().slice(0, 300) } : {}),
        ownerId,
        printCount: 0,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      setOrders((prev) => [newOrder, ...prev]);
      setLastCreatedOrder(newOrder);
      channelRef.current?.postMessage({ type: 'NEW_ORDER', order: newOrder });

      // Sync to Firestore when possible
      try {
        const batch = writeBatch(db);
        const orderDocData: Record<string, unknown> = {
          orderNumber: newOrder.orderNumber,
          source: newOrder.source,
          orderType: newOrder.orderType,
          targetLabel: newOrder.targetLabel,
          items: newOrder.items,
          subtotal: newOrder.subtotal,
          costTotal: newOrder.costTotal,
          total: newOrder.total,
          paid: newOrder.paid,
          paymentMethod: newOrder.paymentMethod,
          status: 'new',
          ownerId,
          printCount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (newOrder.tableNumber) orderDocData.tableNumber = newOrder.tableNumber;
        if (newOrder.carCode) orderDocData.carCode = newOrder.carCode;
        if (newOrder.carNumber) orderDocData.carNumber = newOrder.carNumber;
        if (newOrder.deliveryAddress) orderDocData.deliveryAddress = newOrder.deliveryAddress;
        if (newOrder.kitchenNote) orderDocData.kitchenNote = newOrder.kitchenNote;

        batch.set(doc(db, 'orders', orderId), orderDocData);
        batch.set(doc(db, 'orderStatus', orderId), {
          orderNumber: newOrder.orderNumber,
          status: 'new',
          source: newOrder.source,
          orderType: newOrder.orderType,
          itemCount: sanitizedItems.reduce((s, i) => s + i.quantity, 0),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        if (newOrder.customerPhone || newOrder.customerName) {
          batch.set(doc(db, 'orders', orderId, 'customer', 'info'), {
            customerName: (newOrder.customerName || newOrder.targetLabel).slice(0, 100),
            ...(newOrder.customerPhone ? { customerPhone: newOrder.customerPhone } : {}),
            ownerId,
          });
        }
        await batch.commit();
        setCloudStatus('connected');
      } catch (err) {
        console.warn('Order persisted locally; cloud sync skipped:', err);
      }

      // Print automatically on POS, iPad Kiosk (silently without popup), or inside Admin/Cashier sessions.
      // Never pop print dialogs on customer storefront devices.
      const isKioskOrder = payload.source === 'kiosk';
      const shouldAutoPrintHere =
        payload.source === 'pos' ||
        isKioskOrder ||
        isAdminUnlockedRef.current ||
        isStaffUserRef.current ||
        !settingsRef.current.adminLockEnabled;
      if (shouldAutoPrintHere) {
        if (settingsRef.current.autoPrintEnabled) {
          handleIncomingNewOrderAutoPrint(newOrder, {
            forceSilent: isKioskOrder,
            allowUnauthenticated: isKioskOrder,
          });
        } else if (settingsRef.current.soundEnabled) {
          playKitchenChime();
        }
      }

      if (payload.source === 'pos') {
        notify(
          languageRef.current === 'en'
            ? `Order #${newOrder.orderNumber} saved.`
            : `تم تسجيل الطلب #${newOrder.orderNumber} بنجاح.`,
        );
      } else {
        notify(
          languageRef.current === 'en'
            ? `Order #${newOrder.orderNumber} received successfully.`
            : `تم استلام طلبك بنجاح — رقم الطلب #${newOrder.orderNumber}`,
        );
      }
      return newOrder;
    },
    [handleIncomingNewOrderAutoPrint, notify],
  );

  const persistOrderUpdate = useCallback((updated: Order) => {
    setOrders((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
    channelRef.current?.postMessage({ type: 'ORDER_UPDATE', order: updated });
  }, []);

  const updateOrderStatus = useCallback(
    async (orderId: string, nextStatus: OrderStatus): Promise<boolean> => {
      const target = ordersRef.current.find((o) => o.id === orderId);
      if (!target) return false;
      if (!canTransitionStatus(target.status, nextStatus, isAdminUser || !user)) {
        notify(
          languageRef.current === 'en'
            ? 'Cannot revert completed/cancelled order.'
            : 'لا يمكن الرجوع بحالة طلب مكتمل أو ملغي إلا بصلاحية المدير.',
        );
        return false;
      }

      const updated: Order = { ...target, status: nextStatus, updatedAt: new Date().toISOString() };
      persistOrderUpdate(updated);

      if (isStaffUser && auth.currentUser) {
        try {
          const batch = writeBatch(db);
          batch.update(doc(db, 'orders', orderId), {
            status: nextStatus,
            updatedAt: serverTimestamp(),
          });
          batch.update(doc(db, 'orderStatus', orderId), {
            status: nextStatus,
            updatedAt: serverTimestamp(),
          });
          await batch.commit();
        } catch (err) {
          console.warn('Status cloud sync skipped:', err);
        }
      }
      return true;
    },
    [isAdminUser, isStaffUser, notify, persistOrderUpdate, user],
  );

  const toggleOrderPaid = useCallback(
    async (orderId: string) => {
      const target = ordersRef.current.find((o) => o.id === orderId);
      if (!target) return;
      const updated: Order = { ...target, paid: !target.paid, updatedAt: new Date().toISOString() };
      persistOrderUpdate(updated);

      if (isStaffUser && auth.currentUser) {
        try {
          await updateDoc(doc(db, 'orders', orderId), {
            paid: updated.paid,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          console.warn('Paid cloud sync skipped:', err);
        }
      }
      notify(
        updated.paid
          ? languageRef.current === 'en'
            ? `Order #${updated.orderNumber} marked PAID.`
            : `تم تسجيل الطلب #${updated.orderNumber} كمدفوع.`
          : languageRef.current === 'en'
            ? `Order #${updated.orderNumber} marked UNPAID.`
            : `تم تسجيل الطلب #${updated.orderNumber} كغير مدفوع.`,
      );
    },
    [isStaffUser, notify, persistOrderUpdate],
  );

  const updateOrderPaymentMethod = useCallback(
    async (orderId: string, method: PaymentMethod) => {
      const target = ordersRef.current.find((o) => o.id === orderId);
      if (!target) return;
      const updated: Order = { ...target, paymentMethod: method, updatedAt: new Date().toISOString() };
      persistOrderUpdate(updated);

      if (isStaffUser && auth.currentUser) {
        try {
          await updateDoc(doc(db, 'orders', orderId), {
            paymentMethod: method,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          console.warn('Payment method cloud sync skipped:', err);
        }
      }
    },
    [isStaffUser, persistOrderUpdate],
  );

  const updateOrderItems = useCallback(
    async (orderId: string, items: OrderItem[], shouldPrint = false) => {
      const target = ordersRef.current.find((o) => o.id === orderId);
      if (!target) return;
      const decimals = settingsRef.current.decimals;
      const financials = calculateOrderFinancials(items, decimals);
      const updated: Order = {
        ...target,
        items,
        subtotal: financials.subtotal,
        costTotal: financials.costTotal,
        total: financials.total,
        updatedAt: new Date().toISOString(),
      };
      persistOrderUpdate(updated);
      setEditingOrder(null);

      if (isStaffUser && auth.currentUser) {
        try {
          await updateDoc(doc(db, 'orders', orderId), {
            items: updated.items,
            subtotal: updated.subtotal,
            costTotal: updated.costTotal,
            total: updated.total,
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          console.warn('Order items cloud sync skipped:', err);
        }
      }

      if (shouldPrint) {
        printOrderTicket(updated, 'kitchen', 'manual');
      } else {
        notify(
          languageRef.current === 'en'
            ? `Order #${updated.orderNumber} updated.`
            : `تم تحديث الفاتورة #${updated.orderNumber} بنجاح.`,
        );
      }
    },
    [isStaffUser, notify, persistOrderUpdate, printOrderTicket],
  );

  const cancelOrder = useCallback(
    async (orderId: string) => {
      await updateOrderStatus(orderId, 'cancelled');
      notify(languageRef.current === 'en' ? 'Order cancelled.' : 'تم إلغاء الطلب.');
    },
    [notify, updateOrderStatus],
  );

  const clearAllOrders = useCallback(async () => {
    setOrders([]);
    channelRef.current?.postMessage({ type: 'ORDERS_CLEAR' });
    notify(
      languageRef.current === 'en'
        ? 'Monthly invoices cleared.'
        : 'تم تصفير الفواتير وبدء شهر جديد بنجاح.',
    );
  }, [notify]);

  const upsertProduct = useCallback(
    async (product: Product) => {
      if (deletedProductIdsRef.current.has(product.id)) {
        deletedProductIdsRef.current.delete(product.id);
        saveJson(STORAGE_KEYS.deletedProductIds, Array.from(deletedProductIdsRef.current));
      }

      const current = productsRef.current;
      const updatedList = (() => {
        const exists = current.some((p) => p.id === product.id);
        if (exists) return current.map((p) => (p.id === product.id ? product : p));
        return [...current, product];
      })();

      productsRef.current = updatedList;
      setProducts(updatedList);
      channelRef.current?.postMessage({ type: 'PRODUCTS_SYNC', products: updatedList });

      if (isStaffUser && auth.currentUser) {
        try {
          const batch = writeBatch(db);
          const toSync = updatedList.filter(
            (p) => p.id === product.id || !knownCloudProductIdsRef.current.has(p.id),
          );
          for (const item of toSync) {
            batch.set(doc(db, 'products', item.id), {
              name: item.name.trim().slice(0, 100),
              nameEn: item.nameEn.trim().slice(0, 100),
              description: (item.description || '').trim().slice(0, 320),
              category: item.category.slice(0, 40),
              cost: roundMoney(item.cost, settingsRef.current.decimals),
              price: roundMoney(item.price, settingsRef.current.decimals),
              imageUrl: safeCloudImageUrl(item.imageUrl),
              available: item.available,
              prepMinutes: item.prepMinutes,
              sku: item.sku.trim().toUpperCase().slice(0, 32),
              sortOrder: item.sortOrder,
              featured: item.featured,
              updatedAt: serverTimestamp(),
            });
          }
          await batch.commit();
          for (const item of toSync) {
            knownCloudProductIdsRef.current.add(item.id);
          }
          setCloudStatus('connected');
        } catch (err) {
          console.warn('Product cloud sync skipped:', err);
        }
      }
      notify(
        languageRef.current === 'en'
          ? `Saved "${product.nameEn}".`
          : `تم حفظ الصنف "${product.name}" بنجاح.`,
      );
    },
    [isStaffUser, notify],
  );

  const toggleProductAvailability = useCallback(
    async (productId: string) => {
      const target = productsRef.current.find((p) => p.id === productId);
      if (!target) return;
      await upsertProduct({ ...target, available: !target.available });
    },
    [upsertProduct],
  );

  const deleteProduct = useCallback(
    async (productId: string) => {
      deletedProductIdsRef.current.add(productId);
      saveJson(STORAGE_KEYS.deletedProductIds, Array.from(deletedProductIdsRef.current));
      knownCloudProductIdsRef.current.delete(productId);

      const next = productsRef.current.filter((p) => p.id !== productId);
      productsRef.current = next;
      setProducts(next);
      channelRef.current?.postMessage({ type: 'PRODUCTS_SYNC', products: next });

      if (isAdminUser && auth.currentUser) {
        try {
          await deleteDoc(doc(db, 'products', productId));
        } catch (err) {
          console.warn('Product delete cloud sync skipped:', err);
        }
      }
      notify(languageRef.current === 'en' ? 'Product deleted.' : 'تم حذف الصنف من القائمة.');
    },
    [isAdminUser, notify],
  );

  const updateSettings = useCallback(
    async (partial: Partial<StoreSettings>) => {
      const next: StoreSettings = { ...settingsRef.current, ...partial };
      setSettings(next);
      channelRef.current?.postMessage({ type: 'SETTINGS_SYNC', settings: next });

      if (isAdminUser && auth.currentUser) {
        try {
          await setDoc(doc(db, 'settings', 'store'), {
            storeNameAr: next.storeNameAr.slice(0, 80),
            storeNameEn: next.storeNameEn.slice(0, 80),
            branchName: next.branchName.slice(0, 80),
            phone: next.phone.slice(0, 32),
            currency: next.currency.slice(0, 12),
            decimals: next.decimals,
            paperWidth: next.paperWidth,
            autoPrintEnabled: next.autoPrintEnabled,
            soundEnabled: next.soundEnabled,
            receiptFooter: next.receiptFooter.slice(0, 160),
            enableTakeaway: Boolean(next.enableTakeaway),
            enableDelivery: Boolean(next.enableDelivery),
            paymentTiming: next.paymentTiming === 'before' ? 'before' : 'after',
            enablePaymentMethodSelection: Boolean(next.enablePaymentMethodSelection),
            customerNameStorefront: next.customerNameStorefront || 'optional',
            customerNameKiosk: next.customerNameKiosk || 'optional',
            customerNamePos: next.customerNamePos || 'optional',
            productLayout: next.productLayout === 'horizontal' ? 'horizontal' : 'grid',
            socialLinks: mergeSocialLinks(DEFAULT_SOCIAL_LINKS, next.socialLinks),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          console.warn('Settings cloud sync skipped:', err);
        }
      }
    },
    [isAdminUser],
  );

  const toggleDarkMode = useCallback(() => {
    const next = { ...settingsRef.current, darkMode: !settingsRef.current.darkMode };
    setSettings(next);
    channelRef.current?.postMessage({ type: 'SETTINGS_SYNC', settings: next });
  }, []);

  const value = useMemo<StoreContextValue>(
    () => ({
      language,
      setLanguage,
      toggleDarkMode,
      categories,
      addCategory,
      deleteCategory,
      products,
      orders,
      settings,
      printLog,
      activePrintJob,
      editingOrder,
      setEditingOrder,
      lastCreatedOrder,
      toastMessage,
      cloudStatus,
      authReady,
      user,
      isStaffUser,
      isAdminUser,
      isAdminUnlocked,
      adminLoginModalOpen,
      setAdminLoginModalOpen,
      unlockAdmin,
      lockAdmin,
      signInWithGoogle,
      signOutUser,
      seedDatabaseToCloud,
      placeOrder,
      updateOrderStatus,
      toggleOrderPaid,
      updateOrderPaymentMethod,
      updateOrderItems,
      cancelOrder,
      clearAllOrders,
      upsertProduct,
      toggleProductAvailability,
      deleteProduct,
      updateSettings,
      printOrderTicket,
      closePrintPreview,
      executePhysicalPrint,
      dismissToast,
      clearLastCreatedOrder,
      notify,
    }),
    [
      language,
      setLanguage,
      toggleDarkMode,
      categories,
      addCategory,
      deleteCategory,
      products,
      orders,
      settings,
      printLog,
      activePrintJob,
      editingOrder,
      lastCreatedOrder,
      toastMessage,
      cloudStatus,
      authReady,
      user,
      isStaffUser,
      isAdminUser,
      isAdminUnlocked,
      adminLoginModalOpen,
      unlockAdmin,
      lockAdmin,
      signInWithGoogle,
      signOutUser,
      seedDatabaseToCloud,
      placeOrder,
      updateOrderStatus,
      toggleOrderPaid,
      updateOrderPaymentMethod,
      updateOrderItems,
      cancelOrder,
      clearAllOrders,
      upsertProduct,
      toggleProductAvailability,
      deleteProduct,
      updateSettings,
      printOrderTicket,
      closePrintPreview,
      executePhysicalPrint,
      dismissToast,
      clearLastCreatedOrder,
      notify,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
};

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
