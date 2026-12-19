import React from 'react';
import {
  Store,
  Tablet,
  Calculator,
  UtensilsCrossed,
  TrendingUp,
  Settings,
  Sun,
  Moon,
  Languages,
  LogOut,
  Coffee,
} from 'lucide-react';
import { AppView } from '../types/pos';
import { useStore } from '../context/StoreContext';

interface TopBarProps {
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  showAdminNav: boolean;
  isKioskMode: boolean;
  onLockAndExit: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeView,
  onSelectView,
  showAdminNav,
  isKioskMode,
  onLockAndExit,
}) => {
  const {
    language,
    setLanguage,
    settings,
    toggleDarkMode,
    orders,
  } = useStore();

  const en = language === 'en';
  const activeOrdersCount = orders.filter(
    (o) => o.status === 'new' || o.status === 'preparing' || o.status === 'ready',
  ).length;

  const navItems: {
    id: AppView;
    labelAr: string;
    labelEn: string;
    Icon: React.FC<{ className?: string }>;
    badge?: number;
  }[] = [
    { id: 'storefront', labelAr: 'المتجر', labelEn: 'Store', Icon: Store },
    { id: 'kiosk', labelAr: 'الآيباد', labelEn: 'iPad', Icon: Tablet },
    {
      id: 'pos',
      labelAr: 'الكاشير',
      labelEn: 'Cashier',
      Icon: Calculator,
      badge: activeOrdersCount > 0 ? activeOrdersCount : undefined,
    },
    { id: 'products', labelAr: 'المنتجات', labelEn: 'Products', Icon: UtensilsCrossed },
    { id: 'reports', labelAr: 'الأرباح', labelEn: 'Profits', Icon: TrendingUp },
    { id: 'settings', labelAr: 'الإعدادات', labelEn: 'Settings', Icon: Settings },
  ];

  const subtitle = showAdminNav
    ? `${settings.currency} · ${en ? 'Admin Panel' : 'لوحة التحكم'}`
    : isKioskMode
      ? `${settings.currency} · ${en ? 'Self-Order' : 'الطلب الذاتي'}`
      : `${settings.currency} · ${en ? 'Order Online' : 'اطلب الآن'}`;

  return (
    <>
      <header className="sticky top-0 z-40 theme-nav text-white shadow-md border-b border-white/10">
        <div className="max-w-7xl mx-auto px-3 sm:px-5 h-16 flex items-center justify-between gap-3">
          {/* Brand */}
          <div className="flex items-center gap-2.5 min-w-0 shrink text-start">
            {settings.logoDataUrl ? (
              <img
                src={settings.logoDataUrl}
                alt={en ? settings.storeNameEn : settings.storeNameAr}
                className="w-9 h-9 rounded-lg object-cover border border-white/20 shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-lg theme-accent-bg flex items-center justify-center shrink-0">
                <Coffee className="w-5 h-5" />
              </div>
            )}
            <div className="leading-tight min-w-0">
              <div className="text-sm font-bold font-display whitespace-nowrap truncate max-w-[180px] sm:max-w-none">
                {en ? settings.storeNameEn : settings.storeNameAr}
              </div>
              <div className="text-[11px] text-white/65 whitespace-nowrap">
                {subtitle}
              </div>
            </div>
          </div>

          {/* Desktop Admin Navigation — COMPLETELY HIDDEN from customers & kiosk */}
          {showAdminNav && (
            <nav
              aria-label={en ? 'Admin navigation' : 'تنقل لوحة التحكم'}
              className="hidden lg:flex items-center gap-1 py-1"
            >
              {navItems.map(({ id, labelAr, labelEn, Icon, badge }) => {
                const isActive = activeView === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectView(id)}
                    className={`relative flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      isActive
                        ? 'theme-accent-bg shadow-sm'
                        : 'text-white/80 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span>{en ? labelEn : labelAr}</span>
                    {badge !== undefined && (
                      <span
                        className={`min-w-[18px] h-[18px] px-1 rounded-md text-[10px] font-bold flex items-center justify-center tabular-nums ${
                          isActive ? 'bg-black/20 text-current' : 'bg-amber-500 text-slate-950'
                        }`}
                      >
                        {badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
          )}

          {/* Right Utility Controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setLanguage(en ? 'ar' : 'en')}
              aria-label={en ? 'Switch to Arabic' : 'Switch to English'}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <Languages className="w-3.5 h-3.5" />
              <span>{en ? 'عربي' : 'EN'}</span>
            </button>

            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label={
                settings.darkMode
                  ? en
                    ? 'Switch to light mode'
                    : 'الوضع النهاري'
                  : en
                    ? 'Switch to dark mode'
                    : 'الوضع الليلي'
              }
              className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              {settings.darkMode ? <Sun className="w-4 h-4 text-amber-300" /> : <Moon className="w-4 h-4" />}
            </button>

            {showAdminNav && (
              <button
                type="button"
                onClick={onLockAndExit}
                title={en ? 'Lock & Exit Admin' : 'قفل والخروج إلى المتجر'}
                aria-label={en ? 'Lock & Exit Admin' : 'قفل والخروج إلى المتجر'}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 text-xs font-bold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{en ? 'Lock' : 'قفل'}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation Bar — ONLY shown when Admin is unlocked */}
      {showAdminNav && (
        <nav
          aria-label={en ? 'Mobile admin navigation' : 'تنقل الجوال'}
          className="lg:hidden fixed bottom-0 inset-x-0 z-40 theme-nav text-white border-t border-white/15 shadow-[0_-4px_20px_rgba(0,0,0,0.2)] pb-[env(safe-area-inset-bottom)]"
        >
          <div className="grid grid-cols-6 gap-0.5 px-1 py-1.5">
            {navItems.map(({ id, labelAr, labelEn, Icon, badge }) => {
              const isActive = activeView === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onSelectView(id)}
                  className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 px-0.5 rounded-xl text-[10px] font-bold transition-colors cursor-pointer ${
                    isActive
                      ? 'theme-accent-bg shadow-sm'
                      : 'text-white/75 hover:text-white'
                  }`}
                >
                  <div className="relative">
                    <Icon className="w-4 h-4" />
                    {badge !== undefined && (
                      <span
                        className={`absolute -top-1.5 -end-2.5 min-w-[15px] h-[15px] px-1 rounded-full text-[9px] font-extrabold flex items-center justify-center tabular-nums ${
                          isActive ? 'bg-slate-950 text-white' : 'bg-amber-400 text-slate-950'
                        }`}
                      >
                        {badge}
                      </span>
                    )}
                  </div>
                  <span className="truncate max-w-full leading-tight">{en ? labelEn : labelAr}</span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </>
  );
};
