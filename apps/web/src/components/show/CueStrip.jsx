import { useEffect, useState } from 'react';
import { BellRing, Sparkles } from 'lucide-react';
import { getLocalDeviceId } from '../../services/auth';

export function CueStrip({ activeCue, theme = 'dark' }) {
  const isLight = theme === 'light';
  const myDeviceId = getLocalDeviceId();
  const [now, setNow] = useState(() => Date.now());

  // Tick every 250ms while an active cue is present so 6s TTL expiry is exact
  useEffect(() => {
    if (!activeCue) return undefined;
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(id);
  }, [activeCue]);

  const expiresMs = activeCue?.expiresAt
    ? new Date(activeCue.expiresAt).getTime()
    : activeCue?.sentAt
      ? new Date(activeCue.sentAt).getTime() + 6000
      : 0;

  const isTargetedToMe =
    !activeCue?.targetDeviceIds ||
    activeCue.targetDeviceIds.length === 0 ||
    activeCue.targetDeviceIds.includes(myDeviceId);

  const isCueVisible = Boolean(activeCue && activeCue.text && expiresMs > now && isTargetedToMe);

  const remainingSec = isCueVisible ? Math.max(0, Math.ceil((expiresMs - now) / 1000)) : 0;
  const flashKey = activeCue ? `${activeCue.id || activeCue.text}-${activeCue.sentAt || ''}` : 'none';
  const isAutoCue = activeCue?.senderName === 'Auto Cue';

  return (
    <div
      aria-live="assertive"
      className={`pointer-events-none select-none shrink-0 w-full min-h-[72px] h-[12vh] max-h-[112px] border-t flex items-center justify-center px-4 transition-colors ${
        isCueVisible
          ? isAutoCue
            ? isLight
              ? 'bg-violet-600 border-violet-800 text-white'
              : 'bg-amber-400 border-violet-400 text-zinc-950'
            : isLight
              ? 'bg-amber-400 border-amber-600 text-zinc-950'
              : 'bg-amber-500 border-amber-300 text-zinc-950'
          : isLight
            ? 'bg-slate-100/90 border-slate-200 text-slate-500'
            : 'bg-zinc-950/95 border-zinc-800/90 text-zinc-500'
      }`}
    >
      {isCueVisible ? (
        <div
          key={flashKey}
          className="animate-cue-flash flex items-center justify-between gap-4 w-full max-w-4xl"
        >
          <div className="flex items-center gap-3 min-w-0">
            <span
              className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                isAutoCue ? 'bg-violet-950/20' : 'bg-zinc-950/15'
              }`}
            >
              {isAutoCue ? <Sparkles className="h-6 w-6" /> : <BellRing className="h-6 w-6" />}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                {isAutoCue && (
                  <span className="shrink-0 inline-flex items-center gap-1 rounded-full bg-violet-950 text-violet-100 border border-violet-300/40 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider">
                    AUTO CUE
                  </span>
                )}
                <div
                  className="text-xl sm:text-3xl font-bold truncate leading-snug"
                  lang="mr"
                >
                  {activeCue.text}
                </div>
              </div>
              <div className="text-xs font-semibold opacity-85 truncate">
                {isAutoCue
                  ? 'Auto Cue Sequence'
                  : `Cue from ${activeCue.senderName || 'Controller'}`}
                {activeCue.targetDeviceIds?.length > 0 ? ' • Direct to this device' : ''}
              </div>
            </div>
          </div>

          <span
            className={`shrink-0 rounded-full px-3 py-1 text-xs font-bold tabular-nums ${
              isAutoCue && isLight ? 'bg-white/20 text-white' : 'bg-zinc-950/15'
            }`}
          >
            {remainingSec}s
          </span>
        </div>
      ) : (
        <div className="flex items-center justify-between w-full max-w-4xl text-xs font-medium tracking-wide opacity-75">
          <span>Cue Strip</span>
          <span>No active cue</span>
        </div>
      )}
    </div>
  );
}
