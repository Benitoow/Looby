import { PauseCircle, RefreshCw, Plus } from 'lucide-react';
import type { RoomTokenBudget } from '@looby/shared';

interface TokenBudgetMeterProps {
  budget: RoomTokenBudget;
  onIncreaseLimit: (delta: number) => void;
  onResetBudget: () => void;
}

export function TokenBudgetMeter({ budget, onIncreaseLimit, onResetBudget }: TokenBudgetMeterProps) {
  const pct = budget.limitTokens > 0 ? Math.min(100, Math.round((budget.usedTokens / budget.limitTokens) * 100)) : 0;
  const barColor = budget.paused
    ? 'bg-[#B91C1C]'
    : pct >= 80
      ? 'bg-[#B45309]'
      : 'bg-[#1D4ED8]';

  return (
    <section className="rounded-xl border border-[#E2E2DC] bg-white p-3.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold text-[#181A1F]">Group token budget</h3>
        <span className="font-mono text-xs text-[#5E6472] tabular-nums">
          {budget.usedTokens.toLocaleString()} / {budget.limitTokens.toLocaleString()} tok
        </span>
      </div>

      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#EFEFEA]" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className={`h-full transition-all duration-300 ${barColor}`} style={{ width: `${pct}%` }} />
      </div>

      <div className="mt-2 flex items-center justify-between text-[11px] text-[#5E6472] tabular-nums">
        <span>Est. cost: ${budget.estimatedCostUsd.toFixed(4)}</span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onIncreaseLimit(4000)}
            className="inline-flex items-center gap-0.5 rounded border border-[#E2E2DC] bg-[#F7F7F5] px-1.5 py-0.5 font-medium text-[#181A1F] hover:bg-[#EFEFEA]"
          >
            <Plus className="h-3 w-3" />
            4k cap
          </button>
          <button
            type="button"
            onClick={onResetBudget}
            className="inline-flex items-center gap-1 rounded border border-[#E2E2DC] bg-[#F7F7F5] px-1.5 py-0.5 font-medium text-[#181A1F] hover:bg-[#EFEFEA]"
          >
            <RefreshCw className="h-2.5 w-2.5" />
            Reset
          </button>
        </div>
      </div>

      {budget.paused && (
        <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-[#B91C1C]/25 bg-[#FEE2E2] px-2.5 py-2 text-xs text-[#991B1B]">
          <PauseCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{budget.pausedReason || 'Group budget paused. Increase cap or reset to resume.'}</span>
        </div>
      )}
    </section>
  );
}
