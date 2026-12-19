import React, { useMemo, useState } from 'react';
import {
  TrendingUp,
  DollarSign,
  Wallet,
  AlertCircle,
  Download,
  Printer,
  Edit3,
  Trash2,
  CreditCard,
  Banknote,
  Landmark,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { PAYMENT_METHOD_LABELS, ReportPeriod } from '../types/pos';
import {
  computeProfitReport,
  exportOrdersToCsv,
  formatMoney,
  formatOrderDateTime,
  roundMoney,
} from '../utils/posLogic';

export const ReportsView: React.FC = () => {
  const {
    language,
    orders,
    settings,
    toggleOrderPaid,
    setEditingOrder,
    clearAllOrders,
    notify,
  } = useStore();
  const en = language === 'en';

  const [period, setPeriod] = useState<ReportPeriod>('monthly');
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'unpaid'>('all');
  const [confirmClearOpen, setConfirmClearOpen] = useState(false);

  const report = useMemo(
    () => computeProfitReport(orders, period, statusFilter, new Date(), settings.decimals),
    [orders, period, statusFilter, settings.decimals],
  );

  const handleExportCsv = () => {
    const csv = exportOrdersToCsv(report.filteredOrders, settings);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `karak-profits-${period}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify(en ? 'CSV report downloaded.' : 'تم تصدير تقرير الأرباح بصيغة CSV.');
  };

  const handleExportPrintableHtml = () => {
    const rows = report.filteredOrders
      .map((o) => {
        const profit = roundMoney(o.total - o.costTotal, settings.decimals);
        return `<tr>
          <td>#${o.orderNumber}</td>
          <td>${formatOrderDateTime(o.createdAt)}</td>
          <td>${o.targetLabel}</td>
          <td>${o.paid ? 'مدفوع' : 'غير مدفوع'}</td>
          <td>${PAYMENT_METHOD_LABELS[o.paymentMethod].ar}</td>
          <td>${o.total.toFixed(settings.decimals)}</td>
          <td>${o.costTotal.toFixed(settings.decimals)}</td>
          <td>${profit.toFixed(settings.decimals)}</td>
        </tr>`;
      })
      .join('');

    const html = `<!doctype html><html dir="rtl" lang="ar"><head><meta charset="utf-8"><title>${settings.storeNameAr} - تقرير الأرباح</title>
    <style>body{font-family:system-ui,sans-serif;padding:24px;color:#0f172a}h1{margin:0 0 8px}table{width:100%;border-collapse:collapse;margin-top:16px}th,td{border:1px solid #cbd5e1;padding:8px;text-align:right;font-size:13px}th{background:#f1f5f9}.grid{display:flex;gap:12px;margin:16px 0}.card{flex:1;border:1px solid #cbd5e1;padding:12px;border-radius:8px}</style></head>
    <body><h1>${settings.storeNameAr} — تقرير الأرباح والمبيعات</h1>
    <p>الفترة: ${period} · العملة: ${settings.currency}</p>
    <div class="grid">
      <div class="card"><b>إجمالي المبيعات</b><div>${formatMoney(report.revenue, settings.currency, settings.decimals)}</div></div>
      <div class="card"><b>التكلفة</b><div>${formatMoney(report.cost, settings.currency, settings.decimals)}</div></div>
      <div class="card"><b>صافي الربح</b><div>${formatMoney(report.netProfit, settings.currency, settings.decimals)} (${report.marginPercent}%)</div></div>
      <div class="card"><b>غير مدفوع</b><div>${formatMoney(report.unpaidTotal, settings.currency, settings.decimals)} (${report.unpaidCount})</div></div>
    </div>
    <table><thead><tr><th>رقم</th><th>التاريخ</th><th>الوجهة</th><th>الحالة</th><th>الدفع</th><th>المبيعات</th><th>التكلفة</th><th>الربح</th></tr></thead><tbody>${rows}</tbody></table>
    </body></html>`;

    const blob = new Blob([html], { type: 'text/html;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `karak-report-${period}.html`;
    a.click();
    URL.revokeObjectURL(url);
    notify(en ? 'Printable report downloaded (open and Print to PDF).' : 'تم تحميل التقرير القابل للطباعة (PDF).');
  };

  const periods: { id: ReportPeriod; ar: string; en: string }[] = [
    { id: 'daily', ar: 'يومي', en: 'Daily' },
    { id: 'weekly', ar: 'أسبوعي', en: 'Weekly' },
    { id: 'monthly', ar: 'شهري', en: 'Monthly' },
    { id: 'all', ar: 'الكل', en: 'All Time' },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-5 space-y-5">
      {/* Header & Filters */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold font-display text-slate-900 dark:text-white">
            {en ? 'Profits & Financial Reports' : 'الأرباح والتقارير المالية'}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {en
              ? `${report.orderCount} invoices included`
              : `${report.orderCount} فاتورة ضمن الفترة المحددة`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
            {periods.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setPeriod(p.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                  period === p.id
                    ? 'theme-accent-bg shadow-sm'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {en ? p.en : p.ar}
              </button>
            ))}
          </div>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'paid' | 'unpaid')}
            className="px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-bold"
          >
            <option value="all">{en ? 'All Statuses' : 'جميع الحالات'}</option>
            <option value="paid">{en ? 'Paid Only' : 'المدفوعة فقط'}</option>
            <option value="unpaid">{en ? 'Unpaid Only' : 'غير المدفوعة فقط'}</option>
          </select>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 dark:bg-slate-700 text-white text-xs font-bold cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            CSV
          </button>

          <button
            type="button"
            onClick={handleExportPrintableHtml}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-bold cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            {en ? 'PDF Report' : 'تقرير PDF'}
          </button>

          <button
            type="button"
            onClick={() => setConfirmClearOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-xs font-bold cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {en ? 'Clear Month' : 'تصفير الشهر'}
          </button>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
            <span>{en ? 'Total Revenue' : 'إجمالي المبيعات'}</span>
            <DollarSign className="w-4 h-4 text-sky-600" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {formatMoney(report.revenue, settings.currency, settings.decimals)}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500 dark:text-slate-400">
            <span>{en ? 'Total Cost' : 'إجمالي التكلفة'}</span>
            <Wallet className="w-4 h-4 text-slate-500" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white tabular-nums">
            {formatMoney(report.cost, settings.currency, settings.decimals)}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-emerald-200 dark:border-emerald-900/60 p-4 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-emerald-700 dark:text-emerald-400">
            <span>{en ? 'Net Profit' : 'صافي الربح'}</span>
            <TrendingUp className="w-4 h-4" />
          </div>
          <div className="text-2xl font-extrabold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {formatMoney(report.netProfit, settings.currency, settings.decimals)}
          </div>
          <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
            {en ? 'Margin: ' : 'هامش الربح: '}
            <span className="ltr-num">{report.marginPercent}%</span>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-rose-200 dark:border-rose-900/60 p-4 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold text-rose-700 dark:text-rose-400">
            <span>{en ? 'Unpaid Total' : 'المبالغ غير المدفوعة'}</span>
            <AlertCircle className="w-4 h-4" />
          </div>
          <div className="text-2xl font-extrabold text-rose-700 dark:text-rose-400 tabular-nums">
            {formatMoney(report.unpaidTotal, settings.currency, settings.decimals)}
          </div>
          <div className="text-xs font-bold text-slate-500 dark:text-slate-400 tabular-nums">
            {en ? `${report.unpaidCount} unpaid orders` : `${report.unpaidCount} فواتير آجلة`}
          </div>
        </div>
      </div>

      {/* 3 Payment Breakdown Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-100 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
            <Banknote className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
              {en ? 'Paid — Cash' : 'كاش (مدفوع)'}
            </div>
            <div className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums">
              {formatMoney(report.cashTotal, settings.currency, settings.decimals)}
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-sky-100 dark:bg-sky-950/50 text-sky-700 dark:text-sky-400 flex items-center justify-center">
            <CreditCard className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
              {en ? 'Paid — Card' : 'بطاقة (مدفوع)'}
            </div>
            <div className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums">
              {formatMoney(report.cardTotal, settings.currency, settings.decimals)}
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 flex items-center justify-center">
            <Landmark className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-bold text-slate-500 dark:text-slate-400">
              {en ? 'Paid — Transfer' : 'تحويل بنكي (مدفوع)'}
            </div>
            <div className="text-lg font-extrabold text-slate-900 dark:text-white tabular-nums">
              {formatMoney(report.transferTotal, settings.currency, settings.decimals)}
            </div>
          </div>
        </div>
      </div>

      {/* Invoices Table */}
      <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h2 className="text-sm font-bold font-display text-slate-900 dark:text-white">
            {en ? 'Invoices Log' : 'سجل الفواتير التفصيلي'}
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 dark:bg-slate-800/70 text-xs font-bold text-slate-600 dark:text-slate-300">
              <tr>
                <th className="text-start px-4 py-3">#</th>
                <th className="text-start px-4 py-3">{en ? 'Date' : 'التاريخ'}</th>
                <th className="text-start px-4 py-3">{en ? 'Target' : 'الوجهة'}</th>
                <th className="text-start px-4 py-3">{en ? 'Payment' : 'الدفع'}</th>
                <th className="text-start px-4 py-3">{en ? 'Total' : 'المبيعات'}</th>
                <th className="text-start px-4 py-3">{en ? 'Cost' : 'التكلفة'}</th>
                <th className="text-start px-4 py-3">{en ? 'Profit' : 'الربح'}</th>
                <th className="text-end px-4 py-3">{en ? 'Edit' : 'تعديل'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {report.filteredOrders.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-slate-500">
                    {en ? 'No invoices match the selected filter.' : 'لا توجد فواتير مطابقة للفترة المختارة.'}
                  </td>
                </tr>
              ) : (
                report.filteredOrders.map((o) => {
                  const profit = roundMoney(o.total - o.costTotal, settings.decimals);
                  return (
                    <tr key={o.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-extrabold ltr-num">#{o.orderNumber}</td>
                      <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                        <span className="ltr-num">{formatOrderDateTime(o.createdAt)}</span>
                      </td>
                      <td className="px-4 py-3 font-bold">{o.targetLabel}</td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => toggleOrderPaid(o.id)}
                          className={`px-2 py-0.5 rounded-md text-[11px] font-bold cursor-pointer ${
                            o.paid
                              ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                              : 'bg-rose-100 dark:bg-rose-950/60 text-rose-800 dark:text-rose-300'
                          }`}
                        >
                          {o.paid
                            ? `${en ? PAYMENT_METHOD_LABELS[o.paymentMethod].en : PAYMENT_METHOD_LABELS[o.paymentMethod].ar} ✓`
                            : en
                              ? 'Unpaid'
                              : 'غير مدفوع'}
                        </button>
                      </td>
                      <td className="px-4 py-3 tabular-nums font-bold">{o.total.toFixed(settings.decimals)}</td>
                      <td className="px-4 py-3 tabular-nums text-slate-500">{o.costTotal.toFixed(settings.decimals)}</td>
                      <td className="px-4 py-3 tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                        {profit.toFixed(settings.decimals)}
                      </td>
                      <td className="px-4 py-3 text-end">
                        <button
                          type="button"
                          onClick={() => setEditingOrder(o)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-xs font-bold hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          {en ? 'Add-on' : 'إضافة'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Confirm Clear Month Modal */}
      {confirmClearOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 max-w-sm w-full space-y-4">
            <h2 className="text-base font-bold font-display text-slate-900 dark:text-white">
              {en ? 'Clear All Monthly Invoices?' : 'تأكيد تصفير فواتير الشهر؟'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              {en
                ? 'Export a CSV or PDF backup first. Clearing removes all local orders from this browser.'
                : 'يُنصح بتصدير نسخة CSV أو PDF أولاً. هذه الخطوة ستمسح الفواتير الحالية لبدء شهر جديد.'}
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={async () => {
                  await clearAllOrders();
                  setConfirmClearOpen(false);
                }}
                className="flex-1 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-bold hover:bg-rose-700 cursor-pointer"
              >
                {en ? 'Yes, Clear' : 'نعم، تصفير الآن'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmClearOpen(false)}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                {en ? 'Cancel' : 'إلغاء'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
