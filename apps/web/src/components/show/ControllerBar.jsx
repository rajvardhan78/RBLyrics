import { useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  MessageSquarePlus,
  Radio,
  Send,
  SkipForward,
  X,
} from 'lucide-react';
import { DEFAULT_CUE_PRESETS } from './showStyles';

export function ControllerBar({
  canControlShow,
  artistSyncScroll,
  connectionState,
  presence = [],
  activeCue,
  theme = 'dark',
  onPrevSection,
  onPrevLine,
  onNextLine,
  onNextSection,
  onNextSong,
  onSendCue,
  onClearCue,
  onToggleArtistSyncScroll,
  onArtistPrevLine,
  onArtistNextLine,
}) {
  const isLight = theme === 'light';
  const [cueDrawerOpen, setCueDrawerOpen] = useState(false);
  const [customCue, setCustomCue] = useState('');
  const [targetDeviceId, setTargetDeviceId] = useState('all');
  const [cueError, setCueError] = useState(null);
  const [sendingCue, setSendingCue] = useState(false);

  const isConnected = connectionState === 'connected';
  const onlineDevices = presence.filter((p) => p.isOnline);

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

  // Singer / Artist compact bar
  if (!canControlShow) {
    return (
      <div
        className={`shrink-0 border-t px-3 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-2 ${
          isLight
            ? 'bg-white/95 border-slate-200 text-slate-900'
            : 'bg-zinc-900/95 border-zinc-800 text-zinc-100'
        }`}
      >
        <button
          type="button"
          onClick={() => onToggleArtistSyncScroll?.(!artistSyncScroll)}
          aria-pressed={artistSyncScroll}
          className={`min-h-[48px] inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold border transition ${
            artistSyncScroll
              ? 'bg-indigo-500 text-white border-indigo-400 shadow-md shadow-indigo-500/20'
              : isLight
                ? 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200'
                : 'bg-zinc-800 text-zinc-300 border-zinc-700 hover:bg-zinc-700'
          }`}
        >
          <Radio className={`h-4 w-4 ${artistSyncScroll ? 'animate-pulse' : ''}`} />
          <span>Artist Sync-Scroll: {artistSyncScroll ? 'ON' : 'OFF'}</span>
        </button>

        {artistSyncScroll ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!isConnected}
              onClick={onArtistPrevLine}
              className={`min-h-[48px] min-w-[48px] inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold border disabled:opacity-45 transition ${
                isLight
                  ? 'bg-slate-100 border-slate-300 text-slate-800 hover:bg-slate-200'
                  : 'bg-zinc-800 border-zinc-700 text-zinc-100 hover:bg-zinc-700'
              }`}
            >
              <ChevronLeft className="h-5 w-5" />
              <span>Prev</span>
            </button>
            <button
              type="button"
              disabled={!isConnected}
              onClick={onArtistNextLine}
              className="min-h-[48px] min-w-[48px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-indigo-500 hover:bg-indigo-400 disabled:opacity-45 text-white px-4 py-2 text-sm font-semibold transition"
            >
              <span>Next (Sync All)</span>
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>
        ) : (
          <span className={`text-xs ${isLight ? 'text-slate-500' : 'text-zinc-400'}`}>
            Tap any line to scroll locally or sync everyone
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="relative shrink-0 z-20">
      {/* Cue Composer Popover */}
      {cueDrawerOpen && (
        <div
          className={`absolute bottom-full left-2 right-2 sm:left-auto sm:right-4 mb-2 sm:w-[460px] rounded-2xl border p-4 shadow-2xl ${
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
            <label className={`block text-xs font-medium mb-1 ${isLight ? 'text-slate-600' : 'text-zinc-400'}`}>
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

      {/* Controller Navigation Controls (min 48px tap targets) */}
      <div
        className={`border-t px-2 sm:px-4 py-2 flex items-center justify-between gap-1.5 sm:gap-2 ${
          isLight
            ? 'bg-white/95 border-slate-200 text-slate-900'
            : 'bg-zinc-900/95 border-zinc-800 text-zinc-100'
        }`}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={!isConnected}
            onClick={onPrevSection}
            title="Previous Section (Ctrl+Left)"
            aria-label="Previous section"
            className={`min-h-[48px] min-w-[48px] rounded-xl border px-2.5 sm:px-3 flex items-center justify-center gap-1 text-xs sm:text-sm font-medium disabled:opacity-40 transition ${
              isLight
                ? 'bg-slate-100 border-slate-300 hover:bg-slate-200'
                : 'bg-zinc-800 border-zinc-700 hover:bg-zinc-700'
            }`}
          >
            <ChevronsLeft className="h-5 w-5" />
            <span className="hidden md:inline">Prev Sec</span>
          </button>

          <button
            type="button"
            disabled={!isConnected}
            onClick={onPrevLine}
            title="Previous Line (Left / PageUp)"
            aria-label="Previous line"
            className={`min-h-[48px] min-w-[52px] rounded-xl border px-3 flex items-center justify-center gap-1 text-xs sm:text-sm font-semibold disabled:opacity-40 transition ${
              isLight
                ? 'bg-slate-100 border-slate-300 hover:bg-slate-200'
                : 'bg-zinc-800 border-zinc-700 hover:bg-zinc-700'
            }`}
          >
            <ChevronLeft className="h-5 w-5" />
            <span className="hidden sm:inline">Prev</span>
          </button>
        </div>

        {/* Largest primary control: Next Line */}
        <button
          type="button"
          disabled={!isConnected}
          onClick={onNextLine}
          title="Next Line (Right / Space / PageDown)"
          className="flex-1 max-w-xs min-h-[52px] rounded-2xl bg-amber-500 hover:bg-amber-400 active:scale-[0.99] disabled:opacity-40 text-zinc-950 font-bold text-base sm:text-lg px-5 flex items-center justify-center gap-2 shadow-lg shadow-amber-500/20 transition"
        >
          <span>Next Line</span>
          <ChevronRight className="h-6 w-6" />
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={!isConnected}
            onClick={onNextSection}
            title="Next Section (Ctrl+Right)"
            aria-label="Next section"
            className={`min-h-[48px] min-w-[48px] rounded-xl border px-2.5 sm:px-3 flex items-center justify-center gap-1 text-xs sm:text-sm font-medium disabled:opacity-40 transition ${
              isLight
                ? 'bg-slate-100 border-slate-300 hover:bg-slate-200'
                : 'bg-zinc-800 border-zinc-700 hover:bg-zinc-700'
            }`}
          >
            <span className="hidden md:inline">Next Sec</span>
            <ChevronsRight className="h-5 w-5" />
          </button>

          <button
            type="button"
            disabled={!isConnected}
            onClick={onNextSong}
            title="Next Song (N)"
            aria-label="Next song"
            className={`min-h-[48px] min-w-[48px] rounded-xl border px-2.5 sm:px-3 flex items-center justify-center gap-1 text-xs sm:text-sm font-medium disabled:opacity-40 transition ${
              isLight
                ? 'bg-slate-100 border-slate-300 hover:bg-slate-200'
                : 'bg-zinc-800 border-zinc-700 hover:bg-zinc-700'
            }`}
          >
            <SkipForward className="h-4 w-4" />
            <span className="hidden lg:inline">Next Song</span>
          </button>

          <button
            type="button"
            onClick={() => setCueDrawerOpen((v) => !v)}
            aria-expanded={cueDrawerOpen}
            aria-label="Open cue sender"
            className={`min-h-[48px] min-w-[48px] rounded-xl border px-2.5 sm:px-3 flex items-center justify-center gap-1 text-xs sm:text-sm font-semibold transition ${
              cueDrawerOpen || activeCue
                ? 'bg-amber-500/20 border-amber-400 text-amber-300'
                : isLight
                  ? 'bg-slate-100 border-slate-300 text-slate-800 hover:bg-slate-200'
                  : 'bg-zinc-800 border-zinc-700 text-zinc-200 hover:bg-zinc-700'
            }`}
          >
            <MessageSquarePlus className="h-4 w-4" />
            <span className="hidden sm:inline">Cue</span>
            <ChevronDown className={`h-3.5 w-3.5 transition-transform ${cueDrawerOpen ? 'rotate-180' : ''}`} />
          </button>
        </div>
      </div>
    </div>
  );
}
