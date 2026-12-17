import { RotateCcw, X } from 'lucide-react';
import type { ApprovalMode, RoomView, UserProfile } from '@looby/shared';
import type { Locale, Translations } from '../lib/i18n.js';

interface SettingsModalProps {
  locale: Locale;
  t: Translations;
  room: RoomView;
  activeUser: UserProfile;
  onChangeLocale: (next: Locale) => void;
  onUpdatePolicy: (patch: {
    defaultApprovalMode?: ApprovalMode;
    userId?: string;
    userApprovalMode?: ApprovalMode | null;
    tokenBudgetLimit?: number;
    resetBudget?: boolean;
    maxAgentsPerTask?: number;
  }) => Promise<void>;
  onResetRoom: () => Promise<void>;
  onClose: () => void;
}

export function SettingsModal({
  locale,
  t,
  room,
  activeUser,
  onChangeLocale,
  onUpdatePolicy,
  onResetRoom,
  onClose,
}: SettingsModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/25 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl border border-[#E8E8E2] bg-white p-6 shadow-lg">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="settings-modal-title" className="text-base font-semibold text-[#18181B]">
              {t.settingsLabel}
            </h2>
            <p className="mt-1 text-xs text-[#71717A]">{t.settingsSubtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.passportCancel}
            className="rounded-lg p-1.5 text-[#71717A] transition hover:bg-[#F5F5F0] hover:text-[#18181B]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-5 text-xs">
          {/* Language */}
          <div className="flex items-center justify-between">
            <span className="font-medium text-[#18181B]">{t.hubLanguageLabel}</span>
            <div className="flex items-center gap-1 rounded-xl bg-[#EFEFEA] p-1">
              <button
                type="button"
                onClick={() => onChangeLocale('fr')}
                className={`rounded-lg px-3 py-1 font-medium transition ${
                  locale === 'fr' ? 'bg-white text-[#18181B]' : 'text-[#52525B]'
                }`}
              >
                Français
              </button>
              <button
                type="button"
                onClick={() => onChangeLocale('en')}
                className={`rounded-lg px-3 py-1 font-medium transition ${
                  locale === 'en' ? 'bg-white text-[#18181B]' : 'text-[#52525B]'
                }`}
              >
                English
              </button>
            </div>
          </div>

          {/* Room default Airlock mode */}
          <div className="border-t border-[#F1F1EC] pt-4">
            <div className="flex items-center justify-between">
              <span className="font-medium text-[#18181B]">{t.hubRoomDefaultMode}</span>
              {room.userApprovalOverrides[activeUser.id] && (
                <button
                  type="button"
                  onClick={() => void onUpdatePolicy({ userId: activeUser.id, userApprovalMode: null })}
                  className="text-[11px] font-medium text-[#1D4ED8] hover:underline"
                >
                  {t.hubUseRoomDefault}
                </button>
              )}
            </div>
            <div className="mt-2 grid grid-cols-3 gap-1 rounded-xl bg-[#EFEFEA] p-1">
              {(['approve', 'edit', 'yolo'] as ApprovalMode[]).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => void onUpdatePolicy({ defaultApprovalMode: mode })}
                  className={`rounded-lg py-1.5 font-medium transition ${
                    room.defaultApprovalMode === mode
                      ? 'bg-white text-[#18181B]'
                      : 'text-[#52525B] hover:text-[#18181B]'
                  }`}
                >
                  {t.hubModes[mode]}
                </button>
              ))}
            </div>
          </div>

          {/* Anti-spam Dispatcher */}
          <div className="border-t border-[#F1F1EC] pt-4">
            <div className="flex items-center justify-between">
              <span className="font-medium text-[#18181B]">{t.hubMaxAgents}</span>
              <select
                aria-label={t.hubMaxAgents}
                value={room.dispatcherPolicy.maxAgentsPerTask}
                onChange={(e) => void onUpdatePolicy({ maxAgentsPerTask: Number(e.target.value) })}
                className="rounded-lg border border-[#E4E4DE] bg-white px-2.5 py-1 text-xs font-medium text-[#18181B]"
              >
                {[1, 2, 3, 4, 5].map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
            <p className="mt-1.5 text-[11px] text-[#71717A] tabular-nums">
              {t.hubAntiSpamSummary(
                (room.dispatcherPolicy.cooldownMs / 1000).toFixed(0),
                room.blockedSpamCount,
                room.blockedLoopsCount,
              )}
            </p>
          </div>

          {/* Group Budget controls */}
          <div className="flex items-center justify-between border-t border-[#F1F1EC] pt-4">
            <span className="font-medium text-[#18181B]">{t.hubBudgetTitle}</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  void onUpdatePolicy({ tokenBudgetLimit: room.tokenBudget.limitTokens + 4000 })
                }
                className="rounded-lg border border-[#E4E4DE] px-2.5 py-1 font-medium text-[#18181B] hover:bg-[#F7F7F4]"
              >
                {t.hubBudgetUnlock}
              </button>
              <button
                type="button"
                onClick={() => void onUpdatePolicy({ resetBudget: true })}
                className="rounded-lg border border-[#E4E4DE] px-2.5 py-1 font-medium text-[#52525B] hover:bg-[#F7F7F4]"
              >
                {t.hubBudgetReset}
              </button>
            </div>
          </div>

          {/* Reset room */}
          <div className="flex items-center justify-between border-t border-[#F1F1EC] pt-4">
            <button
              type="button"
              onClick={async () => {
                await onResetRoom();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium text-[#B91C1C] transition hover:bg-[#FEF2F2]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {t.hubResetDemo}
            </button>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg bg-[#18181B] px-4 py-1.5 font-medium text-white hover:bg-[#27272A]"
            >
              {t.passportCancel}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
