import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Printer, Receipt, ChefHat, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { ThermalTicketView } from './ThermalTicketView';

export const ThermalPrintOverlay: React.FC = () => {
  const {
    activePrintJob,
    settings,
    language,
    closePrintPreview,
    executePhysicalPrint,
    printOrderTicket,
  } = useStore();

  useEffect(() => {
    if (!activePrintJob) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closePrintPreview();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activePrintJob, closePrintPreview]);

  const portalRoot = typeof document !== 'undefined' ? document.body : null;
  const en = language === 'en';

  return (
    <>
      {portalRoot &&
        activePrintJob &&
        createPortal(
          <div id="thermal-print-portal">
            <ThermalTicketView
              order={activePrintJob.order}
              settings={settings}
              ticketType={activePrintJob.ticketType}
              compact
            />
          </div>,
          portalRoot,
        )}

      {activePrintJob && !activePrintJob.silent && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={en ? 'Thermal Print Preview' : 'معاينة الطباعة الحرارية'}
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-md max-h-[92vh] flex flex-col overflow-hidden">
            {/* Header */}
            <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 font-display">
                  {activePrintJob.ticketType === 'kitchen'
                    ? activePrintJob.trigger === 'auto'
                      ? en
                        ? 'Auto Kitchen Thermal Print'
                        : 'طباعة تلقائية للمطبخ'
                      : en
                        ? 'Kitchen Thermal Ticket'
                        : 'تذكرة المطبخ الحرارية'
                    : en
                      ? 'Customer Receipt'
                      : 'إيصال العميل'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {en ? `Order #${activePrintJob.order.orderNumber}` : `طلب رقم #${activePrintJob.order.orderNumber}`}
                  {' · '}
                  {settings.paperWidth}
                </p>
              </div>
              <button
                type="button"
                onClick={closePrintPreview}
                aria-label={en ? 'Close print preview' : 'إغلاق معاينة الطباعة'}
                className="w-9 h-9 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Ticket Type Switcher */}
            <div className="px-5 pt-4 pb-2">
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                <button
                  type="button"
                  onClick={() => printOrderTicket(activePrintJob.order, 'kitchen', 'manual')}
                  className={`flex items-center justify-center gap-1.5 py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                    activePrintJob.ticketType === 'kitchen'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <ChefHat className="w-3.5 h-3.5" />
                  {en ? 'Kitchen Ticket' : 'تذكرة المطبخ'}
                </button>
                <button
                  type="button"
                  onClick={() => printOrderTicket(activePrintJob.order, 'receipt', 'manual')}
                  className={`flex items-center justify-center gap-1.5 py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                    activePrintJob.ticketType === 'receipt'
                      ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Receipt className="w-3.5 h-3.5" />
                  {en ? 'Customer Receipt' : 'إيصال العميل'}
                </button>
              </div>
            </div>

            {/* Thermal Paper Preview Area */}
            <div className="flex-1 overflow-y-auto px-5 py-4 bg-slate-100 dark:bg-slate-950/60">
              <ThermalTicketView
                order={activePrintJob.order}
                settings={settings}
                ticketType={activePrintJob.ticketType}
              />
            </div>

            {/* Actions */}
            <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center gap-3">
              <button
                type="button"
                onClick={() => executePhysicalPrint(activePrintJob.order, activePrintJob.ticketType)}
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 text-sm font-bold rounded-xl theme-accent-bg hover:opacity-90 transition-opacity cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                {en ? 'Print Now' : 'طباعة حرارية الآن'}
              </button>
              <button
                type="button"
                onClick={closePrintPreview}
                className="py-2.5 px-4 text-sm font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-xl hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors cursor-pointer"
              >
                {en ? 'Close' : 'إغلاق'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
