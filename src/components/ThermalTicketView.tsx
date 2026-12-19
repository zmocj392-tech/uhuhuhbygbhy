import React from 'react';
import {
  ORDER_TYPE_LABELS,
  Order,
  PAYMENT_METHOD_LABELS,
  StoreSettings,
} from '../types/pos';
import { formatMoney, formatOrderDateTime } from '../utils/posLogic';
import { formatPhoneWithCountryCode } from '../data/currencies';

interface ThermalTicketViewProps {
  order: Order;
  settings: StoreSettings;
  ticketType: 'kitchen' | 'receipt';
  compact?: boolean;
}

export const ThermalTicketView: React.FC<ThermalTicketViewProps> = ({
  order,
  settings,
  ticketType,
  compact = false,
}) => {
  const is58 = settings.paperWidth === '58mm';
  const widthClass = compact
    ? is58
      ? 'w-[52mm] text-[10px]'
      : 'w-[74mm] text-[11px]'
    : is58
      ? 'w-full max-w-[260px] text-[11px]'
      : 'w-full max-w-[320px] text-[12px]';

  const typeEn = ORDER_TYPE_LABELS[order.orderType].en.toUpperCase();
  const typeAr = ORDER_TYPE_LABELS[order.orderType].ar;
  const payEn = PAYMENT_METHOD_LABELS[order.paymentMethod].en.toUpperCase();
  const payAr = PAYMENT_METHOD_LABELS[order.paymentMethod].ar;
  const formattedCustomerPhone = order.customerPhone
    ? formatPhoneWithCountryCode(order.customerPhone, settings.currency)
    : '';

  return (
    <div
      dir="ltr"
      className={`${widthClass} mx-auto bg-white text-black font-mono border-2 border-black ${
        compact ? 'p-2' : 'p-4 shadow-sm'
      } leading-snug select-text`}
    >
      {/* Store Header */}
      <div className="text-center border-b-2 border-dashed border-black pb-2 mb-2">
        <div className="font-bold text-base tracking-wide uppercase">
          {settings.storeNameEn}
        </div>
        <div className="font-sans font-bold text-sm mt-0.5" dir="rtl">
          {settings.storeNameAr}
        </div>
        <div className="mt-1 inline-block border-2 border-black px-2 py-0.5 font-bold text-[11px] uppercase">
          {ticketType === 'kitchen' ? 'KITCHEN TICKET / المطبخ' : 'CUSTOMER RECEIPT / إيصال'}
        </div>
        <div className="font-extrabold text-xl mt-1.5 tabular-nums">
          #{order.orderNumber}
        </div>
        <div className="text-[10px] font-bold mt-0.5 tabular-nums">
          {formatOrderDateTime(order.createdAt)}
        </div>
      </div>

      {/* Order Target Meta */}
      <div className="border-b-2 border-dashed border-black pb-2 mb-2 space-y-1">
        <div className="flex justify-between font-bold">
          <span>TYPE:</span>
          <span>
            {typeEn} / {typeAr}
          </span>
        </div>
        <div className="flex justify-between font-bold">
          <span>TARGET:</span>
          <span className="font-sans font-extrabold text-[13px]" dir="rtl">
            {order.targetLabel}
          </span>
        </div>
        {order.customerName?.trim() && (
          <div className="flex justify-between font-bold gap-2">
            <span>NAME:</span>
            <span className="font-sans font-extrabold text-[12px] truncate" dir="auto">
              {order.customerName.trim()}
            </span>
          </div>
        )}
        {formattedCustomerPhone && (
          <div className="flex justify-between font-bold">
            <span>PHONE:</span>
            <span className="tabular-nums ltr-num" dir="ltr">
              {formattedCustomerPhone}
            </span>
          </div>
        )}
        {order.kitchenNote && (
          <div className="mt-1 border border-black p-1.5 text-[11px] font-sans font-bold" dir="rtl">
            ملاحظة: {order.kitchenNote}
          </div>
        )}
      </div>

      {/* Items Header */}
      <div className="flex justify-between text-[10px] font-extrabold border-b border-black pb-1 mb-1.5">
        <span>QTY x ITEM / الصنف</span>
        <span>{ticketType === 'receipt' ? 'PRICE' : 'QTY'}</span>
      </div>

      {/* Items */}
      <div className="border-b-2 border-dashed border-black pb-2 mb-2 space-y-2">
        {order.items.map((item, idx) => (
          <div key={`${item.productId}-${idx}`} className="border-b border-dotted border-neutral-500 pb-1 last:border-b-0 last:pb-0">
            <div className="flex justify-between items-start gap-2 font-bold">
              <span>
                {item.quantity}x {item.nameEn}
              </span>
              <span className="tabular-nums shrink-0">
                {ticketType === 'receipt'
                  ? item.lineTotal.toFixed(settings.decimals)
                  : `x${item.quantity}`}
              </span>
            </div>
            <div className="font-sans text-[11px] font-semibold pr-1" dir="rtl">
              {item.name}
            </div>
            {item.note && (
              <div className="font-sans text-[10px] font-bold mt-0.5" dir="rtl">
                * {item.note}
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Totals & Payment */}
      {ticketType === 'receipt' ? (
        <div className="space-y-1 border-b-2 border-dashed border-black pb-2 mb-2">
          <div className="flex justify-between items-center font-extrabold text-base">
            <span>TOTAL / الإجمالي</span>
            <span className="tabular-nums">
              {formatMoney(order.total, settings.currency, settings.decimals)}
            </span>
          </div>
          {settings.enablePaymentMethodSelection && (
            <div className="flex justify-between text-[11px] font-bold pt-1">
              <span>METHOD:</span>
              <span>
                {payEn} / {payAr}
              </span>
            </div>
          )}
        </div>
      ) : (
        <div className="border-b-2 border-dashed border-black pb-2 mb-2 flex justify-between font-bold text-xs">
          <span>TOTAL ITEMS:</span>
          <span className="tabular-nums">
            {order.items.reduce((sum, i) => sum + i.quantity, 0)}
          </span>
        </div>
      )}

      {/* Footer */}
      <div className="text-center text-[10px] font-bold">
        <div className="font-sans">{settings.receiptFooter}</div>
      </div>
    </div>
  );
};
