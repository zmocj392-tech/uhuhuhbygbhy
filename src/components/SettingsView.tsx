import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Palette,
  Sun,
  Moon,
  Upload,
  RotateCcw,
  Lock,
  Copy,
  Cloud,
  LogIn,
  LogOut,
  Printer,
  Check,
  Database,
  ExternalLink,
  Image as ImageIcon,
  Receipt,
  HardDrive,
  ArrowUpRight,
  Layers,
  LayoutGrid,
  List,
  Search,
  Share2,
  Coins,
  Usb,
  Bluetooth,
  Wifi,
  RefreshCw,
  Unplug,
  Plug,
  AlertCircle,
  Wallet,
  User,
} from 'lucide-react';
import firebaseConfig from '../../firebase-applet-config.json';
import { useStore } from '../context/StoreContext';
import { DEFAULT_SOCIAL_LINKS, THEME_PRESETS } from '../data/seedCatalog';
import { WORLD_CURRENCIES, findCurrencyByCode } from '../data/currencies';
import {
  AutoPrintMode,
  CustomerNameMode,
  PaperWidth,
  PrinterConnectionType,
  SocialPlatform,
} from '../types/pos';
import { SOCIAL_PLATFORMS, SocialBrandIcon } from './SocialIcons';
import {
  FIREBASE_SPARK_LIMITS,
  computeDatabaseCapacityStats,
  formatBytes,
  normalizeSocialUrl,
} from '../utils/posLogic';
import {
  WifiCheckState,
  autoDetectPrinters,
  checkWifiPrinterStatus,
  connectThermalBluetoothPrinter,
  connectThermalSerialPrinter,
  disconnectThermalBluetoothPrinter,
  disconnectThermalSerialPrinter,
  getBluetoothPrinterName,
  getSerialPrinterName,
  isBluetoothPrinterConnected,
  isSerialPrinterConnected,
  isWebBluetoothSupported,
  isWebSerialSupported,
  sendEscPosText,
  subscribePrinterStatusChanges,
  triggerBrowserThermalPrint,
} from '../lib/printer';

export const SettingsView: React.FC = () => {
  const {
    language,
    settings,
    updateSettings,
    products,
    orders,
    categories,
    user,
    isAdminUser,
    cloudStatus,
    signInWithGoogle,
    signOutUser,
    seedDatabaseToCloud,
    notify,
  } = useStore();
  const en = language === 'en';
  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const [savingMsg, setSavingMsg] = useState(false);
  const [currencySearch, setCurrencySearch] = useState('');

  // Live thermal printer connection state (device-local, never faked)
  const [serialConnected, setSerialConnected] = useState(() => isSerialPrinterConnected());
  const [serialName, setSerialName] = useState(() => getSerialPrinterName());
  const [btConnected, setBtConnected] = useState(() => isBluetoothPrinterConnected());
  const [btName, setBtName] = useState(() => getBluetoothPrinterName());
  const [wifiState, setWifiState] = useState<WifiCheckState>('idle');
  const [wifiMessage, setWifiMessage] = useState('');
  const [printerFeedback, setPrinterFeedback] = useState<{
    tone: 'ok' | 'warn' | 'err';
    text: string;
  } | null>(null);
  const [busyAction, setBusyAction] = useState<'auto' | 'usb' | 'bluetooth' | 'wifi' | 'test' | null>(null);
  const [showManualWifi, setShowManualWifi] = useState(() => Boolean(settings.printerWifiHost?.trim()));

  const serialSupported = useMemo(() => isWebSerialSupported(), []);
  const btSupported = useMemo(() => isWebBluetoothSupported(), []);
  const printerMode: PrinterConnectionType = settings.printerConnectionType || 'usb';
  const wifiHost = settings.printerWifiHost || '';
  const wifiPort = settings.printerWifiPort || 9100;

  useEffect(() => {
    const syncLiveStatus = () => {
      const sConn = isSerialPrinterConnected();
      const bConn = isBluetoothPrinterConnected();
      setSerialConnected(sConn);
      setSerialName(getSerialPrinterName());
      setBtConnected(bConn);
      setBtName(getBluetoothPrinterName());
    };

    syncLiveStatus();
    const unsub = subscribePrinterStatusChanges(syncLiveStatus);

    let active = true;
    void autoDetectPrinters().then((res) => {
      if (!active) return;
      syncLiveStatus();
      // Auto-select a live detected printer when current mode has no active direct link
      const currentMode = settings.printerConnectionType || 'usb';
      const currentLive =
        (currentMode === 'usb' && res.serialConnected) ||
        (currentMode === 'bluetooth' && res.btConnected) ||
        (currentMode === 'wifi' && wifiState === 'connected');
      if (res.detectedMode && !currentLive) {
        updateSettings({ printerConnectionType: res.detectedMode });
      }
    });

    return () => {
      active = false;
      unsub();
    };
  }, []);

  const handleAutoDetectPrinters = async () => {
    setBusyAction('auto');
    setPrinterFeedback(null);
    const res = await autoDetectPrinters();
    setSerialConnected(res.serialConnected);
    setSerialName(res.serialName);
    setBtConnected(res.btConnected);
    setBtName(res.btName);

    if (res.detectedMode) {
      updateSettings({ printerConnectionType: res.detectedMode });
      const label =
        res.detectedMode === 'usb'
          ? res.serialName || (en ? 'USB Printer' : 'طابعة USB')
          : res.btName || (en ? 'Bluetooth Printer' : 'طابعة بلوتوث');
      setPrinterFeedback({
        tone: 'ok',
        text: en
          ? `Automatically connected to: ${label}`
          : `تم التعرف والاتصال تلقائياً بالطابعة: ${label}`,
      });
    } else if (wifiHost.trim()) {
      setWifiState('checking');
      const wRes = await checkWifiPrinterStatus(wifiHost, wifiPort);
      setWifiState(wRes.state);
      setWifiMessage(wRes.message);
      if (wRes.state === 'connected') {
        updateSettings({ printerConnectionType: 'wifi' });
      }
      setPrinterFeedback({
        tone: wRes.state === 'connected' ? 'ok' : wRes.state === 'unreachable' ? 'err' : 'warn',
        text: wRes.message,
      });
    } else {
      setPrinterFeedback({
        tone: 'warn',
        text: en
          ? 'No previously paired USB or Bluetooth printer was found. Pair once using the button below to enable automatic detection on future visits — or print directly via your laptop/iPad system printer.'
          : 'لم يُعثر على طابعة USB أو بلوتوث مربوطة مسبقاً. اربطها مرة واحدة فقط من الزر أدناه ليتعرف عليها تلقائياً في كل مرة، أو اطبع مباشرة عبر طابعة اللابتوب/النظام.',
      });
    }
    setBusyAction(null);
  };

  const handleSelectPrinterMode = (mode: PrinterConnectionType) => {
    updateSettings({ printerConnectionType: mode });
    setPrinterFeedback(null);
    flashSaved();
  };

  const handleConnectUsb = async () => {
    setBusyAction('usb');
    setPrinterFeedback(null);
    const res = await connectThermalSerialPrinter();
    setSerialConnected(isSerialPrinterConnected());
    setSerialName(getSerialPrinterName());
    setPrinterFeedback({ tone: res.ok ? 'ok' : 'warn', text: res.message });
    setBusyAction(null);
  };

  const handleDisconnectUsb = async () => {
    setBusyAction('usb');
    await disconnectThermalSerialPrinter();
    setSerialConnected(false);
    setSerialName('');
    setPrinterFeedback({
      tone: 'warn',
      text: en ? 'USB printer disconnected.' : 'تم قطع اتصال طابعة USB.',
    });
    setBusyAction(null);
  };

  const handleConnectBluetooth = async () => {
    setBusyAction('bluetooth');
    setPrinterFeedback(null);
    const res = await connectThermalBluetoothPrinter(() => {
      setBtConnected(false);
      setBtName('');
      setPrinterFeedback({
        tone: 'warn',
        text: en
          ? 'Bluetooth printer disconnected.'
          : 'انقطع الاتصال بطابعة البلوتوث.',
      });
    });
    setBtConnected(isBluetoothPrinterConnected());
    setBtName(getBluetoothPrinterName());
    setPrinterFeedback({ tone: res.ok ? 'ok' : 'warn', text: res.message });
    setBusyAction(null);
  };

  const handleDisconnectBluetooth = async () => {
    setBusyAction('bluetooth');
    await disconnectThermalBluetoothPrinter();
    setBtConnected(false);
    setBtName('');
    setPrinterFeedback({
      tone: 'warn',
      text: en ? 'Bluetooth printer disconnected.' : 'تم قطع اتصال طابعة البلوتوث.',
    });
    setBusyAction(null);
  };

  const handleCheckWifi = async () => {
    setBusyAction('wifi');
    setWifiState('checking');
    setWifiMessage('');
    setPrinterFeedback(null);
    const res = await checkWifiPrinterStatus(wifiHost, wifiPort);
    setWifiState(res.state);
    setWifiMessage(res.message);
    setPrinterFeedback({
      tone: res.state === 'connected' ? 'ok' : res.state === 'unreachable' ? 'err' : 'warn',
      text: res.message,
    });
    setBusyAction(null);
  };

  const handleTestPrint = async () => {
    setBusyAction('test');
    setPrinterFeedback(null);
    const modeLabel =
      printerMode === 'usb' ? 'USB' : printerMode === 'bluetooth' ? 'Bluetooth' : 'Wi-Fi / LAN';
    const testReceipt = [
      '================================',
      settings.storeNameEn || 'CAFE POS',
      '   THERMAL PRINTER TEST PAGE    ',
      '--------------------------------',
      `Connection : ${modeLabel}`,
      `Paper Width: ${settings.paperWidth}`,
      `Date       : ${new Date().toLocaleString('en-GB')}`,
      '--------------------------------',
      settings.receiptFooter || 'Thank you!',
      '================================',
    ].join('\n');

    const sentDirect = await sendEscPosText(testReceipt, {
      type: printerMode,
      wifiHost,
      wifiPort,
    });

    if (sentDirect) {
      setPrinterFeedback({
        tone: 'ok',
        text: en
          ? `Test page sent directly to your ${modeLabel} printer.`
          : `تم إرسال صفحة التجربة مباشرة إلى طابعة (${modeLabel}) بنجاح.`,
      });
    } else {
      triggerBrowserThermalPrint(settings.paperWidth);
      setPrinterFeedback({
        tone: 'warn',
        text: en
          ? `No direct ${modeLabel} printer is currently connected — opened browser/system print dialog as fallback.`
          : `لا توجد طابعة (${modeLabel}) متصلة مباشرة حالياً — تم فتح طباعة المتصفح/النظام كبديل.`,
      });
    }
    setBusyAction(null);
  };

  const activeConnectionMeta = (() => {
    if (printerMode === 'usb') {
      if (serialConnected) {
        return {
          badge: en ? 'Connected' : 'متصلة',
          detail: serialName || (en ? 'USB thermal printer ready' : 'طابعة USB الحرارية جاهزة'),
          cls: 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200',
          dot: 'bg-emerald-500',
        };
      }
      if (!serialSupported) {
        return {
          badge: en ? 'Not Supported' : 'غير مدعوم بالمتصفح',
          detail: en
            ? 'Direct USB requires Chrome/Edge on desktop. System print dialog remains available.'
            : 'الربط المباشر عبر USB يعمل على متصفح Chrome/Edge على الكمبيوتر. طباعة النظام العادية متاحة دائماً.',
          cls: 'border-rose-200 dark:border-rose-900 bg-rose-50/70 dark:bg-rose-950/25 text-rose-900 dark:text-rose-200',
          dot: 'bg-rose-500',
        };
      }
      return {
        badge: en ? 'Disconnected' : 'غير متصلة',
        detail: en
          ? 'Plug in your USB cable. Previously paired printers connect automatically.'
          : 'اشبك كابل USB. أي طابعة رُبطت مرة واحدة يتعرف عليها الموقع تلقائياً.',
        cls: 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-800 dark:text-slate-200',
        dot: 'bg-slate-400',
      };
    }

    if (printerMode === 'bluetooth') {
      if (btConnected) {
        return {
          badge: en ? 'Connected' : 'متصلة',
          detail: btName || (en ? 'Bluetooth printer ready' : 'طابعة البلوتوث جاهزة'),
          cls: 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200',
          dot: 'bg-emerald-500',
        };
      }
      if (!btSupported) {
        return {
          badge: en ? 'Not Supported' : 'غير مدعوم بالمتصفح',
          detail: en
            ? 'Direct Bluetooth is unavailable here (e.g. Safari/iPad). Use Chrome/Android or system print.'
            : 'هذا المتصفح لا يدعم الربط المباشر بالبلوتوث (مثل Safari/الآيباد). يعمل على Chrome وAndroid أو عبر طابعة النظام.',
          cls: 'border-rose-200 dark:border-rose-900 bg-rose-50/70 dark:bg-rose-950/25 text-rose-900 dark:text-rose-200',
          dot: 'bg-rose-500',
        };
      }
      return {
        badge: en ? 'Disconnected' : 'غير متصلة',
        detail: en
          ? 'Pair once with the button below — after that it reconnects automatically when in range.'
          : 'اربطها مرة واحدة من الزر أدناه — وبعدها يتعرف عليها الموقع تلقائياً كل ما تشغلها.',
        cls: 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-800 dark:text-slate-200',
        dot: 'bg-slate-400',
      };
    }

    // wifi mode
    if (wifiState === 'connected') {
      return {
        badge: en ? 'Connected' : 'متصلة',
        detail: wifiHost || (en ? 'Wi-Fi print bridge reachable' : 'تم التحقق من اتصال طابعة الواي فاي'),
        cls: 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/80 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200',
        dot: 'bg-emerald-500',
      };
    }
    if (wifiState === 'needs_bridge') {
      return {
        badge: en ? 'Needs HTTP Bridge' : 'يحتاج وسيط محلي',
        detail: wifiMessage || (en ? 'Browser cannot probe raw TCP port 9100 directly.' : 'المتصفح لا يفحص منفذ TCP مباشرة دون وسيط HTTP محلي.'),
        cls: 'border-amber-300 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200',
        dot: 'bg-amber-500',
      };
    }
    if (wifiState === 'unreachable') {
      return {
        badge: en ? 'Unreachable' : 'غير متصلة / تعذر الوصول',
        detail: wifiMessage || (en ? 'Could not reach the configured Wi-Fi endpoint.' : 'تعذر الوصول إلى عنوان طابعة الواي فاي.'),
        cls: 'border-rose-200 dark:border-rose-900 bg-rose-50/70 dark:bg-rose-950/25 text-rose-900 dark:text-rose-200',
        dot: 'bg-rose-500',
      };
    }
    if (wifiState === 'checking') {
      return {
        badge: en ? 'Checking…' : 'جاري الفحص…',
        detail: en ? 'Testing Wi-Fi printer endpoint…' : 'يتم فحص الاتصال بعنوان طابعة الواي فاي…',
        cls: 'border-sky-200 dark:border-sky-800 bg-sky-50/80 dark:bg-sky-950/30 text-sky-900 dark:text-sky-200',
        dot: 'bg-sky-500 animate-pulse',
      };
    }
    return {
      badge: en ? 'System Print Ready' : 'عبر طابعة النظام (بدون IP)',
      detail: en
        ? 'No IP needed — printers already connected on your laptop or iPad work automatically via system printing (AirPrint / Wi-Fi).'
        : 'لا تحتاج كتابة IP — الطابعة المشبوكة على اللابتوب أو الآيباد تعمل تلقائياً عبر طباعة النظام (AirPrint / Wi-Fi).',
      cls: 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-800 dark:text-slate-200',
      dot: 'bg-sky-500',
    };
  })();

  const filteredCurrencies = useMemo(() => {
    const q = currencySearch.trim().toLowerCase();
    if (!q) return WORLD_CURRENCIES;
    return WORLD_CURRENCIES.filter(
      (c) =>
        c.code.toLowerCase().includes(q) ||
        c.nameAr.toLowerCase().includes(q) ||
        c.nameEn.toLowerCase().includes(q) ||
        c.countryAr.toLowerCase().includes(q),
    );
  }, [currencySearch]);

  const activeCurrencyInfo = useMemo(
    () => findCurrencyByCode(settings.currency),
    [settings.currency],
  );

  const socialLinksState = settings.socialLinks || DEFAULT_SOCIAL_LINKS;

  const updateSocialLink = (
    platform: SocialPlatform,
    partial: Partial<{ enabled: boolean; url: string }>,
  ) => {
    const current = socialLinksState[platform] || { enabled: false, url: '' };
    updateSettings({
      socialLinks: {
        ...socialLinksState,
        [platform]: { ...current, ...partial },
      },
    });
    flashSaved();
  };

  const flashSaved = () => {
    setSavingMsg(true);
    window.setTimeout(() => setSavingMsg(false), 1800);
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      updateSettings({ logoDataUrl: String(reader.result) });
      flashSaved();
    };
    reader.readAsDataURL(file);
  };

  const cleanAdminSlug = (settings.adminSlug || 'admin').trim().replace(/^[/?#]+/, '');
  const cleanKioskSlug = (settings.kioskSlug || '12').trim().replace(/^[/?#]+/, '');
  const baseOrigin =
    typeof window !== 'undefined' ? `${window.location.origin}/` : '';

  const secretAdminUrl = `${baseOrigin}?${encodeURIComponent(cleanAdminSlug)}`;
  const secretKioskUrl = `${baseOrigin}?${encodeURIComponent(cleanKioskSlug)}`;

  const copySecretLink = async (url: string, labelAr: string, labelEn: string) => {
    try {
      await navigator.clipboard.writeText(url);
      notify(en ? `${labelEn} copied!` : `تم نسخ ${labelAr}!`);
    } catch {
      notify(url);
    }
  };

  const firestoreConsoleUrl = `https://console.firebase.google.com/project/${encodeURIComponent(firebaseConfig.projectId)}/firestore/databases/${encodeURIComponent(firebaseConfig.firestoreDatabaseId)}/data`;
  const firebaseUpgradeUrl = `https://console.firebase.google.com/project/${encodeURIComponent(firebaseConfig.projectId)}/usage/details`;

  const capacityStats = useMemo(() => {
    let localStorageBytes = 0;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        for (let i = 0; i < window.localStorage.length; i += 1) {
          const k = window.localStorage.key(i) || '';
          const v = window.localStorage.getItem(k) || '';
          localStorageBytes += (k.length + v.length) * 2;
        }
      }
    } catch {
      localStorageBytes = 0;
    }

    return computeDatabaseCapacityStats({
      products,
      orders,
      categories,
      settings,
      localStorageBytes,
    });
  }, [products, orders, categories, settings]);

  const barTone = (pct: number) => {
    if (pct >= 85) return 'bg-rose-500';
    if (pct >= 60) return 'bg-amber-500';
    return 'bg-emerald-500';
  };

  const barWidthStyle = (pct: number) => ({
    width: pct <= 0 ? '0%' : `${Math.max(1.5, Math.min(100, pct))}%`,
  });

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-5 space-y-5">
      <div className="flex items-center justify-between">
        <div className="space-y-1">
          <h1 className="text-xl font-bold font-display text-slate-900 dark:text-white">
            {en ? 'Store & Theme Settings' : 'إعدادات المتجر والمظهر والطباعة'}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {en
              ? 'Changes apply instantly across the store, kiosk, cashier, and receipts.'
              : 'تُطبق جميع التعديلات فوراً على المتجر والآيباد والكاشير والفواتير الحرارية.'}
          </p>
        </div>
        {savingMsg && (
          <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-600">
            <Check className="w-4 h-4" />
            {en ? 'Saved' : 'تم الحفظ'}
          </span>
        )}
      </div>

      {/* 1. Theme Presets & Dark Mode */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Palette className="w-4 h-4 text-amber-600" />
            <h2 className="text-sm font-bold font-display text-slate-900 dark:text-white">
              {en ? 'Color Presets & Dark Mode' : 'الألوان الجاهزة والوضع الليلي'}
            </h2>
          </div>

          <button
            type="button"
            onClick={() => updateSettings({ darkMode: !settings.darkMode })}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
          >
            {settings.darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
            {settings.darkMode
              ? en
                ? 'Dark Mode ON'
                : 'الوضع الليلي مفعل'
              : en
                ? 'Light Mode ON'
                : 'الوضع النهاري مفعل'}
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {THEME_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => {
                updateSettings({
                  bgColor: preset.bgColor,
                  navColor: preset.navColor,
                  accentColor: preset.accentColor,
                  accentText: preset.accentText,
                  welcomeBg: preset.welcomeBg,
                  welcomeTitleColor: preset.welcomeTitleColor,
                  welcomeSubColor: preset.welcomeSubColor,
                });
                flashSaved();
              }}
              className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:border-amber-500 transition-colors text-start space-y-2 cursor-pointer"
            >
              <div className="flex h-6 rounded-lg overflow-hidden border border-black/10">
                <span className="flex-1" style={{ backgroundColor: preset.navColor }} />
                <span className="flex-1" style={{ backgroundColor: preset.accentColor }} />
                <span className="flex-1" style={{ backgroundColor: preset.bgColor }} />
              </div>
              <div className="text-xs font-bold text-slate-800 dark:text-slate-200 truncate">
                {en ? preset.labelEn : preset.labelAr}
              </div>
            </button>
          ))}
        </div>

        {/* Manual Color Pickers */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          {(
            [
              { key: 'navColor', ar: 'لون الشريط العلوي', en: 'Header Bar' },
              { key: 'accentColor', ar: 'اللون المميز', en: 'Accent Color' },
              { key: 'bgColor', ar: 'خلفية الصفحة', en: 'Background' },
              { key: 'welcomeBg', ar: 'خلفية الترحيب', en: 'Banner BG' },
            ] as const
          ).map(({ key, ar, en: enLbl }) => (
            <label key={key} className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 text-xs font-bold cursor-pointer">
              <span className="truncate">{en ? enLbl : ar}</span>
              <input
                type="color"
                value={settings[key]}
                onChange={(e) => updateSettings({ [key]: e.target.value })}
                className="w-8 h-7 rounded border-0 bg-transparent cursor-pointer"
              />
            </label>
          ))}
        </div>
      </section>

      {/* 2. Store Identity & Welcome Banner */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <h2 className="text-sm font-bold font-display text-slate-900 dark:text-white">
          {en ? 'Store Identity & Welcome Banner' : 'هوية المقهى ورسالة الترحيب'}
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
              {en ? 'Store Name (Arabic)' : 'اسم المتجر بالعربي'}
            </label>
            <input
              type="text"
              dir="rtl"
              value={settings.storeNameAr}
              onChange={(e) => updateSettings({ storeNameAr: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
              {en ? 'Store Name (English)' : 'اسم المتجر بالإنجليزي'}
            </label>
            <input
              type="text"
              dir="ltr"
              value={settings.storeNameEn}
              onChange={(e) => updateSettings({ storeNameEn: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input ref={logoInputRef} type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
          <button
            type="button"
            onClick={() => logoInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            {en ? 'Upload Store Logo' : 'رفع شعار المتجر'}
          </button>
          {settings.logoDataUrl && (
            <>
              <img src={settings.logoDataUrl} alt="Logo" className="w-10 h-10 rounded-lg object-cover border border-slate-300" />
              <button
                type="button"
                onClick={() => updateSettings({ logoDataUrl: '' })}
                className="inline-flex items-center gap-1 text-xs font-bold text-rose-600 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {en ? 'Reset Logo' : 'إزالة الشعار'}
              </button>
            </>
          )}
        </div>

        <label className="flex items-center gap-2 text-xs font-bold cursor-pointer pt-2 border-t border-slate-100 dark:border-slate-800">
          <input
            type="checkbox"
            checked={settings.showWelcome}
            onChange={(e) => updateSettings({ showWelcome: e.target.checked })}
            className="accent-amber-500 w-4 h-4"
          />
          {en ? 'Show welcome banner on storefront' : 'إظهار شريط الترحيب في واجهة المتجر'}
        </label>

        {settings.showWelcome && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              dir="rtl"
              value={settings.welcomeTitleAr}
              onChange={(e) => updateSettings({ welcomeTitleAr: e.target.value })}
              placeholder="عنوان الترحيب بالعربي"
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <input
              type="text"
              dir="ltr"
              value={settings.welcomeTitleEn}
              onChange={(e) => updateSettings({ welcomeTitleEn: e.target.value })}
              placeholder="Welcome Title (EN)"
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <input
              type="text"
              dir="rtl"
              value={settings.welcomeSubAr}
              onChange={(e) => updateSettings({ welcomeSubAr: e.target.value })}
              placeholder="النص الفرعي بالعربي"
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
            <input
              type="text"
              dir="ltr"
              value={settings.welcomeSubEn}
              onChange={(e) => updateSettings({ welcomeSubEn: e.target.value })}
              placeholder="Welcome Subtitle (EN)"
              className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            />
          </div>
        )}
      </section>

      {/* 2.2 Storefront Product Card Layout Picker */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <LayoutGrid className="w-4 h-4 text-amber-600" />
            <h2 className="text-sm font-bold font-display text-slate-900 dark:text-white">
              {en ? 'Product Display Style (Customer Store)' : 'شكل عرض المنتجات في متجر الزبائن'}
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {en
              ? 'Choose how products appear on phones, tablets, and desktops. Applies instantly.'
              : 'اختر الشكل الذي تظهر به المنتجات للزبائن (متناسق تلقائياً مع الهاتف والآيباد والكمبيوتر).'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* Option 1: Vertical Grid (2x2 on Phone) */}
          <button
            type="button"
            onClick={() => {
              updateSettings({ productLayout: 'grid' });
              flashSaved();
            }}
            className={`p-3.5 rounded-2xl border-2 text-start space-y-3 transition-all cursor-pointer ${
              (settings.productLayout || 'grid') === 'grid'
                ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/25 shadow-sm'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40 hover:border-amber-300'
            }`}
          >
            {/* Mini Wireframe Preview: Vertical 2-col cards */}
            <div className="grid grid-cols-2 gap-2 p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
              {[0, 1].map((idx) => (
                <div key={idx} className="rounded-lg border border-slate-200 dark:border-slate-700 overflow-hidden">
                  <div className="h-7 bg-slate-200 dark:bg-slate-700" />
                  <div className="p-1.5 space-y-1">
                    <div className="h-1.5 w-3/4 rounded bg-slate-300 dark:bg-slate-600" />
                    <div className="flex items-center justify-between gap-1 pt-0.5">
                      <div className="h-1.5 w-1/3 rounded bg-amber-400" />
                      <div className="h-3 w-7 rounded bg-amber-500" />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900 dark:text-white">
                  <LayoutGrid className="w-3.5 h-3.5 text-amber-600" />
                  <span>{en ? 'Vertical Grid Cards' : 'بطاقات عمودية (شبكة)'}</span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {en
                    ? '2 cards per row on phones, 3 on tablets & desktop.'
                    : 'بطاقتان بجانب بعض في الهاتف و3 في الآيباد والكمبيوتر.'}
                </div>
              </div>
              {(settings.productLayout || 'grid') === 'grid' && (
                <span className="w-6 h-6 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
                  <Check className="w-3.5 h-3.5" />
                </span>
              )}
            </div>
          </button>

          {/* Option 2: Horizontal Compact List (matches user's attached screenshot) */}
          <button
            type="button"
            onClick={() => {
              updateSettings({ productLayout: 'horizontal' });
              flashSaved();
            }}
            className={`p-3.5 rounded-2xl border-2 text-start space-y-3 transition-all cursor-pointer ${
              settings.productLayout === 'horizontal'
                ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/25 shadow-sm'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40 hover:border-amber-300'
            }`}
          >
            {/* Mini Wireframe Preview: Horizontal side-image cards */}
            <div className="space-y-1.5 p-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
              {[0, 1].map((idx) => (
                <div key={idx} className="flex items-center gap-2 p-1.5 rounded-lg border border-slate-200 dark:border-slate-700">
                  <div className="w-8 h-8 rounded-md bg-slate-200 dark:bg-slate-700 shrink-0" />
                  <div className="flex-1 space-y-1 min-w-0">
                    <div className="h-1.5 w-2/3 rounded bg-slate-300 dark:bg-slate-600" />
                    <div className="h-1 w-1/2 rounded bg-slate-200 dark:bg-slate-700" />
                    <div className="flex items-center justify-between pt-0.5">
                      <div className="h-1.5 w-10 rounded bg-amber-400" />
                      <div className="h-3 w-8 rounded bg-amber-500" />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="space-y-0.5">
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-900 dark:text-white">
                  <List className="w-3.5 h-3.5 text-amber-600" />
                  <span>{en ? 'Compact Horizontal Cards' : 'بطاقات أفقية مدمجة (صورة جانبية)'}</span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  {en
                    ? 'Side thumbnail with title, price and quick + Add button.'
                    : 'صورة مربعة جانبية مع الاسم والسعر وزر + أضف مباشر.'}
                </div>
              </div>
              {settings.productLayout === 'horizontal' && (
                <span className="w-6 h-6 rounded-full bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
                  <Check className="w-3.5 h-3.5" />
                </span>
              )}
            </div>
          </button>
        </div>
      </section>

      {/* 2.5 Optional Order Types (Delivery & Takeaway) */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="space-y-1">
          <h2 className="text-sm font-bold font-display text-slate-900 dark:text-white">
            {en ? 'Order Options (Storefront & iPad)' : 'خيارات نوع الطلب في المتجر والآيباد'}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {en
              ? 'In-Store and Car orders are always active. Tick the boxes below to enable Delivery or Takeaway.'
              : 'خيارات داخل المحل وطلب السيارة مفعّلة دائماً. ضع علامة صح لتفعيل التوصيل أو السفري عند الحاجة.'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 cursor-pointer hover:border-amber-500 transition-colors">
            <input
              type="checkbox"
              checked={Boolean(settings.enableDelivery)}
              onChange={(e) => {
                updateSettings({ enableDelivery: e.target.checked });
                flashSaved();
              }}
              className="accent-amber-500 w-4 h-4 mt-0.5 shrink-0"
            />
            <div className="space-y-0.5">
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                {en ? 'Enable Delivery Orders' : 'تفعيل طلبات التوصيل'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                {en
                  ? 'Shows a Delivery option with address field at customer checkout.'
                  : 'يُظهر خانة التوصيل مع حقل العنوان للزبائن عند إتمام الطلب.'}
              </div>
            </div>
          </label>

          <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 cursor-pointer hover:border-amber-500 transition-colors">
            <input
              type="checkbox"
              checked={Boolean(settings.enableTakeaway)}
              onChange={(e) => {
                updateSettings({ enableTakeaway: e.target.checked });
                flashSaved();
              }}
              className="accent-amber-500 w-4 h-4 mt-0.5 shrink-0"
            />
            <div className="space-y-0.5">
              <div className="text-xs font-bold text-slate-900 dark:text-white">
                {en ? 'Enable Takeaway Option' : 'تفعيل خيار سفري'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                {en
                  ? 'Optional: tick only if you want customers to choose Takeaway.'
                  : 'اختياري: فعّله فقط إذا أردت إظهار خيار السفري للزبائن.'}
              </div>
            </div>
          </label>
        </div>
      </section>

      {/* 2.6 Payment Timing & Payment Method Display */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Wallet className="w-4 h-4 text-amber-600" />
            <h2 className="text-sm font-bold font-display text-slate-900 dark:text-white">
              {en ? 'Payment Timing & Receipt Display' : 'خيارات الدفع وإظهارها في الفاتورة'}
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {en
              ? 'Choose whether customers pay before or after receiving their order, and decide whether to activate payment method selection (Cash / Card / Transfer).'
              : 'اختر نظام الدفع (قبل أو بعد استلام الطلب)، وتحكم في تفعيل اختيار طريقة الدفع (كاش / بطاقة / تحويل) في المتجر والآيباد والفاتورة الحرارية.'}
          </p>
        </div>

        {/* Timing choice: Before vs After */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {(
            [
              {
                id: 'before' as const,
                titleAr: 'الدفع قبل (مسبقاً)',
                titleEn: 'Pay Before Order',
                subAr: 'يدفع الزبون قبل تجهيز أو تسليم الطلب.',
                subEn: 'Customer pays before order preparation.',
              },
              {
                id: 'after' as const,
                titleAr: 'الدفع بعد (عند الاستلام)',
                titleEn: 'Pay After / On Pickup',
                subAr: 'يدفع الزبون بعد الاستلام أو عند الكاشير.',
                subEn: 'Customer pays upon pickup or at cashier.',
              },
            ] as const
          ).map((opt) => {
            const active = (settings.paymentTiming || 'after') === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                data-testid={`payment-timing-${opt.id}`}
                onClick={() => {
                  updateSettings({ paymentTiming: opt.id });
                  flashSaved();
                }}
                className={`p-3.5 rounded-2xl border-2 text-start flex items-start justify-between gap-3 transition-all cursor-pointer ${
                  active
                    ? 'border-amber-500 bg-amber-50/70 dark:bg-amber-950/25 shadow-sm'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40 hover:border-amber-300'
                }`}
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                    {en ? opt.titleEn : opt.titleAr}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    {en ? opt.subEn : opt.subAr}
                  </div>
                </div>
                <span
                  className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 ${
                    active
                      ? 'border-amber-500 bg-amber-500 text-slate-950'
                      : 'border-slate-300 dark:border-slate-600'
                  }`}
                >
                  {active && <Check className="w-3 h-3" />}
                </span>
              </button>
            );
          })}
        </div>

        {/* Enable payment method selection toggle */}
        <label className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/50 cursor-pointer hover:border-amber-500 transition-colors">
          <input
            type="checkbox"
            data-testid="toggle-payment-method-selection"
            checked={Boolean(settings.enablePaymentMethodSelection)}
            onChange={(e) => {
              updateSettings({ enablePaymentMethodSelection: e.target.checked });
              flashSaved();
            }}
            className="accent-amber-500 w-4 h-4 mt-0.5 shrink-0"
          />
          <div className="space-y-0.5">
            <div className="text-xs font-bold text-slate-900 dark:text-white">
              {en
                ? 'Enable payment method selection (Cash / Card / Transfer)'
                : 'تفعيل اختيار طريقة الدفع (كاش / بطاقة / تحويل)'}
            </div>
            <div className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              {en
                ? 'When enabled, customers choose Cash, Card, or Transfer in the store and iPad kiosk, and the selected method prints on the thermal receipt. When off, it stays hidden everywhere including receipts.'
                : 'عند التفعيل يظهر للزبون اختيار (كاش / بطاقة / تحويل) في المتجر والآيباد وتُطبع الطريقة تلقائياً في الفاتورة الحرارية. وعند الإيقاف تبقى مخفية ولا تظهر في الفاتورة.'}
            </div>
          </div>
        </label>
      </section>

      {/* 2.7 Customer Name Field per Channel (Hidden / Optional / Required) */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <User className="w-4 h-4 text-amber-600" />
            <h2 className="text-sm font-bold font-display text-slate-900 dark:text-white">
              {en ? 'Customer Name Field (Per Channel)' : 'حقل اسم الشخص عند إتمام الطلب'}
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {en
              ? 'Choose separately for each channel whether to hide the name field, keep it optional, or require it before confirming orders.'
              : 'اضبط كل مكان بشكل مستقل: مخفي (لا يظهر)، اختياري (يظهر وغير إجباري)، أو إجباري (مطلوب لإتمام الطلب).'}
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {(
            [
              {
                key: 'customerNameStorefront' as const,
                titleAr: 'متجر الزبائن',
                titleEn: 'Customer Store',
                subAr: 'شاشة إتمام الطلب للزبون',
                subEn: 'Online customer checkout',
              },
              {
                key: 'customerNameKiosk' as const,
                titleAr: 'شاشة الآيباد',
                titleEn: 'iPad Kiosk',
                subAr: 'الطلب الذاتي من الآيباد',
                subEn: 'Self-order kiosk screen',
              },
              {
                key: 'customerNamePos' as const,
                titleAr: 'الكاشير السريع',
                titleEn: 'Quick Cashier',
                subAr: 'إنشاء فاتورة من الكاشير',
                subEn: 'Cashier quick order ticket',
              },
            ] as const
          ).map((channel) => {
            const currentMode: CustomerNameMode = settings[channel.key] || 'optional';
            return (
              <div
                key={channel.key}
                className="p-3.5 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5"
              >
                <div>
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                    {en ? channel.titleEn : channel.titleAr}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {en ? channel.subEn : channel.subAr}
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'hidden' as const, ar: 'مخفي', en: 'Hidden' },
                      { id: 'optional' as const, ar: 'اختياري', en: 'Optional' },
                      { id: 'required' as const, ar: 'إجباري', en: 'Required' },
                    ] as const
                  ).map((opt) => {
                    const active = currentMode === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        data-testid={`${channel.key}-${opt.id}`}
                        onClick={() => {
                          updateSettings({ [channel.key]: opt.id });
                          flashSaved();
                        }}
                        className={`py-1.5 px-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                          active
                            ? 'border-amber-500 bg-amber-500 text-slate-950 shadow-sm'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:border-amber-300'
                        }`}
                      >
                        {en ? opt.en : opt.ar}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Thermal Printer & Currency */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Printer className="w-4 h-4 text-amber-600" />
          <h2 className="text-sm font-bold font-display text-slate-900 dark:text-white">
            {en ? 'Thermal Printer & Currency' : 'إعدادات الطابعة الحرارية والعملة'}
          </h2>
        </div>

        {/* Thermal Printer Connection Type & Live Status Panel */}
        <div className="p-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5">
              <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">
                {en
                  ? 'Automatic Printer Detection & Connection'
                  : 'التعرف التلقائي على الطابعة الحرارية'}
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {en
                  ? 'Detects previously paired USB/Bluetooth printers automatically when connected — no IP required.'
                  : 'يتعرف تلقائياً على طابعات USB والبلوتوث المربوطة فور توصيلها — بدون كتابة IP.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="auto-detect-printer-btn"
                disabled={busyAction !== null}
                onClick={handleAutoDetectPrinters}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-[11px] font-bold cursor-pointer disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${busyAction === 'auto' ? 'animate-spin' : ''}`}
                />
                {busyAction === 'auto'
                  ? en
                    ? 'Detecting…'
                    : 'جاري الكشف…'
                  : en
                    ? 'Auto-Detect'
                    : 'كشف تلقائي'}
              </button>
              <span
                data-testid="printer-overall-status"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-extrabold ${activeConnectionMeta.cls}`}
              >
                <span className={`w-2 h-2 rounded-full shrink-0 ${activeConnectionMeta.dot}`} />
                <span>{activeConnectionMeta.badge}</span>
              </span>
            </div>
          </div>

          {/* Live Overall Status Banner */}
          <div
            className={`flex items-start gap-2.5 p-3 rounded-xl border text-xs leading-relaxed ${activeConnectionMeta.cls}`}
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="space-y-0.5 min-w-0">
              <div className="font-extrabold">
                {en
                  ? `Active Mode: ${
                      printerMode === 'usb'
                        ? 'USB Cable'
                        : printerMode === 'bluetooth'
                          ? 'Bluetooth'
                          : 'Wi-Fi / LAN'
                    } — ${activeConnectionMeta.badge}`
                  : `الوضع المختار: ${
                      printerMode === 'usb'
                        ? 'كابل USB'
                        : printerMode === 'bluetooth'
                          ? 'بلوتوث (Bluetooth)'
                          : 'واي فاي (Wi-Fi)'
                    } — ${activeConnectionMeta.badge}`}
              </div>
              <div className="text-[11px] opacity-90">{activeConnectionMeta.detail}</div>
            </div>
          </div>

          {/* 3 Connection Mode Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {(
              [
                {
                  id: 'usb' as const,
                  icon: Usb,
                  titleAr: 'كابل USB',
                  titleEn: 'USB Cable',
                  subAr: 'ربط مباشر عبر سلك USB',
                  subEn: 'Direct wired serial port',
                  statusAr: serialConnected
                    ? 'متصلة'
                    : serialSupported
                      ? 'غير متصلة'
                      : 'غير مدعوم',
                  statusEn: serialConnected
                    ? 'Connected'
                    : serialSupported
                      ? 'Offline'
                      : 'Unsupported',
                  connected: serialConnected,
                  unsupported: !serialSupported,
                },
                {
                  id: 'bluetooth' as const,
                  icon: Bluetooth,
                  titleAr: 'بلوتوث (Bluetooth)',
                  titleEn: 'Bluetooth',
                  subAr: 'طابعة لاسلكية قريبة',
                  subEn: 'Wireless BLE printer',
                  statusAr: btConnected
                    ? 'متصلة'
                    : btSupported
                      ? 'غير متصلة'
                      : 'غير مدعوم',
                  statusEn: btConnected
                    ? 'Connected'
                    : btSupported
                      ? 'Offline'
                      : 'Unsupported',
                  connected: btConnected,
                  unsupported: !btSupported,
                },
                {
                  id: 'wifi' as const,
                  icon: Wifi,
                  titleAr: 'واي فاي (Wi-Fi)',
                  titleEn: 'Wi-Fi / LAN',
                  subAr: 'طابعة النظام بدون IP أو وسيط',
                  subEn: 'System print (no IP) or bridge',
                  statusAr:
                    wifiState === 'connected'
                      ? 'متصلة'
                      : wifiState === 'needs_bridge'
                        ? 'وسيط محلي'
                        : wifiState === 'unreachable'
                          ? 'غير متصلة'
                          : wifiState === 'checking'
                            ? 'جاري الفحص'
                            : 'عبر النظام',
                  statusEn:
                    wifiState === 'connected'
                      ? 'Connected'
                      : wifiState === 'needs_bridge'
                        ? 'Needs bridge'
                        : wifiState === 'unreachable'
                          ? 'Unreachable'
                          : wifiState === 'checking'
                            ? 'Checking'
                            : 'System print',
                  connected: wifiState === 'connected',
                  unsupported: false,
                  tone:
                    wifiState === 'connected'
                      ? 'emerald'
                      : wifiState === 'needs_bridge'
                        ? 'amber'
                        : wifiState === 'unreachable'
                          ? 'rose'
                          : wifiState === 'checking'
                            ? 'sky'
                            : 'sky',
                },
              ] as const
            ).map((mode) => {
              const Icon = mode.icon;
              const isSelected = printerMode === mode.id;
              const pillTone =
                'tone' in mode
                  ? mode.tone
                  : mode.connected
                    ? 'emerald'
                    : mode.unsupported
                      ? 'rose'
                      : 'slate';
              const pillClasses =
                pillTone === 'emerald'
                  ? {
                      badge: 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300',
                      dot: 'bg-emerald-500',
                    }
                  : pillTone === 'amber'
                    ? {
                        badge: 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300',
                        dot: 'bg-amber-500',
                      }
                    : pillTone === 'rose'
                      ? {
                          badge: 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300',
                          dot: 'bg-rose-500',
                        }
                      : pillTone === 'sky'
                        ? {
                            badge: 'bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300',
                            dot: 'bg-sky-500 animate-pulse',
                          }
                        : {
                            badge: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300',
                            dot: 'bg-slate-400',
                          };
              return (
                <button
                  key={mode.id}
                  type="button"
                  data-testid={`printer-mode-${mode.id}`}
                  aria-pressed={isSelected}
                  onClick={() => handleSelectPrinterMode(mode.id)}
                  className={`p-3 rounded-xl border-2 text-start transition-all cursor-pointer space-y-2 ${
                    isSelected
                      ? 'border-amber-500 bg-white dark:bg-slate-900 shadow-sm'
                      : 'border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/50 hover:border-amber-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        isSelected
                          ? 'bg-amber-500 text-slate-950'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold ${pillClasses.badge}`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full ${pillClasses.dot}`} />
                      {en ? mode.statusEn : mode.statusAr}
                    </span>
                  </div>
                  <div className="space-y-0.5">
                    <div className="text-xs font-extrabold text-slate-900 dark:text-white">
                      {en ? mode.titleEn : mode.titleAr}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      {en ? mode.subEn : mode.subAr}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Mode-Specific Controls */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-700 space-y-3">
            {printerMode === 'usb' && (
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="text-[11px] text-slate-600 dark:text-slate-300 max-w-md leading-relaxed">
                  {serialConnected
                    ? en
                      ? `Paired device: ${serialName}`
                      : `الجهاز المرتبط حالياً: ${serialName}`
                    : serialSupported
                      ? en
                        ? 'Plug in your USB thermal printer and click Connect to authorize serial access.'
                        : 'قم بتوصيل كابل طابعة USB ثم اضغط على زر الربط لاختيار المنفذ.'
                      : en
                        ? 'This browser does not support direct USB pairing (Web Serial). Try Chrome/Edge on desktop, or use system print.'
                        : 'هذا المتصفح لا يدعم الربط المباشر عبر USB (يعمل على Chrome أو Edge في الكمبيوتر). يمكنك استخدام الطباعة العادية عبر النظام.'}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {serialConnected ? (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={handleDisconnectUsb}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      <Unplug className="w-3.5 h-3.5" />
                      {en ? 'Disconnect' : 'قطع الاتصال'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={handleConnectUsb}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      <Plug className="w-3.5 h-3.5" />
                      {busyAction === 'usb'
                        ? en
                          ? 'Connecting…'
                          : 'جاري الربط…'
                        : en
                          ? 'Connect USB Printer'
                          : 'ربط طابعة USB'}
                    </button>
                  )}
                </div>
              </div>
            )}

            {printerMode === 'bluetooth' && (
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="text-[11px] text-slate-600 dark:text-slate-300 max-w-md leading-relaxed">
                  {btConnected
                    ? en
                      ? `Paired device: ${btName}`
                      : `الجهاز المرتبط حالياً: ${btName}`
                    : btSupported
                      ? en
                        ? 'Make sure the thermal printer is powered on and nearby, then search and pair.'
                        : 'تأكد من تشغيل طابعة البلوتوث واقترابها من الجهاز ثم اضغط بحث وربط.'
                      : en
                        ? 'Direct Bluetooth printing (Web Bluetooth) is unsupported in this browser (e.g. Safari/iPad). Works on Chrome/Android, or use AirPrint.'
                        : 'الربط المباشر بالبلوتوث غير مدعوم في هذا المتصفح (مثل Safari/الآيباد). يعمل على Chrome وAndroid، أو يمكنك الطباعة عبر إعدادات النظام.'}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {btConnected ? (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={handleDisconnectBluetooth}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      <Unplug className="w-3.5 h-3.5" />
                      {en ? 'Disconnect' : 'قطع الاتصال'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={handleConnectBluetooth}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      <Bluetooth className="w-3.5 h-3.5" />
                      {busyAction === 'bluetooth'
                        ? en
                          ? 'Scanning…'
                          : 'جاري البحث…'
                        : en
                          ? 'Pair Bluetooth Printer'
                          : 'بحث وربط طابعة بلوتوث'}
                    </button>
                  )}
                </div>
              </div>
            )}

            {printerMode === 'wifi' && (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] text-slate-600 dark:text-slate-300 max-w-xl leading-relaxed">
                    {en
                      ? 'No IP setup needed: if your Wi-Fi printer is already connected on this laptop or iPad, print orders directly through system printing (AirPrint / Wi-Fi).'
                      : 'لا يلزم إدخال أي IP: إذا كانت طابعة الواي فاي مشبوكة على اللابتوب أو الآيباد، تتم الطباعة مباشرة عبر طابعة النظام تلقائياً.'}
                  </p>
                  <button
                    type="button"
                    data-testid="toggle-manual-wifi"
                    onClick={() => setShowManualWifi((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700 dark:text-amber-400 hover:underline cursor-pointer shrink-0"
                  >
                    {showManualWifi
                      ? en
                        ? 'Hide manual IP / bridge settings'
                        : 'إخفاء الإعداد اليدوي (IP)'
                      : en
                        ? 'Optional: enter IP / HTTP bridge manually'
                        : 'إعداد يدوي متقدم (IP / وسيط اختياري)'}
                  </button>
                </div>

                {showManualWifi && (
                  <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/70 dark:bg-slate-900/50 space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-end">
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                          {en
                            ? 'Printer IP or Local HTTP Print Bridge URL'
                            : 'عنوان IP للطابعة أو رابط وسيط HTTP'}
                        </label>
                        <input
                          type="text"
                          dir="ltr"
                          value={wifiHost}
                          onChange={(e) => {
                            updateSettings({ printerWifiHost: e.target.value });
                            setWifiState('idle');
                            setWifiMessage('');
                            setPrinterFeedback(null);
                          }}
                          placeholder="192.168.1.50  |  http://192.168.1.50:8080/print"
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                          {en ? 'Port' : 'المنفذ (Port)'}
                        </label>
                        <input
                          type="number"
                          dir="ltr"
                          min={1}
                          max={65535}
                          value={wifiPort}
                          onChange={(e) => {
                            const parsed = Number(e.target.value);
                            updateSettings({
                              printerWifiPort:
                                Number.isFinite(parsed) && parsed > 0 ? parsed : 9100,
                            });
                            setWifiState('idle');
                            setWifiMessage('');
                            setPrinterFeedback(null);
                          }}
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm font-mono"
                        />
                      </div>
                      <button
                        type="button"
                        data-testid="check-wifi-printer"
                        disabled={busyAction !== null}
                        onClick={handleCheckWifi}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-60 h-[38px]"
                      >
                        <RefreshCw
                          className={`w-3.5 h-3.5 ${busyAction === 'wifi' ? 'animate-spin' : ''}`}
                        />
                        {busyAction === 'wifi'
                          ? en
                            ? 'Checking…'
                            : 'جاري الفحص…'
                          : en
                            ? 'Check Connection'
                            : 'فحص الاتصال'}
                      </button>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                      {en
                        ? 'Browsers block raw TCP port 9100 checks directly. A local HTTP bridge URL enables direct silent printing and live reachability checks.'
                        : 'المتصفح يمنع فحص منفذ TCP 9100 مباشرة لأسباب أمنية؛ أدخل رابط وسيط HTTP محلي فقط إذا أردت الطباعة الصامتة المباشرة عبر الشبكة.'}
                    </p>
                  </div>
                )}
              </div>
            )}

            {/* Feedback Banner (skip when identical to top status banner detail) */}
            {printerFeedback && printerFeedback.text !== activeConnectionMeta.detail && (
              <div
                data-testid="printer-feedback"
                className={`p-2.5 rounded-xl border text-[11px] font-bold leading-relaxed ${
                  printerFeedback.tone === 'ok'
                    ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200'
                    : printerFeedback.tone === 'err'
                      ? 'border-rose-300 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200'
                      : 'border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200'
                }`}
              >
                {printerFeedback.text}
              </div>
            )}

            {/* Test Print Action */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[11px] text-slate-500 dark:text-slate-400">
                {en
                  ? 'Settings stay saved on this device so each register can pick its own printer.'
                  : 'تُحفظ إعدادات نوع الطابعة محلياً لهذا الجهاز حتى يختار كل جهاز (كاشير أو آيباد) طابعته الخاصة.'}
              </span>
              <button
                type="button"
                data-testid="test-print-btn"
                disabled={busyAction !== null}
                onClick={handleTestPrint}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl theme-accent-bg text-xs font-extrabold cursor-pointer disabled:opacity-60"
              >
                <Printer className="w-3.5 h-3.5" />
                {busyAction === 'test'
                  ? en
                    ? 'Sending…'
                    : 'جاري الإرسال…'
                  : en
                    ? 'Print Test Page'
                    : 'طباعة صفحة تجربة'}
              </button>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
              {en ? 'Paper Width' : 'مقاس الورق الحراري'}
            </label>
            <select
              value={settings.paperWidth}
              onChange={(e) => updateSettings({ paperWidth: e.target.value as PaperWidth })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            >
              <option value="80mm">80mm</option>
              <option value="58mm">58mm</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
              {en ? 'Auto-Print Mode' : 'وضع الطباعة التلقائية'}
            </label>
            <select
              value={settings.autoPrintMode}
              onChange={(e) => updateSettings({ autoPrintMode: e.target.value as AutoPrintMode })}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
            >
              <option value="preview">{en ? 'Preview Ticket First' : 'معاينة التذكرة أولاً'}</option>
              <option value="direct">{en ? 'Send Directly to Printer' : 'إرسال مباشر للطابعة'}</option>
            </select>
          </div>
        </div>

        {/* All World Currencies Selector */}
        <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/40 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs font-extrabold text-slate-800 dark:text-slate-100">
              <Coins className="w-4 h-4 text-amber-600" />
              <span>
                {en
                  ? 'Primary Store Currency (All World Currencies)'
                  : 'العملة الرئيسية للمتجر (جميع عملات دول العالم)'}
              </span>
            </label>
            <span className="px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 text-[11px] font-bold">
              {activeCurrencyInfo
                ? en
                  ? `${activeCurrencyInfo.code} · ${activeCurrencyInfo.nameEn} (${activeCurrencyInfo.decimals} dec)`
                  : `${activeCurrencyInfo.code} · ${activeCurrencyInfo.nameAr} — ${activeCurrencyInfo.countryAr}`
                : `${settings.currency} (${settings.decimals})`}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute top-1/2 -translate-y-1/2 start-3" />
              <input
                type="text"
                value={currencySearch}
                onChange={(e) => setCurrencySearch(e.target.value)}
                placeholder={
                  en
                    ? 'Search country, currency, or code (e.g. Oman, OMR)...'
                    : 'ابحث باسم الدولة أو العملة (مثال: عمان، OMR، ريال)...'
                }
                className="w-full ps-9 pe-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm"
              />
            </div>

            <select
              aria-label={en ? 'Primary Store Currency' : 'اختيار العملة الرئيسية'}
              value={settings.currency}
              onChange={(e) => {
                const code = e.target.value.toUpperCase();
                const found = findCurrencyByCode(code);
                updateSettings({
                  currency: code,
                  decimals: found ? found.decimals : settings.decimals,
                });
                flashSaved();
              }}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs sm:text-sm font-bold"
            >
              {!filteredCurrencies.some((c) => c.code === settings.currency) && activeCurrencyInfo && (
                <option value={activeCurrencyInfo.code}>
                  {en
                    ? `${activeCurrencyInfo.code} — ${activeCurrencyInfo.nameEn}`
                    : `${activeCurrencyInfo.code} — ${activeCurrencyInfo.nameAr} (${activeCurrencyInfo.countryAr})`}
                </option>
              )}
              {filteredCurrencies.some((c) => c.region === 'arab') && (
                <optgroup label={en ? 'Gulf & Arab Countries' : 'دول الخليج والدول العربية'}>
                  {filteredCurrencies
                    .filter((c) => c.region === 'arab')
                    .map((c) => (
                      <option key={c.code} value={c.code}>
                        {en
                          ? `${c.code} — ${c.nameEn} (${c.decimals} dec)`
                          : `${c.code} — ${c.nameAr} (${c.countryAr})`}
                      </option>
                    ))}
                </optgroup>
              )}
              {filteredCurrencies.some((c) => c.region === 'world') && (
                <optgroup label={en ? 'All World Currencies' : 'باقي عملات دول العالم'}>
                  {filteredCurrencies
                    .filter((c) => c.region === 'world')
                    .map((c) => (
                      <option key={c.code} value={c.code}>
                        {en
                          ? `${c.code} — ${c.nameEn} (${c.decimals} dec)`
                          : `${c.code} — ${c.nameAr} (${c.countryAr})`}
                      </option>
                    ))}
                </optgroup>
              )}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
            <span>
              {en
                ? `${WORLD_CURRENCIES.length} world currencies available. Decimals update automatically.`
                : `يتوفر ${WORLD_CURRENCIES.length} عملة لدول العالم — تتغير الخانات العشرية تلقائياً وتُطبق على المتجر والفواتير فوراً.`}
            </span>
            <span className="font-bold ltr-num">
              {en ? `Decimals: ${settings.decimals}` : `الخانات العشرية: ${settings.decimals}`}
            </span>
          </div>
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
            {en ? 'Receipt Footer' : 'تذييل الإيصال الحراري'}
          </label>
          <input
            type="text"
            value={settings.receiptFooter}
            onChange={(e) => updateSettings({ receiptFooter: e.target.value })}
            className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
          />
        </div>
      </section>

      {/* 3.5 Social Media Links (Per-platform visibility toggles) */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Share2 className="w-4 h-4 text-amber-600" />
            <h2 className="text-sm font-bold font-display text-slate-900 dark:text-white">
              {en ? 'Social Media Links' : 'روابط التواصل الاجتماعي'}
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {en
              ? 'Enable only the accounts you want to display as small unified-color icons inside the welcome banner.'
              : 'تحكم في إظهار أو إخفاء كل حساب (تظهر الأيقونات بشكل صغير ولون واحد موحد داخل بطاقة الترحيب).'}
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {SOCIAL_PLATFORMS.map((platform) => {
            const entry = socialLinksState[platform.id] || { enabled: false, url: '' };
            const normalized = normalizeSocialUrl(platform.id, entry.url);
            const isMail = platform.id === 'email';
            return (
              <div
                key={platform.id}
                className={`p-3.5 rounded-xl border transition-colors space-y-2.5 ${
                  entry.enabled
                    ? 'border-amber-400/80 bg-amber-50/40 dark:bg-amber-950/15'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-800/40'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-8 h-8 rounded-lg theme-nav text-white flex items-center justify-center shrink-0 shadow-sm">
                      <SocialBrandIcon platform={platform.id} className="w-4 h-4" />
                    </div>
                    <span className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                      {en ? platform.labelEn : platform.labelAr}
                    </span>
                  </div>

                  <label className="inline-flex items-center gap-1.5 text-[11px] font-bold cursor-pointer select-none shrink-0">
                    <input
                      type="checkbox"
                      checked={Boolean(entry.enabled)}
                      onChange={(e) =>
                        updateSocialLink(platform.id, { enabled: e.target.checked })
                      }
                      className="accent-amber-500 w-4 h-4"
                    />
                    <span
                      className={
                        entry.enabled
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-slate-500 dark:text-slate-400'
                      }
                    >
                      {entry.enabled
                        ? en
                          ? 'Shown'
                          : 'ظاهر'
                        : en
                          ? 'Hidden'
                          : 'مخفي'}
                    </span>
                  </label>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type={isMail ? 'email' : 'text'}
                    dir="ltr"
                    value={entry.url}
                    onChange={(e) =>
                      updateSocialLink(platform.id, { url: e.target.value })
                    }
                    placeholder={en ? platform.placeholderEn : platform.placeholderAr}
                    className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white placeholder:text-slate-400"
                  />
                  {normalized && (
                    <a
                      href={normalized}
                      target={isMail ? undefined : '_blank'}
                      rel={isMail ? undefined : 'noopener noreferrer'}
                      title={en ? 'Test link' : 'تجربة الرابط'}
                      className="w-9 h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-amber-500 flex items-center justify-center shrink-0"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. Hidden Admin & iPad Kiosk Secret Links */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-amber-600" />
            <h2 className="text-sm font-bold font-display text-slate-900 dark:text-white">
              {en
                ? 'Hidden Admin & iPad Links (Security)'
                : 'الروابط السرية للوحة التحكم والآيباد'}
            </h2>
          </div>
          <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
            <input
              type="checkbox"
              checked={settings.adminLockEnabled}
              onChange={(e) => updateSettings({ adminLockEnabled: e.target.checked })}
              className="accent-amber-500 w-4 h-4"
            />
            {settings.adminLockEnabled
              ? en
                ? 'Hidden from customers (ON)'
                : 'مخفي عن الزبائن (مفعل)'
              : en
                ? 'Public tabs shown'
                : 'الأزرار ظاهرة'}
          </label>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          {en
            ? 'Customers on the main URL only see the store menu. Use the secret words below to open the Admin login or the iPad self-order screen.'
            : 'العميل في الرابط الرئيسي يرى قائمة المتجر فقط دون أي أزرار للكاشير أو المطبخ أو الأرباح. استخدم الكلمتين السريتين أدناه لفتح لوحة التحكم أو شاشة الآيباد.'}
        </p>

        {/* Admin Credentials & Secret Slug */}
        <div className="space-y-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <h3 className="text-xs font-bold text-slate-700 dark:text-slate-200">
            {en ? '1) Admin Panel Secret Word & Login' : '١) رابط وكلمة مرور لوحة التحكم والكاشير'}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                {en ? 'Secret URL Word' : 'كلمة الرابط السرية'}
              </label>
              <input
                type="text"
                dir="ltr"
                value={settings.adminSlug}
                onChange={(e) => updateSettings({ adminSlug: e.target.value })}
                placeholder="admin"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                {en ? 'Username' : 'اسم المستخدم'}
              </label>
              <input
                type="text"
                dir="ltr"
                value={settings.adminUsername}
                onChange={(e) => updateSettings({ adminUsername: e.target.value })}
                placeholder="admin"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                {en ? 'Password' : 'كلمة المرور'}
              </label>
              <input
                type="password"
                dir="ltr"
                value={settings.adminPassword}
                onChange={(e) => updateSettings({ adminPassword: e.target.value })}
                placeholder="••••••"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
              />
            </div>
          </div>

          <div className="flex gap-2">
            <input
              type="text"
              readOnly
              dir="ltr"
              value={secretAdminUrl}
              className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-xs font-mono"
            />
            <button
              type="button"
              onClick={() => copySecretLink(secretAdminUrl, 'رابط الإدارة السري', 'Admin link')}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-xs font-bold whitespace-nowrap cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              {en ? 'Copy' : 'نسخ'}
            </button>
          </div>
        </div>

        {/* Secret iPad Kiosk Slug */}
        <div className="space-y-3 pt-3 border-t border-slate-100 dark:border-slate-800">
          <h3 className="text-xs font-bold text-slate-700 dark:text-slate-200">
            {en ? '2) iPad Self-Order Secret Code' : '٢) رابط آيباد الطلبات الخاصة السري'}
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
            <div>
              <label className="block text-[11px] font-bold text-slate-500 mb-1">
                {en ? 'iPad URL Code / Word' : 'رمز / كلمة رابط الآيباد'}
              </label>
              <input
                type="text"
                dir="ltr"
                value={settings.kioskSlug}
                onChange={(e) => updateSettings({ kioskSlug: e.target.value })}
                placeholder="12"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm font-mono font-bold"
              />
            </div>
            <div className="sm:col-span-2 flex gap-2">
              <input
                type="text"
                readOnly
                dir="ltr"
                value={secretKioskUrl}
                className="flex-1 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-xs font-mono"
              />
              <button
                type="button"
                onClick={() => copySecretLink(secretKioskUrl, 'رابط الآيباد السري', 'iPad link')}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl theme-accent-bg text-xs font-bold whitespace-nowrap cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                {en ? 'Copy' : 'نسخ'}
              </button>
            </div>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {en
              ? `Also works with #${cleanKioskSlug} or /${cleanKioskSlug} (and #${cleanAdminSlug} or /${cleanAdminSlug} for Admin).`
              : `يعمل أيضاً بإضافة #${cleanKioskSlug} أو /${cleanKioskSlug} في آخر الرابط (وكذلك #${cleanAdminSlug} أو /${cleanAdminSlug} للإدارة).`}
          </p>
        </div>
      </section>

      {/* 5. Cloud Database Sync, Console Link & Visual Capacity Meters */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Cloud className="w-4 h-4 text-sky-600" />
            <h2 className="text-sm font-bold font-display text-slate-900 dark:text-white">
              {en ? 'Cloud Sync (Firebase Firestore)' : 'مزامنة قاعدة البيانات السحابية'}
            </h2>
          </div>
          <span
            className={`px-2.5 py-1 rounded-lg text-xs font-bold ${
              cloudStatus === 'connected'
                ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {cloudStatus === 'connected'
              ? en
                ? 'Cloud Connected'
                : 'متصل بالسحابة'
              : en
                ? 'Local Mode'
                : 'وضع محلي'}
          </span>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          {user
            ? en
              ? `Signed in as ${user.email}`
              : `مسجل الدخول بحساب: ${user.email}`
            : en
              ? 'Sign in with your Google admin account to sync products and orders across multiple devices.'
              : 'سجل الدخول بحساب Google للمدير لمزامنة الطلبات والمنتجات بين عدة أجهزة.'}
        </p>

        <div className="flex flex-wrap gap-2">
          {!user ? (
            <button
              type="button"
              onClick={signInWithGoogle}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-xs font-bold cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              {en ? 'Sign in with Google' : 'تسجيل الدخول بحساب Google'}
            </button>
          ) : (
            <>
              {isAdminUser && (
                <button
                  type="button"
                  onClick={seedDatabaseToCloud}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl theme-accent-bg text-xs font-bold cursor-pointer"
                >
                  <Cloud className="w-4 h-4" />
                  {en ? 'Sync Catalog to Cloud' : 'رفع القائمة إلى السحابة'}
                </button>
              )}
              <button
                type="button"
                onClick={signOutUser}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                {en ? 'Sign Out' : 'تسجيل الخروج'}
              </button>
            </>
          )}
        </div>

        {/* Direct Firebase Database Console & Upgrade Box */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <a
              href={firestoreConsoleUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex items-center justify-between gap-3 p-4 rounded-xl border border-amber-300/70 dark:border-amber-700/60 bg-amber-50/70 dark:bg-amber-950/25 hover:border-amber-500 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shrink-0">
                  <Database className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                    {en ? 'Open Firebase Database' : 'رابط الدخول إلى قاعدة البيانات'}
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate">
                    {en ? 'Manage data or upgrade storage' : 'لإدارة البيانات أو ترقية الموقع'}
                  </div>
                </div>
              </div>
              <ExternalLink className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 group-hover:-translate-y-0.5 transition-transform" />
            </a>

            <a
              href={firebaseUpgradeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="group flex items-center justify-between gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 hover:border-sky-500 transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-sky-600 text-white flex items-center justify-center shrink-0">
                  <ArrowUpRight className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                    {en ? 'Usage & Plan Upgrade' : 'متابعة الاستهلاك وترقية الباقة'}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {en ? 'Spark Free → Blaze Pay-as-you-go' : 'الخطة المجانية أو الترقية عند الامتلاء'}
                  </div>
                </div>
              </div>
              <ExternalLink className="w-4 h-4 text-slate-500 dark:text-slate-400 shrink-0 group-hover:-translate-y-0.5 transition-transform" />
            </a>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="text"
              readOnly
              dir="ltr"
              value={firestoreConsoleUrl}
              className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-[11px] font-mono text-slate-600 dark:text-slate-300"
            />
            <button
              type="button"
              onClick={() =>
                copySecretLink(firestoreConsoleUrl, 'رابط قاعدة البيانات', 'Database link')
              }
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Copy className="w-3.5 h-3.5" />
              {en ? 'Copy' : 'نسخ'}
            </button>
          </div>
        </div>

        {/* Visual Storage & Capacity Meters */}
        <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-extrabold text-slate-900 dark:text-white">
              {en
                ? 'Storage & Free-Tier Capacity Overview'
                : 'مؤشر استهلاك وسعة قاعدة البيانات (رسوم بيانية)'}
            </h3>
            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
              {en ? 'Plan: Firebase Spark (Free)' : 'الخطة الحالية: Firebase المجانية'}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Total Firestore DB Meter */}
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                  <Database className="w-3.5 h-3.5 text-sky-600" />
                  {en ? 'Database Space (Firestore)' : 'مساحة قاعدة البيانات'}
                </span>
                <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 ltr-num">
                  {formatBytes(capacityStats.totalDbBytes)} / 1 GB
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${barTone(capacityStats.dbUsedPercent)}`}
                  style={barWidthStyle(capacityStats.dbUsedPercent)}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>
                  {en
                    ? `Used: ${capacityStats.dbUsedPercent < 0.01 ? '< 0.01' : capacityStats.dbUsedPercent.toFixed(2)}%`
                    : `المستهلك: ${capacityStats.dbUsedPercent < 0.01 ? 'أقل من 0.01%' : `${capacityStats.dbUsedPercent.toFixed(2)}%`}`}
                </span>
                <span>
                  {en
                    ? `Free: ${formatBytes(capacityStats.firestoreLimitBytes - capacityStats.totalDbBytes)}`
                    : `المتبقي: ${formatBytes(capacityStats.firestoreLimitBytes - capacityStats.totalDbBytes)}`}
                </span>
              </div>
            </div>

            {/* Product Images Meter */}
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                  <ImageIcon className="w-3.5 h-3.5 text-amber-600" />
                  {en ? 'Product Images' : 'الصور المرفوعة'}
                </span>
                <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 ltr-num">
                  {capacityStats.imagesCount} / ~{capacityStats.estimatedMaxImagesInDb.toLocaleString('en-US')}
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${barTone(capacityStats.imagesUsedPercentOfDb)}`}
                  style={barWidthStyle(capacityStats.imagesUsedPercentOfDb)}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>
                  {en
                    ? `Inline size: ${formatBytes(capacityStats.imagesBytes)}`
                    : `حجم المرفوع: ${formatBytes(capacityStats.imagesBytes)}`}
                </span>
                <span>
                  {en
                    ? `Storage add-on: 5 GB`
                    : `مساحة ملفات إضافية: 5 GB`}
                </span>
              </div>
            </div>

            {/* Invoices / Orders Meter */}
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                  <Receipt className="w-3.5 h-3.5 text-emerald-600" />
                  {en ? 'Orders / Invoices Capacity' : 'سعة الفواتير والطلبات'}
                </span>
                <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 ltr-num">
                  {capacityStats.orderCount.toLocaleString('en-US')} / ~{capacityStats.estimatedMaxOrders.toLocaleString('en-US')}
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${barTone(
                    (capacityStats.orderCount / Math.max(1, capacityStats.estimatedMaxOrders)) * 100,
                  )}`}
                  style={barWidthStyle(
                    (capacityStats.orderCount / Math.max(1, capacityStats.estimatedMaxOrders)) * 100,
                  )}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>
                  {en
                    ? `Current size: ${formatBytes(capacityStats.ordersBytes)}`
                    : `الحجم الحالي: ${formatBytes(capacityStats.ordersBytes)}`}
                </span>
                <span>
                  {en
                    ? `~${formatBytes(capacityStats.avgOrderBytes)} / invoice`
                    : `متوسط الفاتورة: ${formatBytes(capacityStats.avgOrderBytes)}`}
                </span>
              </div>
            </div>

            {/* Browser Local Storage Meter */}
            <div className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100">
                  <HardDrive className="w-3.5 h-3.5 text-indigo-600" />
                  {en ? 'Device Cache (Browser)' : 'ذاكرة الجهاز المحلية'}
                </span>
                <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200 ltr-num">
                  {formatBytes(capacityStats.localStorageBytes)} / 5 MB
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${barTone(capacityStats.localUsedPercent)}`}
                  style={barWidthStyle(capacityStats.localUsedPercent)}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span>
                  {en
                    ? `Used: ${capacityStats.localUsedPercent.toFixed(1)}%`
                    : `المستهلك: ${capacityStats.localUsedPercent.toFixed(1)}%`}
                </span>
                <span>
                  {en
                    ? `${capacityStats.productCount} products · ${capacityStats.categoryCount} categories`
                    : `${capacityStats.productCount} منتج · ${capacityStats.categoryCount} قسم`}
                </span>
              </div>
            </div>
          </div>

          {/* Daily & Monthly Free Quotas Summary Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 border-t-2 border-t-sky-500 bg-white dark:bg-slate-900 space-y-1">
              <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                {en ? 'Daily Reads' : 'قراءات يومية مجانية'}
              </div>
              <div className="text-sm font-extrabold text-slate-900 dark:text-white ltr-num">
                {FIREBASE_SPARK_LIMITS.dailyReads.toLocaleString('en-US')}
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                {en ? 'Resets every 24h' : 'يتجدد كل 24 ساعة'}
              </div>
            </div>

            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 border-t-2 border-t-emerald-500 bg-white dark:bg-slate-900 space-y-1">
              <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                {en ? 'Daily Writes' : 'طلبات/حفظ يومي مجاني'}
              </div>
              <div className="text-sm font-extrabold text-slate-900 dark:text-white ltr-num">
                {FIREBASE_SPARK_LIMITS.dailyWrites.toLocaleString('en-US')}
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                {en ? 'Resets every 24h' : 'يتجدد كل 24 ساعة'}
              </div>
            </div>

            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 border-t-2 border-t-amber-500 bg-white dark:bg-slate-900 space-y-1">
              <div className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                {en ? 'Monthly Transfer' : 'نقل بيانات شهري'}
              </div>
              <div className="text-sm font-extrabold text-slate-900 dark:text-white ltr-num">
                {FIREBASE_SPARK_LIMITS.monthlyBandwidthGB} GB
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                {en ? 'Free egress / month' : 'سحب بيانات مجاني / شهر'}
              </div>
            </div>

            <div className="p-3 rounded-xl border border-slate-200 dark:border-slate-800 border-t-2 border-t-indigo-500 bg-white dark:bg-slate-900 space-y-1">
              <div className="flex items-center gap-1 text-[10px] font-bold text-slate-500 dark:text-slate-400">
                <Layers className="w-3 h-3" />
                {en ? 'Catalog Items' : 'المنتجات الحالية'}
              </div>
              <div className="text-sm font-extrabold text-slate-900 dark:text-white ltr-num">
                {capacityStats.productCount}
              </div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400 ltr-num">
                {formatBytes(capacityStats.productsBytes)}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
