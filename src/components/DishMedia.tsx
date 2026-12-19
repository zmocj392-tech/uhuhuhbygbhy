import React, { useState } from 'react';
import { Coffee, Flame, UtensilsCrossed, IceCreamCone, CupSoda } from 'lucide-react';
import { useStore } from '../context/StoreContext';

interface DishMediaProps {
  src: string;
  alt: string;
  category: string;
  sku?: string;
  className?: string;
  compact?: boolean;
}

function pickCategoryVisual(category: string) {
  const c = category.toLowerCase();
  if (c.includes('chai') || c.includes('drink') || c.includes('tea') || c.includes('كرك')) {
    return { bg: 'bg-amber-50 dark:bg-amber-950/30', iconColor: 'text-amber-700 dark:text-amber-400', Icon: Coffee };
  }
  if (c.includes('paratha') || c.includes('bread') || c.includes('grill')) {
    return { bg: 'bg-orange-50 dark:bg-orange-950/30', iconColor: 'text-orange-700 dark:text-orange-400', Icon: Flame };
  }
  if (c.includes('sweet') || c.includes('dessert') || c.includes('cold')) {
    return { bg: 'bg-emerald-50 dark:bg-emerald-950/30', iconColor: 'text-emerald-700 dark:text-emerald-400', Icon: IceCreamCone };
  }
  if (c.includes('snack') || c.includes('samosa')) {
    return { bg: 'bg-slate-100 dark:bg-slate-800/80', iconColor: 'text-slate-700 dark:text-slate-300', Icon: UtensilsCrossed };
  }
  return { bg: 'bg-stone-100 dark:bg-slate-800', iconColor: 'text-stone-600 dark:text-slate-300', Icon: CupSoda };
}

export const DishMedia: React.FC<DishMediaProps> = ({
  src,
  alt,
  category,
  sku,
  className = 'w-full h-full object-cover',
  compact = false,
}) => {
  const [failed, setFailed] = useState(false);
  const { categories, language } = useStore();
  const matched = categories.find((c) => c.id === category);
  const rawLabel = matched ? (language === 'en' ? matched.en : matched.ar) : category;
  const label = /^cat_\d+$/.test(rawLabel) ? '' : rawLabel;
  const style = pickCategoryVisual(category);
  const Icon = style.Icon;

  if (!src || failed) {
    if (compact) {
      return (
        <div
          className={`w-full h-full flex flex-col items-center justify-center p-1.5 select-none overflow-hidden ${style.bg}`}
        >
          <Icon className={`w-6 h-6 sm:w-7 sm:h-7 opacity-85 ${style.iconColor}`} />
          {sku && (
            <span className="text-[9px] sm:text-[10px] text-slate-500 dark:text-slate-400 font-mono mt-1 ltr-num truncate max-w-full">
              {sku}
            </span>
          )}
        </div>
      );
    }
    return (
      <div
        className={`w-full h-full flex flex-col items-center justify-center p-3 sm:p-4 select-none overflow-hidden ${style.bg}`}
      >
        <Icon className={`w-7 h-7 sm:w-8 sm:h-8 mb-1.5 sm:mb-2 opacity-85 ${style.iconColor}`} />
        {label && (
          <span className="text-[11px] sm:text-xs font-semibold text-slate-700 dark:text-slate-200 text-center max-w-full truncate px-1">
            {label}
          </span>
        )}
        {sku && (
          <span className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 font-mono mt-0.5 ltr-num max-w-full truncate">
            {sku}
          </span>
        )}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
      loading="lazy"
    />
  );
};
