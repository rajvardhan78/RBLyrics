import { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Maximize2,
  Play,
  Radio,
  ShieldAlert,
  Smartphone,
  Sparkles,
  WifiOff,
} from 'lucide-react';
import { ConnectionBadge } from '../common/ConnectionBadge';

export function WaitingForShow({
  showTitle,
  contentVersion,
  songCount,
  connectionState,
  followState,
  liveStatus,
  presence = [],
  canControlShow,
  isArmed,
  isFullscreen,
  wakeLockStatus,
  hasCachedSnapshot,
  theme = 'dark',
  onArmDevice,
  onStartShow,
  onOpenOfflineReader,
  onBackToLobby,
}) {
  const [starting, setStarting] = useState(false);
  const [startError, setStartError] = useState(null);
  const isLight = theme === 'light';

  const onlineCount = presence.filter((p) => p.isOnline).length;
  const wakeLabel =
    wakeLockStatus === 'active' || wakeLockStatus === 'native_active'
      ? 'Keep-awake active'
      : wakeLockStatus === 'insecure_context'
        ? 'HTTP LAN: set screen timeout manually'
        : wakeLockStatus === 'unsupported'
          ? 'Wake Lock unsupported on browser'
          : 'Tap Arm Device to request Wake Lock';

  const handleArm = async () => {
    await onArmDevice?.();
  };

  const handleStart = async () => {
    setStarting(true);
    setStartError(null);
    try {
      await onArmDevice?.();
      await onStartShow?.();
    } catch (err) {
      setStartError(err?.message || 'Failed to start Showtime');
    } finally {
      setStarting(false);
    }
  };

  return (
    <div
      className={`min-h-screen flex flex-col justify-between p-4 sm:p-8 ${
        isLight ? 'bg-slate-50 text-slate-900' : 'bg-zinc-950 text-zinc-100'
      }`}
    >
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToLobby}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 min-h-[48px] text-sm font-medium border transition ${
            isLight
              ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
              : 'border-zinc-800 bg-zinc-900 text-zinc-200 hover:bg-zinc-800'
          }`}
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Lobby</span>
        </button>

        <ConnectionBadge connectionState={connectionState} followState={followState} />
      </div>

      <div className="mx-auto w-full max-w-xl my-auto py-8">
        <div
          className={`rounded-3xl border p-6 sm:p-8 shadow-2xl ${
            isLight
              ? 'border-slate-200 bg-white'
              : 'border-zinc-800/90 bg-zinc-900/90'
          }`}
        >
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-500 mb-3">
            <Radio className="h-4 w-4 animate-pulse" />
            <span>{liveStatus === 'ended' ? 'Show Ended' : 'Waiting for Show'}</span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mb-2" lang="mr">
            {showTitle || 'Sangat Live Show'}
          </h1>

          <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm mb-6">
            <span
              className={`rounded-full px-3 py-1 font-medium ${
                isLight ? 'bg-slate-100 text-slate-700' : 'bg-zinc-800 text-zinc-300'
              }`}
            >
              {songCount} {songCount === 1 ? 'song' : 'songs'}
            </span>
            {contentVersion ? (
              <span
                className={`rounded-full px-3 py-1 font-medium ${
                  isLight
                    ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    : 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                }`}
              >
                Snapshot v{contentVersion}
              </span>
            ) : (
              <span className="rounded-full px-3 py-1 font-medium bg-amber-500/15 text-amber-400 border border-amber-500/30">
                Not yet published
              </span>
            )}
            <span
              className={`rounded-full px-3 py-1 font-medium ${
                isLight ? 'bg-slate-100 text-slate-700' : 'bg-zinc-800 text-zinc-300'
              }`}
            >
              {onlineCount} {onlineCount === 1 ? 'device' : 'devices'} online
            </span>
          </div>

          <div
            className={`rounded-2xl border p-4 mb-6 space-y-2 text-sm ${
              isLight
                ? 'border-slate-200 bg-slate-50 text-slate-700'
                : 'border-zinc-800 bg-zinc-950/60 text-zinc-300'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 font-medium">
                <Smartphone className="h-4 w-4 text-amber-400" />
                Stage Screen Readiness
              </span>
              {isArmed || isFullscreen ? (
                <span className="inline-flex items-center gap-1 text-emerald-400 text-xs font-semibold">
                  <CheckCircle2 className="h-4 w-4" />
                  Armed
                </span>
              ) : (
                <span className="text-xs text-amber-400 font-medium">Gesture recommended</span>
              )}
            </div>
            <p className={`text-xs ${isLight ? 'text-slate-600' : 'text-zinc-400'}`}>
              {wakeLabel}
            </p>
            {wakeLockStatus === 'insecure_context' && (
              <p className="flex items-center gap-1.5 text-xs text-amber-400">
                <ShieldAlert className="h-3.5 w-3.5 shrink-0" />
                Plain HTTP LAN connection does not support browser Wake Lock. Keep screen timeout high.
              </p>
            )}
          </div>

          {startError && (
            <div className="mb-4 rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
              {startError}
            </div>
          )}

          <div className="space-y-3">
            <button
              type="button"
              onClick={handleArm}
              className={`w-full min-h-[52px] rounded-2xl px-5 py-3.5 font-semibold text-base flex items-center justify-center gap-2.5 transition ${
                isArmed || isFullscreen
                  ? isLight
                    ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                    : 'bg-emerald-500/20 text-emerald-200 border border-emerald-500/40 hover:bg-emerald-500/30'
                  : 'bg-amber-500 text-zinc-950 hover:bg-amber-400 shadow-lg shadow-amber-500/20'
              }`}
            >
              {isArmed || isFullscreen ? (
                <>
                  <Sparkles className="h-5 w-5" />
                  <span>Device Armed &amp; {isFullscreen ? 'Fullscreen Active' : 'Wake Lock Requested'}</span>
                </>
              ) : (
                <>
                  <Maximize2 className="h-5 w-5" />
                  <span>Arm device / Enter Fullscreen</span>
                </>
              )}
            </button>

            {canControlShow && (
              <button
                type="button"
                disabled={starting || connectionState !== 'connected'}
                onClick={handleStart}
                className="w-full min-h-[52px] rounded-2xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-50 disabled:cursor-not-allowed text-white font-semibold text-base px-5 py-3.5 flex items-center justify-center gap-2.5 transition shadow-lg shadow-indigo-500/20"
              >
                <Play className="h-5 w-5 fill-current" />
                <span>{starting ? 'Starting Showtime...' : 'Start Showtime'}</span>
              </button>
            )}

            {hasCachedSnapshot && (
              <button
                type="button"
                onClick={onOpenOfflineReader}
                className={`w-full min-h-[48px] rounded-2xl border px-5 py-3 text-sm font-medium flex items-center justify-center gap-2 transition ${
                  isLight
                    ? 'border-slate-300 text-slate-700 hover:bg-slate-100'
                    : 'border-zinc-700 text-zinc-300 hover:bg-zinc-800'
                }`}
              >
                <WifiOff className="h-4 w-4 text-amber-400" />
                <span>Open Cached Lyrics Reader ({connectionState === 'connected' ? 'Preview' : 'Offline Mode'})</span>
              </button>
            )}
          </div>

          <p className={`mt-5 text-center text-xs ${isLight ? 'text-slate-500' : 'text-zinc-500'}`}>
            When Admin or Controller starts Showtime, all connected devices enter Show Mode automatically.
          </p>
        </div>
      </div>

      <div className={`text-center text-xs ${isLight ? 'text-slate-500' : 'text-zinc-600'}`}>
        Long-press top-right corner for 1s during Show Mode to open device settings &amp; guarded exit.
      </div>
    </div>
  );
}
