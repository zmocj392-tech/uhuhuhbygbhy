import React, { useCallback, useEffect, useState } from 'react';
import { X, Lock } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { StoreProvider, useStore } from './context/StoreContext';
import { TopBar } from './components/TopBar';
import { StorefrontView } from './components/StorefrontView';
import { KioskView } from './components/KioskView';
import { PosView } from './components/PosView';
import { ProductsView } from './components/ProductsView';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import { ThermalPrintOverlay } from './components/ThermalPrintOverlay';
import { OrderEditModal } from './components/OrderEditModal';
import { AppView } from './types/pos';
import { detectSecretRouteMode } from './utils/posLogic';

function detectInitialTable(): string {
  if (typeof window === 'undefined') return '';
  const params = new URLSearchParams(window.location.search);
  return (params.get('table') || '').trim();
}

const AdminLoginModal: React.FC<{ onSuccess: () => void }> = ({ onSuccess }) => {
  const {
    language,
    adminLoginModalOpen,
    setAdminLoginModalOpen,
    unlockAdmin,
  } = useStore();
  const en = language === 'en';
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(false);

  if (!adminLoginModalOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const ok = unlockAdmin(username, password);
    if (!ok) {
      setError(true);
    } else {
      setError(false);
      setUsername('');
      setPassword('');
      onSuccess();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-[2px] flex items-center justify-center p-4"
    >
      <form
        onSubmit={handleSubmit}
        className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-sm p-6 space-y-4"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-amber-600" />
            <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">
              {en ? 'Admin Login' : 'تسجيل دخول لوحة التحكم'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setAdminLoginModalOpen(false)}
            className="w-8 h-8 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <input
          type="text"
          autoComplete="username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder={en ? 'Username' : 'اسم المستخدم'}
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
        />
        <input
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder={en ? 'Password' : 'كلمة المرور'}
          className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-sm"
        />
        {error && (
          <p className="text-xs font-bold text-rose-600">
            {en ? 'Invalid username or password.' : 'اسم المستخدم أو كلمة المرور غير صحيحة.'}
          </p>
        )}
        <button
          type="submit"
          className="w-full py-2.5 rounded-xl theme-accent-bg font-bold text-sm cursor-pointer"
        >
          {en ? 'Unlock Admin Panel' : 'دخول لوحة التحكم'}
        </button>
      </form>
    </div>
  );
};

const AppShell: React.FC = () => {
  const {
    toastMessage,
    dismissToast,
    editingOrder,
    setEditingOrder,
    settings,
    isAdminUnlocked,
    lockAdmin,
    setAdminLoginModalOpen,
  } = useStore();
  const [activeView, setActiveView] = useState<AppView>('storefront');
  const [initialTable] = useState<string>(() => detectInitialTable());

  const showAdminNav = !settings.adminLockEnabled || isAdminUnlocked;

  const evaluateSecretUrl = useCallback(() => {
    if (typeof window === 'undefined') return;
    const mode = detectSecretRouteMode(
      {
        pathname: window.location.pathname,
        search: window.location.search,
        hash: window.location.hash,
      },
      settings.adminSlug,
      settings.kioskSlug,
    );

    if (mode === 'admin') {
      if (isAdminUnlocked || !settings.adminLockEnabled) {
        setActiveView('pos');
      } else {
        setAdminLoginModalOpen(true);
      }
    } else if (mode === 'kiosk') {
      setActiveView('kiosk');
    } else if (!isAdminUnlocked && settings.adminLockEnabled) {
      setActiveView('storefront');
    }
  }, [isAdminUnlocked, setAdminLoginModalOpen, settings.adminLockEnabled, settings.adminSlug, settings.kioskSlug]);

  useEffect(() => {
    evaluateSecretUrl();
    window.addEventListener('hashchange', evaluateSecretUrl);
    window.addEventListener('popstate', evaluateSecretUrl);
    return () => {
      window.removeEventListener('hashchange', evaluateSecretUrl);
      window.removeEventListener('popstate', evaluateSecretUrl);
    };
  }, [evaluateSecretUrl]);

  const handleLockAndExit = () => {
    lockAdmin();
    setActiveView('storefront');
    if (typeof window !== 'undefined') {
      try {
        window.history.replaceState({}, '', '/');
      } catch {
        // Ignore history restrictions in sandboxed previews
      }
    }
  };

  // Strict view guard: never render admin screens when locked
  const effectiveView: AppView = showAdminNav
    ? activeView
    : activeView === 'kiosk'
      ? 'kiosk'
      : 'storefront';

  return (
    <div className="min-h-screen flex flex-col bg-[var(--theme-bg)] text-slate-900 dark:text-slate-100 transition-colors">
      <TopBar
        activeView={effectiveView}
        onSelectView={setActiveView}
        showAdminNav={showAdminNav}
        isKioskMode={!showAdminNav && effectiveView === 'kiosk'}
        onLockAndExit={handleLockAndExit}
      />

      <main className={`flex-1 ${showAdminNav ? 'pb-20 md:pb-0' : ''}`}>
        {effectiveView === 'storefront' && <StorefrontView initialTable={initialTable} />}
        {effectiveView === 'kiosk' && <KioskView />}
        {showAdminNav && effectiveView === 'pos' && <PosView />}
        {showAdminNav && effectiveView === 'products' && <ProductsView />}
        {showAdminNav && effectiveView === 'reports' && <ReportsView />}
        {showAdminNav && effectiveView === 'settings' && <SettingsView />}
      </main>

      {showAdminNav && (
        <OrderEditModal order={editingOrder} onClose={() => setEditingOrder(null)} />
      )}
      {(showAdminNav || effectiveView === 'kiosk') && <ThermalPrintOverlay />}
      <AdminLoginModal onSuccess={() => setActiveView('pos')} />

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-20 inset-x-4 z-50 flex justify-center pointer-events-none"
        >
          <div className="pointer-events-auto max-w-md bg-slate-900 dark:bg-slate-800 text-white border border-white/15 px-4 py-3 rounded-xl shadow-xl flex items-center gap-3">
            <span className="text-sm font-medium leading-snug">{toastMessage}</span>
            <button
              type="button"
              onClick={dismissToast}
              aria-label="Close notification"
              className="text-slate-300 hover:text-white p-1 shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <StoreProvider>
        <AppShell />
      </StoreProvider>
    </ErrorBoundary>
  );
}
