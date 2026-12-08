import { useEffect, useState } from 'react';
import {
  BellRing,
  LogOut,
  Maximize2,
  Minimize2,
  Moon,
  Power,
  Radio,
  Smartphone,
  Sun,
  X,
} from 'lucide-react';
import { DEFAULT_CUE_PRESETS } from './showStyles';

export function SettingsDrawer({
  open,
  onClose,
  theme,
  lyricFontSize,
  fontFamily,
  wakeLockStatus,
  isFullscreen,
  isAdmin,
  connectionState,
  activeCue,
  onSetTheme,
  onIncreaseFont,
  onDecreaseFont,
  onSetFontFamily,
  onAcquireWakeLock,
  onToggleFullscreen,
  onSendCue,
  onClearCue,
  onEndShow,
  onExitShowMode,
}) {
  const [confirmExit, setConfirmExit] = useState(false);
  const [confirmEndShow, setConfirmEndShow] = useState(false);
  const [busyAction, setBusyAction] = useState(null);
  const [actionError, setActionError] = useState(null);

  useEffect(() => {
    if (!open) {
      setConfirmExit(false);
      setConfirmEndShow(false);
      setActionError(null);
    }
  }, [open]);

  if (!open) return null;

  const isLight = theme === 'light';
  const isConnected = connectionState === 'connected';

  const wakeLabel =
    wakeLockStatus === 'active' || wakeLockStatus === 'native_active'
      ? 'Active'
      : wakeLockStatus === 'insecure_context'
        ? 'Unavailable (HTTP LAN)'
        : wakeLockStatus === 'unsupported'
          ? 'Unsupported'
          : 'Inactive / Released';

  const runAction = async (label, fn) => {
    setBusyAction(label);
    setActionError(null);
    try {
      await fn();
    } catch (err) {
      setActionError(err?.message || `Action failed: ${label}`);
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Show Mode Settings"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        className={`w-full max-w-md h-full overflow-y-auto border-l p-5 sm:p-6 shadow-2xl flex flex-col gap-6 ${
          isLight
            ? 'bg-white border-slate-200 text-slate-900'
            : 'bg-zinc-950 border-zinc-800 text-zinc-100'
        }`}
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold">Stage Device Settings</h2>
            <p className={`text-xs ${isLight ? 'text-slate-500' : 'text-zinc-400'}`}>
              Stored locally on this device
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className={`h-11 w-11 rounded-xl flex items-center justify-center border ${
              isLight
                ? 'border-slate-300 hover:bg-slate-100'
                : 'border-zinc-800 hover:bg-zinc-900'
            }`}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {actionError && (
          <div className="rounded-xl border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-300">
            {actionError}
          </div>
        )}

        {/* Shared Scroll Access Note */}
        <section
          className={`rounded-2xl border p-3.5 flex items-center gap-3 text-xs ${
            isLight
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
          }`}
        >
          <Radio className="h-4 w-4 shrink-0 text-emerald-400" />
          <span>Everyone in this group has live scroll sync access.</span>
        </section>

        {/* Theme */}
        <section className="space-y-2">
          <div className="text-xs font-semibold uppercase tracking-wider opacity-70">Theme</div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onSetTheme?.('dark')}
              className={`min-h-[48px] rounded-xl border px-3 py-2 flex items-center justify-center gap-2 text-sm font-semibold transition ${
                theme === 'dark'
                  ? 'bg-sky-500 text-zinc-950 border-sky-400'
                  : 'border-slate-300 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Moon className="h-4 w-4" />
              <span>Dark Stage</span>
            </button>
            <button
              type="button"
              onClick={() => onSetTheme?.('light')}
              className={`min-h-[48px] rounded-xl border px-3 py-2 flex items-center justify-center gap-2 text-sm font-semibold transition ${
                theme === 'light'
                  ? 'bg-sky-500 text-zinc-950 border-sky-400'
                  : 'border-zinc-800 text-zinc-300 hover:bg-zinc-900'
              }`}
            >
              <Sun className="h-4 w-4" />
              <span>Light</span>
            </button>
          </div>
        </section>

        {/* Font size & family */}
        <section className="space-y-3">
          <div className="text-xs font-semibold uppercase tracking-wider opacity-70">
            Lyrics Typography
          </div>
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={onDecreaseFont}
              aria-label="Decrease font size"
              className={`min-h-[48px] flex-1 rounded-xl border font-bold text-lg ${
                isLight
                  ? 'border-slate-300 bg-slate-50 hover:bg-slate-100'
                  : 'border-zinc-800 bg-zinc-900 hover:bg-zinc-800'
              }`}
            >
              A−
            </button>
            <div className="w-20 text-center font-bold tabular-nums text-base">
              {lyricFontSize}px
            </div>
            <button
              type="button"
              onClick={onIncreaseFont}
              aria-label="Increase font size"
              className={`min-h-[48px] flex-1 rounded-xl border font-bold text-lg ${
                isLight
                  ? 'border-slate-300 bg-slate-50 hover:bg-slate-100'
                  : 'border-zinc-800 bg-zinc-900 hover:bg-zinc-800'
              }`}
            >
              A+
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onSetFontFamily?.('noto')}
              className={`min-h-[44px] rounded-xl border px-3 text-xs font-semibold ${
                fontFamily === 'noto'
                  ? 'border-sky-400 bg-sky-500/15 text-sky-400'
                  : isLight
                    ? 'border-slate-300 text-slate-700'
                    : 'border-zinc-800 text-zinc-400'
              }`}
            >
              Noto Sans Devanagari
            </button>
            <button
              type="button"
              onClick={() => onSetFontFamily?.('mukta')}
              className={`min-h-[44px] rounded-xl border px-3 text-xs font-semibold ${
                fontFamily === 'mukta'
                  ? 'border-sky-400 bg-sky-500/15 text-sky-400'
                  : isLight
                    ? 'border-slate-300 text-slate-700'
                    : 'border-zinc-800 text-zinc-400'
              }`}
            >
              Mukta
            </button>
          </div>
        </section>

        {/* Quick Stage Cues */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider opacity-70">
              <BellRing className="h-3.5 w-3.5" />
              Quick Cues
            </span>
            {activeCue && (
              <button
                type="button"
                disabled={!isConnected}
                onClick={() => runAction('clear-cue', () => onClearCue?.())}
                className="text-xs font-semibold text-red-400 hover:underline disabled:opacity-45"
              >
                Clear Active Cue
              </button>
            )}
          </div>
          <div className="grid grid-cols-3 gap-2">
            {DEFAULT_CUE_PRESETS.map((preset) => (
              <button
                key={preset.key}
                type="button"
                disabled={!isConnected || Boolean(busyAction)}
                onClick={() =>
                  runAction(`cue-${preset.key}`, () =>
                    onSendCue?.({ text: preset.text, targetDeviceIds: [], ttlSeconds: 6 })
                  )
                }
                lang="mr"
                className={`min-h-[44px] rounded-xl border px-2.5 py-2 text-xs font-semibold disabled:opacity-45 transition ${
                  isLight
                    ? 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-100'
                    : 'bg-zinc-900 border-zinc-800 text-zinc-200 hover:bg-zinc-800'
                }`}
              >
                {preset.text}
              </button>
            ))}
          </div>
        </section>

        {/* Wake Lock & Fullscreen */}
        <section
          className={`rounded-2xl border p-3.5 space-y-2.5 ${
            isLight ? 'border-slate-200 bg-slate-50' : 'border-zinc-800 bg-zinc-900/60'
          }`}
        >
          <div className="flex items-center justify-between text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Smartphone className="h-4 w-4 text-sky-400" />
              Screen Wake Lock
            </span>
            <span
              className={`font-semibold ${
                wakeLockStatus === 'active' || wakeLockStatus === 'native_active'
                  ? 'text-emerald-400'
                  : 'text-amber-400'
              }`}
            >
              {wakeLabel}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onAcquireWakeLock?.()}
              className={`min-h-[42px] rounded-xl border px-3 text-xs font-semibold ${
                isLight
                  ? 'border-slate-300 bg-white hover:bg-slate-100'
                  : 'border-zinc-700 bg-zinc-800 hover:bg-zinc-700'
              }`}
            >
              Acquire Wake Lock
            </button>
            <button
              type="button"
              onClick={() => onToggleFullscreen?.()}
              className={`min-h-[42px] rounded-xl border px-3 text-xs font-semibold inline-flex items-center justify-center gap-1.5 ${
                isLight
                  ? 'border-slate-300 bg-white hover:bg-slate-100'
                  : 'border-zinc-700 bg-zinc-800 hover:bg-zinc-700'
              }`}
            >
              {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              <span>{isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}</span>
            </button>
          </div>
        </section>

        {/* Guarded Showtime End & Guarded Exit */}
        <section className="mt-auto pt-4 border-t border-zinc-800/60 space-y-2.5">
          {isAdmin && (
            <button
              type="button"
              disabled={!isConnected}
              onClick={() => {
                if (!confirmEndShow) {
                  setConfirmEndShow(true);
                  return;
                }
                runAction('end', () => onEndShow?.());
              }}
              className={`w-full min-h-[48px] rounded-xl border px-4 py-2.5 text-sm font-semibold flex items-center justify-center gap-2 transition disabled:opacity-45 ${
                confirmEndShow
                  ? 'bg-red-600 border-red-500 text-white'
                  : 'border-red-500/40 bg-red-500/10 text-red-300 hover:bg-red-500/20'
              }`}
            >
              <Power className="h-4 w-4" />
              <span>{confirmEndShow ? 'Tap again to END Showtime for everyone' : 'End Showtime'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              if (!confirmExit) {
                setConfirmExit(true);
                return;
              }
              onExitShowMode?.();
            }}
            className={`w-full min-h-[48px] rounded-xl border px-4 py-2.5 text-sm font-semibold flex items-center justify-center gap-2 transition ${
              confirmExit
                ? 'bg-amber-500 border-amber-400 text-zinc-950'
                : isLight
                  ? 'border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200'
                  : 'border-zinc-700 bg-zinc-900 text-zinc-200 hover:bg-zinc-800'
            }`}
          >
            <LogOut className="h-4 w-4" />
            <span>
              {confirmExit ? 'Confirm: Exit Show Mode to Lobby' : 'Exit Show Mode'}
            </span>
          </button>
        </section>
      </div>
    </div>
  );
}
