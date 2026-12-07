import { useEffect, useRef, useState } from 'react';
import { Crown, Settings, Sparkles } from 'lucide-react';
import { ConnectionBadge } from '../common/ConnectionBadge';

export function ShowHeader({
  songTitle,
  songIndex,
  songCount,
  contentVersion,
  connectionState,
  followState,
  controllerUserName,
  isActiveController,
  isAdmin,
  lastPositionAttribution,
  artistSyncScroll,
  isVisible = true,
  theme = 'dark',
  onOpenSettings,
  onReveal,
}) {
  const isLight = theme === 'light';
  const [holdProgress, setHoldProgress] = useState(0);
  const [holdHint, setHoldHint] = useState(false);
  const [showAttribution, setShowAttribution] = useState(false);
  const holdTimerRef = useRef(null);
  const holdStartRef = useRef(0);
  const holdHintTimerRef = useRef(null);

  // Show subtle attribution badge briefly when a Singer moves shared position
  useEffect(() => {
    if (
      lastPositionAttribution?.source === 'shared_request' &&
      lastPositionAttribution?.requestedByName
    ) {
      setShowAttribution(true);
      const timer = setTimeout(() => setShowAttribution(false), 4500);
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
    onReveal?.();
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

  const mustStayVisible =
    followState === 'offline' ||
    followState === 'detached' ||
    followState === 'catching_up' ||
    showAttribution;

  const headerOpacity = isVisible || mustStayVisible ? 'opacity-100 translate-y-0' : 'opacity-0 -translate-y-2 pointer-events-none';

  return (
    <header className="relative z-30 shrink-0 select-none">
      {/* Main auto-hiding compact bar */}
      <div
        className={`transition-all duration-300 border-b pl-3 sm:pl-5 py-2.5 pr-16 sm:pr-20 flex items-center justify-between gap-2 ${headerOpacity} ${
          isLight
            ? 'bg-white/90 border-slate-200 text-slate-900 backdrop-blur-md'
            : 'bg-zinc-950/88 border-zinc-800/80 text-zinc-100 backdrop-blur-md'
        }`}
      >
        <div className="min-w-0 flex items-center gap-2.5">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1
                className="truncate text-sm sm:text-base font-bold leading-snug"
                lang="mr"
                title={songTitle}
              >
                {songTitle || 'Untitled Song'}
              </h1>
              {songCount > 0 && (
                <span
                  className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${
                    isLight ? 'bg-slate-200 text-slate-700' : 'bg-zinc-800 text-zinc-300'
                  }`}
                >
                  {songIndex + 1}/{songCount}
                </span>
              )}
              {contentVersion ? (
                <span
                  className={`hidden sm:inline-block shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-medium ${
                    isLight ? 'bg-slate-100 text-slate-600' : 'bg-zinc-900 text-zinc-400 border border-zinc-800'
                  }`}
                >
                  v{contentVersion}
                </span>
              ) : null}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
          {showAttribution && lastPositionAttribution?.requestedByName && (
            <span
              role="status"
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium border ${
                isLight
                  ? 'bg-amber-50 text-amber-800 border-amber-300'
                  : 'bg-amber-500/15 text-amber-200 border-amber-500/40'
              }`}
            >
              <Sparkles className="h-3 w-3" />
              <span>Synced by {lastPositionAttribution.requestedByName}</span>
            </span>
          )}

          {artistSyncScroll && !isActiveController && !isAdmin && (
            <span
              className={`hidden md:inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium border ${
                isLight
                  ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                  : 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30'
              }`}
            >
              Sync-Scroll ON
            </span>
          )}

          {(isActiveController || isAdmin || controllerUserName) && (
            <span
              className={`hidden sm:inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium border ${
                isActiveController
                  ? isLight
                    ? 'bg-amber-50 text-amber-800 border-amber-300'
                    : 'bg-amber-500/15 text-amber-300 border-amber-500/40'
                  : isLight
                    ? 'bg-slate-100 text-slate-700 border-slate-200'
                    : 'bg-zinc-900 text-zinc-300 border-zinc-800'
              }`}
            >
              <Crown className="h-3 w-3" />
              <span>
                {isActiveController
                  ? 'Controller (You)'
                  : controllerUserName
                    ? `Ctrl: ${controllerUserName}`
                    : isAdmin
                      ? 'Admin'
                      : ''}
              </span>
            </span>
          )}

          <ConnectionBadge
            connectionState={connectionState}
            followState={followState}
            compact
          />
        </div>
      </div>

      {/* Always-reachable top-right 1-second long-press zone + accessible small corner trigger */}
      <div className="absolute top-1.5 right-2 z-40 flex items-center gap-1.5">
        {holdHint && (
          <span
            role="status"
            className={`rounded-lg px-2 py-1 text-[11px] font-medium shadow-md ${
              isLight ? 'bg-slate-900 text-white' : 'bg-zinc-800 text-zinc-100 border border-zinc-700'
            }`}
          >
            Hold 1s for settings
          </span>
        )}

        {/* 1-second long-press touch guard area */}
        <div
          data-testid="corner-long-press"
          onPointerDown={startHold}
          onPointerUp={() => stopHold(true)}
          onPointerLeave={() => stopHold(false)}
          onPointerCancel={() => stopHold(false)}
          title="Hold 1 second to open Show Settings"
          className={`relative h-11 w-11 rounded-xl flex items-center justify-center transition border cursor-pointer ${
            isVisible || mustStayVisible
              ? isLight
                ? 'bg-white/95 border-slate-300 text-slate-700 hover:bg-slate-100 shadow-sm'
                : 'bg-zinc-900/90 border-zinc-700 text-zinc-200 hover:bg-zinc-800 shadow-sm'
              : isLight
                ? 'bg-white/35 border-slate-300/40 text-slate-600/70 hover:bg-white/90 hover:text-slate-900'
                : 'bg-zinc-900/35 border-zinc-700/40 text-zinc-400/70 hover:bg-zinc-900/90 hover:text-zinc-100'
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
                className="text-amber-400"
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
            className="h-7 w-7 rounded-lg flex items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
}
