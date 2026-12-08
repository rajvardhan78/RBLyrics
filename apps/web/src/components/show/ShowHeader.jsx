import { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  MessageSquarePlus,
  Radio,
  Send,
  Settings,
  Sparkles,
  X,
} from 'lucide-react';
import { ConnectionBadge } from '../common/ConnectionBadge';
import { DEFAULT_CUE_PRESETS } from './showStyles';

export function ShowHeader({
  songTitle,
  songIndex,
  songCount,
  contentVersion,
  connectionState,
  followState,
  lastPositionAttribution,
  presence = [],
  activeCue,
  theme = 'dark',
  onPrevSong,
  onNextSong,
  onSendCue,
  onClearCue,
  onOpenSettings,
}) {
  const isLight = theme === 'light';
  const [holdProgress, setHoldProgress] = useState(0);
  const [holdHint, setHoldHint] = useState(false);
  const [showAttribution, setShowAttribution] = useState(false);
  const [cueDrawerOpen, setCueDrawerOpen] = useState(false);
  const [customCue, setCustomCue] = useState('');
  const [targetDeviceId, setTargetDeviceId] = useState('all');
  const [cueError, setCueError] = useState(null);
  const [sendingCue, setSendingCue] = useState(false);

  const holdTimerRef = useRef(null);
  const holdStartRef = useRef(0);
  const holdHintTimerRef = useRef(null);

  const isConnected = connectionState === 'connected';
  const onlineDevices = presence.filter((p) => p.isOnline);

  useEffect(() => {
    if (lastPositionAttribution?.requestedByName) {
      setShowAttribution(true);
      const timer = setTimeout(() => setShowAttribution(false), 3500);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [lastPositionAttribution]);

  const stopHold = (showShortTapHint = false) => {
    const wasHolding = holdTimerRef.current !== null;
    if (holdTimerRef.current) {
      cancelAnimationFrame(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (showShortTapHint && wasHolding) {
      setHoldHint(true);
      clearTimeout(holdHintTimerRef.current);
      holdHintTimerRef.current = setTimeout(() => setHoldHint(false), 1800);
    }
    setHoldProgress(0);
  };

  const startHold = (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    stopHold(false);
    holdStartRef.current = performance.now();

    const tick = (now) => {
      const elapsed = now - holdStartRef.current;
      const pct = Math.min(1, elapsed / 1000);
      setHoldProgress(pct);
      if (pct >= 1) {
        stopHold(false);
        setHoldHint(false);
        onOpenSettings?.();
        return;
      }
      holdTimerRef.current = requestAnimationFrame(tick);
    };

    holdTimerRef.current = requestAnimationFrame(tick);
  };

  useEffect(
    () => () => {
      stopHold(false);
      clearTimeout(holdHintTimerRef.current);
    },
    []
  );

  const handleSendPreset = async (text) => {
    if (!isConnected) return;
    setSendingCue(true);
    setCueError(null);
    try {
      await onSendCue?.({
        text,
        targetDeviceIds: targetDeviceId === 'all' ? [] : [targetDeviceId],
        ttlSeconds: 6,
      });
      setCueDrawerOpen(false);
    } catch (err) {
      setCueError(err?.message || 'Failed to send cue');
    } finally {
      setSendingCue(false);
    }
  };

  const handleSendCustom = async (e) => {
    e.preventDefault();
    const trimmed = customCue.trim();
    if (!trimmed || trimmed.length > 48 || !isConnected) return;
    await handleSendPreset(trimmed);
    setCustomCue('');
  };

  return (
    <header className="relative z-30 shrink-0 select-none">
      {/* Compact top bar in normal flex flow so lyrics never overlap */}
      <div
        className={`border-b pl-3 sm:pl-5 py-2.5 pr-16 sm:pr-20 flex items-center justify-between gap-2 ${
          isLight
            ? 'bg-white/95 border-slate-200 text-slate-900 backdrop-blur-md'
            : 'bg-zinc-950/95 border-zinc-800/90 text-zinc-100 backdrop-blur-md'
        }`}
      >
        {/* Left: < Prev Song | Song Title (1/4) | Next Song > */}
        <div className="min-w-0 flex items-center gap-1.5 sm:gap-2">
          {songCount > 1 && (
            <button
              type="button"
              disabled={!isConnected || songIndex <= 0}
              onClick={onPrevSong}
              aria-label="Previous song"
              title="Previous song"
              className={`h-9 w-9 shrink-0 rounded-xl border flex items-center justify-center disabled:opacity-35 transition ${
                isLight
                  ? 'border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200'
                  : 'border-zinc-800 bg-zinc-900 text-zinc-200 hover:bg-zinc-800'
              }`}
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
          )}

          <div className="min-w-0 flex items-center gap-2">
            <h1
              className="truncate text-sm sm:text-base font-bold leading-snug"
              lang="mr"
              title={songTitle}
            >
              {songTitle || 'Untitled Song'}
            </h1>
            {songCount > 0 && (
              <span
                className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                  isLight ? 'bg-slate-200 text-slate-700' : 'bg-zinc-800 text-zinc-300'
                }`}
              >
                {songIndex + 1}/{songCount}
              </span>
            )}
            {contentVersion ? (
              <span
                className={`hidden md:inline-block shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-medium ${
                  isLight
                    ? 'bg-slate-100 text-slate-600'
                    : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
                }`}
              >
                v{contentVersion}
              </span>
            ) : null}
          </div>

          {songCount > 1 && (
            <button
              type="button"
              disabled={!isConnected || songIndex >= songCount - 1}
              onClick={onNextSong}
              aria-label="Next song"
              title="Next song (N)"
              className={`h-9 w-9 shrink-0 rounded-xl border flex items-center justify-center disabled:opacity-35 transition ${
                isLight
                  ? 'border-slate-300 bg-slate-100 text-slate-800 hover:bg-slate-200'
                  : 'border-zinc-800 bg-zinc-900 text-zinc-200 hover:bg-zinc-800'
              }`}
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Right: Synced by flash, All Synced pill, Cue button, ConnectionBadge */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 flex-wrap justify-end">
          {showAttribution && lastPositionAttribution?.requestedByName && (
            <span
              role="status"
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium border ${
                isLight
                  ? 'bg-sky-50 text-sky-800 border-sky-300'
                  : 'bg-sky-500/15 text-sky-200 border-sky-500/40'
              }`}
            >
              <Sparkles className="h-3 w-3" />
              <span>Synced by {lastPositionAttribution.requestedByName}</span>
            </span>
          )}

          <span
            className={`hidden sm:inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium border ${
              isLight
                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                : 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
            }`}
          >
            <Radio className="h-3 w-3" />
            <span>All Synced</span>
          </span>

          <button
            type="button"
            onClick={() => setCueDrawerOpen((v) => !v)}
            aria-expanded={cueDrawerOpen}
            aria-label="Open cue sender"
            className={`h-9 rounded-xl border px-2.5 sm:px-3 inline-flex items-center gap-1 text-xs font-semibold transition ${
              cueDrawerOpen || activeCue
                ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                : isLight
                  ? 'bg-slate-100 border-slate-300 text-slate-800 hover:bg-slate-200'
                  : 'bg-zinc-900 border-zinc-700 text-zinc-200 hover:bg-zinc-800'
            }`}
          >
            <MessageSquarePlus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Cue</span>
            <ChevronDown
              className={`h-3 w-3 transition-transform ${cueDrawerOpen ? 'rotate-180' : ''}`}
            />
          </button>

          <ConnectionBadge
            connectionState={connectionState}
            followState={followState}
            compact
          />
        </div>
      </div>

      {/* Compact Cue Composer Popover anchored below header */}
      {cueDrawerOpen && (
        <div
          className={`absolute top-full right-3 sm:right-5 mt-2 w-[calc(100vw-1.5rem)] sm:w-[440px] z-40 rounded-2xl border p-4 shadow-2xl ${
            isLight
              ? 'bg-white border-slate-200 text-slate-900'
              : 'bg-zinc-900 border-zinc-700 text-zinc-100'
          }`}
        >
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold">Send Stage Cue</h3>
            <button
              type="button"
              onClick={() => setCueDrawerOpen(false)}
              className="h-8 w-8 rounded-lg flex items-center justify-center hover:bg-white/10"
              aria-label="Close cue panel"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mb-3">
            <label
              className={`block text-xs font-medium mb-1 ${
                isLight ? 'text-slate-600' : 'text-zinc-400'
              }`}
            >
              Target Device
            </label>
            <select
              value={targetDeviceId}
              onChange={(e) => setTargetDeviceId(e.target.value)}
              className={`w-full rounded-xl border px-3 py-2 text-sm ${
                isLight
                  ? 'bg-slate-50 border-slate-300 text-slate-900'
                  : 'bg-zinc-950 border-zinc-700 text-zinc-100'
              }`}
            >
              <option value="all">All connected devices ({onlineDevices.length})</option>
              {onlineDevices.map((d) => (
                <option key={d.deviceId} value={d.deviceId}>
                  {d.userName} — {d.deviceName}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mb-3">
            {DEFAULT_CUE_PRESETS.map((preset) => (
              <button
                key={preset.key}
                type="button"
                disabled={!isConnected || sendingCue}
                onClick={() => handleSendPreset(preset.text)}
                lang="mr"
                className={`min-h-[44px] rounded-xl border px-3 py-2 text-left transition disabled:opacity-45 ${
                  isLight
                    ? 'bg-amber-50 border-amber-200 text-amber-950 hover:bg-amber-100'
                    : 'bg-zinc-800 border-zinc-700 text-amber-300 hover:bg-zinc-700'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-bold text-sm">{preset.text}</span>
                  <span className="text-[10px] opacity-60 font-mono">[{preset.key}]</span>
                </div>
                <div className="text-[11px] opacity-70 truncate">{preset.label}</div>
              </button>
            ))}
          </div>

          <form onSubmit={handleSendCustom} className="flex items-center gap-2">
            <input
              type="text"
              maxLength={48}
              value={customCue}
              onChange={(e) => setCustomCue(e.target.value)}
              placeholder="Custom cue (max 48 chars)..."
              lang="mr"
              className={`flex-1 min-h-[44px] rounded-xl border px-3 py-2 text-sm ${
                isLight
                  ? 'bg-slate-50 border-slate-300 text-slate-900'
                  : 'bg-zinc-950 border-zinc-700 text-zinc-100'
              }`}
            />
            <button
              type="submit"
              disabled={!isConnected || sendingCue || !customCue.trim()}
              className="min-h-[44px] rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-45 text-zinc-950 font-semibold px-4 text-sm inline-flex items-center gap-1.5"
            >
              <Send className="h-4 w-4" />
              <span>Send</span>
            </button>
          </form>

          {activeCue && (
            <button
              type="button"
              disabled={!isConnected}
              onClick={() => {
                onClearCue?.().catch(() => {});
                setCueDrawerOpen(false);
              }}
              className="mt-3 w-full min-h-[42px] rounded-xl border border-red-500/40 bg-red-500/10 hover:bg-red-500/20 text-red-300 text-xs font-semibold"
            >
              Clear Active Cue
            </button>
          )}

          {cueError && <p className="mt-2 text-xs text-red-400">{cueError}</p>}
        </div>
      )}

      {/* Always-reachable top-right 1-second long-press zone + accessible small corner trigger */}
      <div className="absolute top-1.5 right-2 z-40 flex items-center gap-1.5">
        {holdHint && (
          <span
            role="status"
            className={`rounded-lg px-2 py-1 text-[11px] font-medium shadow-md ${
              isLight
                ? 'bg-slate-900 text-white'
                : 'bg-zinc-800 text-zinc-100 border border-zinc-700'
            }`}
          >
            Hold 1s for settings
          </span>
        )}

        <div
          data-testid="corner-long-press"
          onPointerDown={startHold}
          onPointerUp={() => stopHold(true)}
          onPointerLeave={() => stopHold(false)}
          onPointerCancel={() => stopHold(false)}
          title="Hold 1 second to open Show Settings"
          className={`relative h-11 w-11 rounded-xl flex items-center justify-center transition border cursor-pointer ${
            isLight
              ? 'bg-white/95 border-slate-300 text-slate-700 hover:bg-slate-100 shadow-sm'
              : 'bg-zinc-900/90 border-zinc-700 text-zinc-200 hover:bg-zinc-800 shadow-sm'
          }`}
        >
          {holdProgress > 0 && (
            <svg
              className="absolute inset-0 h-full w-full -rotate-90 pointer-events-none"
              viewBox="0 0 44 44"
            >
              <circle
                cx="22"
                cy="22"
                r="18"
                fill="none"
                stroke="currentColor"
                strokeWidth="3"
                className="text-sky-400"
                strokeDasharray={2 * Math.PI * 18}
                strokeDashoffset={2 * Math.PI * 18 * (1 - holdProgress)}
              />
            </svg>
          )}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenSettings?.();
            }}
            onPointerDown={(e) => e.stopPropagation()}
            aria-label="Open show settings"
            className="h-7 w-7 rounded-lg flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
