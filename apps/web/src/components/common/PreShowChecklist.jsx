import { CheckCircle2, Circle, ShieldCheck } from 'lucide-react';
import { DEFAULT_CHECKLIST, isChecklistComplete } from '../../stores/showStore';

export const CHECKLIST_ITEMS = [
  {
    key: 'dnd',
    title: 'Do Not Disturb / Focus enabled',
    description: 'Silence calls, alerts, and notifications on this device.',
  },
  {
    key: 'wifiOrAirplane',
    title: 'Wi-Fi / Airplane mode verified',
    description: 'In Local mode, enable airplane mode only if Wi-Fi stays connected to the host.',
  },
  {
    key: 'screenTimeout',
    title: 'Screen timeout / auto-lock configured',
    description: 'Set display auto-lock to maximum or Never before going on stage.',
  },
  {
    key: 'batteryOver50',
    title: 'Battery above 50% or plugged in',
    description: 'Confirm sufficient charge for a full 90-minute performance.',
  },
  {
    key: 'pwaOrApp',
    title: 'Opened in installed PWA / Sangat app',
    description: 'Use standalone PWA or mobile wrapper when available for full-screen stage view.',
  },
  {
    key: 'orientationLock',
    title: 'Screen orientation locked',
    description: 'Lock portrait or landscape orientation to match your tablet stand.',
  },
  {
    key: 'screenPinning',
    title: 'Screen pinning / Guided Access ready',
    description: 'Prevent accidental exits or app switching during Showtime.',
  },
];

export function PreShowChecklist({ checklist = DEFAULT_CHECKLIST, onToggle, disabled = false }) {
  const completedCount = CHECKLIST_ITEMS.filter((item) => Boolean(checklist?.[item.key])).length;
  const allDone = isChecklistComplete(checklist);

  return (
    <div className="rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5">
      <div className="flex items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5">
          <div
            className={`flex h-9 w-9 items-center justify-center rounded-xl border ${
              allDone
                ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-400'
            }`}
          >
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-zinc-100">Pre-Show Device Checklist</h3>
            <p className="text-xs text-zinc-400">
              {completedCount} of {CHECKLIST_ITEMS.length} stage checks confirmed
            </p>
          </div>
        </div>
        <span
          className={`rounded-full px-2.5 py-1 text-xs font-medium ${
            allDone
              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
              : 'bg-zinc-800 text-zinc-400 border border-zinc-700'
          }`}
        >
          {allDone ? 'Checklist Ready' : 'Incomplete'}
        </span>
      </div>

      <div className="space-y-2">
        {CHECKLIST_ITEMS.map((item) => {
          const checked = Boolean(checklist?.[item.key]);
          return (
            <button
              key={item.key}
              type="button"
              disabled={disabled}
              onClick={() => onToggle(item.key)}
              className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-all ${
                checked
                  ? 'border-emerald-500/30 bg-emerald-500/10'
                  : 'border-zinc-800 bg-zinc-950/50 hover:border-zinc-700 hover:bg-zinc-900'
              } ${disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
            >
              {checked ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
              ) : (
                <Circle className="mt-0.5 h-5 w-5 shrink-0 text-zinc-500" />
              )}
              <div>
                <div
                  className={`text-sm font-medium ${
                    checked ? 'text-emerald-100' : 'text-zinc-200'
                  }`}
                >
                  {item.title}
                </div>
                <div className="text-xs text-zinc-400 mt-0.5">{item.description}</div>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
