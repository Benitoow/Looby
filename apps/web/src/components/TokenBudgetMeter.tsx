import { PauseCircle } from 'lucide-react';
import type { RoomTokenBudget } from '@looby/shared';
import type { Locale, Translations } from '../lib/i18n.js';

interface TokenBudgetMeterProps {
  locale: Locale;
  t: Translations;
  budget: RoomTokenBudget;
  onIncreaseLimit: (delta: number) => void;
}

export function TokenBudgetMeter({ locale, t, budget, onIncreaseLimit }: TokenBudgetMeterProps) {
  const pct =
    budget.limitTokens > 0 ? Math.min(100, Math.round((budget.usedTokens / budget.limitTokens) * 100)) : 0;
  const barColor = budget.paused
    ? 'bg-[#B91C1C]'
    : pct >= 80
      ? 'bg-[#B45309]'
      : 'bg-[#1D4ED8]';

  const formattedUsed = budget.usedTokens.toLocaleString(locale === 'fr' ? 'fr-FR' : 'en-US');
  const formattedLimit = budget.limitTokens.toLocaleString(locale === 'fr' ? 'fr-FR' : 'en-US');
  const formattedCost = budget.estimatedCostUsd.toFixed(4).replace('.', locale === 'fr' ? ',' : '.');

  return (
    <section>
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-xs font-semibold text-[#18181B]">{t.hubBudgetTitle}</h3>
        <span className="font-mono text-xs text-[#52525B] tabular-nums">
          {formattedUsed} / {formattedLimit}
        </span>
      </div>

      <div
        className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E6E6DF]"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className={`h-full rounded-full transition-all duration-300 ${barColor}`} style={{ width: `${pct}%` }} />
      </div>

      <p className="mt-2 text-[11px] text-[#71717A] tabular-nums">{t.hubBudgetEstCost(formattedCost)}</p>

      {budget.paused && (
        <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-[#FEF2F2] px-3 py-2 text-xs text-[#991B1B]">
          <span className="flex items-center gap-1.5">
            <PauseCircle className="h-3.5 w-3.5 shrink-0" />
            {t.hubBudgetPausedFallback}
          </span>
          <button
            type="button"
            onClick={() => onIncreaseLimit(4000)}
            className="shrink-0 font-semibold underline hover:text-[#7F1D1D]"
          >
            {t.hubBudgetUnlock}
          </button>
        </div>
      )}
    </section>
  );
}
