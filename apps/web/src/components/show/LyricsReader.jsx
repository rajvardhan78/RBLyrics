import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownToLine, Send, WifiOff } from 'lucide-react';
import { ScrollDashesRail } from './ScrollDashesRail';
import {
  getShowColorHex,
  getShowFontSizePx,
  getShowThemeCssVars,
  getSongBlocks,
  isNavigableBlock,
  sanitizeInlineHtml,
} from './showStyles';

function animateScrollTop(container, targetTop, durationMs = 300, onFinish) {
  const startTop = container.scrollTop;
  const delta = targetTop - startTop;
  if (Math.abs(delta) < 2) {
    container.scrollTop = targetTop;
    onFinish?.();
    return () => {};
  }

  let rafId = null;
  const startTime = performance.now();

  const step = (now) => {
    const elapsed = now - startTime;
    const t = Math.min(1, elapsed / durationMs);
    // Ease-out cubic
    const eased = 1 - Math.pow(1 - t, 3);
    container.scrollTop = startTop + delta * eased;
    if (t < 1) {
      rafId = requestAnimationFrame(step);
    } else {
      onFinish?.();
    }
  };

  rafId = requestAnimationFrame(step);
  return () => {
    if (rafId !== null) cancelAnimationFrame(rafId);
  };
}

export function LyricsReader({
  songs = [],
  liveSongId,
  liveBlockId,
  connectionState,
  followState,
  isDetached,
  lastUserInteractionAt,
  canControlShow,
  artistSyncScroll,
  theme = 'dark',
  lyricFontSize = 30,
  fontFamily = 'noto',
  onUserInteraction,
  onDetachLocally,
  onJumpToLive,
  onControllerSelectBlock,
  onRequestSharedPosition,
  onRevealHeader,
}) {
  const isLight = theme === 'light';
  const containerRef = useRef(null);
  const blockRefs = useRef(new Map());
  const cancelScrollAnimRef = useRef(null);
  const programmaticScrollUntilRef = useRef(0);
  const syncScrollDebounceRef = useRef(null);

  const [localSongId, setLocalSongId] = useState(null);
  const [selectedLocalBlockId, setSelectedLocalBlockId] = useState(null);
  const [sharingError, setSharingError] = useState(null);
  const [sharingBusy, setSharingBusy] = useState(false);

  // When returning to live-following, clear local song override and selection
  useEffect(() => {
    if (!isDetached && followState === 'following') {
      setLocalSongId(null);
      setSelectedLocalBlockId(null);
    }
  }, [isDetached, followState]);

  const effectiveSongId = (isDetached && localSongId) || liveSongId || songs[0]?.id || null;

  const displaySong = useMemo(
    () => songs.find((s) => s.id === effectiveSongId) || songs[0] || null,
    [songs, effectiveSongId]
  );

  const blocks = useMemo(() => getSongBlocks(displaySong), [displaySong]);
  const isViewingLiveSong = Boolean(displaySong && displaySong.id === liveSongId);

  const activeBlockIndex = useMemo(() => {
    if (!isViewingLiveSong || !liveBlockId) return -1;
    return blocks.findIndex((b) => b.id === liveBlockId);
  }, [blocks, isViewingLiveSong, liveBlockId]);

  const scrollBlockToReadingAnchor = useCallback((blockId, instant = false) => {
    const container = containerRef.current;
    const el = blockRefs.current.get(blockId);
    if (!container || !el) return;

    const containerRect = container.getBoundingClientRect();
    const blockRect = el.getBoundingClientRect();
    const targetTop = Math.max(
      0,
      blockRect.top - containerRect.top + container.scrollTop - container.clientHeight * 0.35
    );

    cancelScrollAnimRef.current?.();

    if (instant) {
      programmaticScrollUntilRef.current = performance.now() + 80;
      container.scrollTop = targetTop;
      return;
    }

    programmaticScrollUntilRef.current = performance.now() + 360;
    cancelScrollAnimRef.current = animateScrollTop(container, targetTop, 300, () => {
      programmaticScrollUntilRef.current = performance.now() + 50;
    });
  }, []);

  // Follow live position updates smoothly unless detached or user touched within last 2s
  useEffect(() => {
    if (!liveBlockId || !displaySong) return;
    if (isDetached || followState === 'detached') return;
    if (Date.now() - lastUserInteractionAt < 2000) return;

    const raf = requestAnimationFrame(() => {
      scrollBlockToReadingAnchor(liveBlockId, false);
    });
    return () => cancelAnimationFrame(raf);
  }, [
    liveSongId,
    liveBlockId,
    displaySong,
    isDetached,
    followState,
    lastUserInteractionAt,
    scrollBlockToReadingAnchor,
  ]);

  useEffect(() => {
    return () => {
      cancelScrollAnimRef.current?.();
      clearTimeout(syncScrollDebounceRef.current);
    };
  }, []);

  const findBlockNearestAnchor = useCallback(() => {
    const container = containerRef.current;
    if (!container) return null;
    const containerRect = container.getBoundingClientRect();
    const anchorY = containerRect.top + containerRect.height * 0.35;

    let bestBlock = null;
    let bestDist = Infinity;
    for (const block of blocks) {
      if (!isNavigableBlock(block)) continue;
      const el = blockRefs.current.get(block.id);
      if (!el) continue;
      const rect = el.getBoundingClientRect();
      const center = rect.top + rect.height / 2;
      const dist = Math.abs(center - anchorY);
      if (dist < bestDist) {
        bestDist = dist;
        bestBlock = block;
      }
    }
    return bestBlock;
  }, [blocks]);

  const handleUserGestureStart = () => {
    cancelScrollAnimRef.current?.();
    onUserInteraction?.();
    onRevealHeader?.();
  };

  const handleContainerScroll = () => {
    if (performance.now() <= programmaticScrollUntilRef.current) {
      return;
    }

    // User scrolled manually
    onUserInteraction?.();
    if (!isDetached && followState !== 'offline') {
      onDetachLocally?.(false);
    }

    // If Artist Sync-Scroll is toggled ON for a non-controller singer,
    // broadcast the block resting at the 35% anchor after scroll settles.
    if (!canControlShow && artistSyncScroll && connectionState === 'connected' && displaySong) {
      clearTimeout(syncScrollDebounceRef.current);
      syncScrollDebounceRef.current = setTimeout(() => {
        const nearest = findBlockNearestAnchor();
        if (nearest && (nearest.id !== liveBlockId || displaySong.id !== liveSongId)) {
          setSelectedLocalBlockId(nearest.id);
          onRequestSharedPosition?.(displaySong.id, nearest.id).catch(() => {});
        }
      }, 280);
    }
  };

  const handleBlockOrDashClick = async (block) => {
    if (!displaySong || !block || !isNavigableBlock(block)) return;
    onRevealHeader?.();
    setSharingError(null);

    if (canControlShow) {
      if (connectionState === 'connected') {
        try {
          await onControllerSelectBlock?.(displaySong.id, block.id);
          scrollBlockToReadingAnchor(block.id, false);
          return;
        } catch (err) {
          setSharingError(err?.message || 'Failed to move live position');
        }
      }
      // Offline fallback: scroll locally
      setSelectedLocalBlockId(block.id);
      setLocalSongId(displaySong.id);
      onDetachLocally?.(false);
      scrollBlockToReadingAnchor(block.id, false);
      return;
    }

    // Artist / Singer interaction
    if (artistSyncScroll && connectionState === 'connected') {
      setSelectedLocalBlockId(block.id);
      scrollBlockToReadingAnchor(block.id, false);
      try {
        await onRequestSharedPosition?.(displaySong.id, block.id);
      } catch (err) {
        setSharingError(err?.message || 'Could not sync position');
      }
      return;
    }

    // Standard Singer local scroll + explicit "Sync everyone here" prompt
    setLocalSongId(displaySong.id);
    setSelectedLocalBlockId(block.id);
    onDetachLocally?.(false);
    scrollBlockToReadingAnchor(block.id, false);
  };

  const handleSyncEveryoneHere = async () => {
    if (!displaySong || connectionState !== 'connected') return;
    const targetId = selectedLocalBlockId || findBlockNearestAnchor()?.id || blocks.find(isNavigableBlock)?.id;
    if (!targetId) return;

    setSharingBusy(true);
    setSharingError(null);
    try {
      await onRequestSharedPosition?.(displaySong.id, targetId);
      setSelectedLocalBlockId(null);
      setLocalSongId(null);
    } catch (err) {
      setSharingError(err?.message || 'Unable to move everyone to this block');
    } finally {
      setSharingBusy(false);
    }
  };

  const handleJumpToLiveClick = () => {
    setLocalSongId(null);
    setSelectedLocalBlockId(null);
    setSharingError(null);
    onJumpToLive?.();
    if (liveBlockId) {
      requestAnimationFrame(() => scrollBlockToReadingAnchor(liveBlockId, false));
    }
  };

  const cssVars = useMemo(() => getShowThemeCssVars(theme), [theme]);
  const fontStack =
    fontFamily === 'mukta'
      ? '"Mukta", "Noto Sans Devanagari", sans-serif'
      : '"Noto Sans Devanagari", "Mukta", sans-serif';

  if (!displaySong) {
    return (
      <div className="flex-1 flex items-center justify-center p-8 text-center opacity-70">
        No songs found in this show.
      </div>
    );
  }

  const showFloatingBar =
    isDetached || followState === 'detached' || Boolean(selectedLocalBlockId);

  return (
    <div
      className="relative flex-1 min-h-0 flex flex-col overflow-hidden"
      style={{ ...cssVars, fontFamily: fontStack }}
    >
      {/* Scrollable lyrics viewport */}
      <div
        ref={containerRef}
        onScroll={handleContainerScroll}
        onTouchMove={handleUserGestureStart}
        onWheel={handleUserGestureStart}
        lang="mr"
        className="devanagari-lyrics flex-1 overflow-y-auto px-4 sm:px-8 md:px-14 pr-12 sm:pr-16 no-scrollbar"
      >
        <div className="mx-auto max-w-4xl">
          {/* Top anchor padding (~35% viewport height) so first block rests at 35% */}
          <div className="h-[30vh]" aria-hidden="true" />

          {/* Optional song switcher pill when singer is detached in multi-song show */}
          {isDetached && songs.length > 1 && (
            <div className="mb-6 flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
              {songs.map((s, idx) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setLocalSongId(s.id);
                    const first = getSongBlocks(s).find(isNavigableBlock);
                    setSelectedLocalBlockId(first?.id || null);
                  }}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium border transition ${
                    s.id === displaySong.id
                      ? 'bg-sky-500 text-zinc-950 border-sky-400 font-semibold'
                      : isLight
                        ? 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
                        : 'bg-zinc-900 border-zinc-700 text-zinc-300 hover:bg-zinc-800'
                  }`}
                >
                  {idx + 1}. {s.title}
                </button>
              ))}
            </div>
          )}

          <div className="space-y-3 sm:space-y-4">
            {blocks.map((block, index) => {
              if (block.type === 'spacer') {
                return (
                  <div
                    key={block.id}
                    ref={(el) => {
                      if (el) blockRefs.current.set(block.id, el);
                      else blockRefs.current.delete(block.id);
                    }}
                    className="h-8 sm:h-10"
                    aria-hidden="true"
                  />
                );
              }

              const style = block.style || {};
              const isCurrentLive = isViewingLiveSong && block.id === liveBlockId;
              const isPast = isViewingLiveSong && activeBlockIndex >= 0 && index < activeBlockIndex;
              const isSelectedLocal = block.id === selectedLocalBlockId && !isCurrentLive;

              const baseSizePx = getShowFontSizePx(
                style.size ||
                  (block.type === 'heading'
                    ? block.level === 1
                      ? 'XXL'
                      : block.level === 2
                        ? 'XL'
                        : 'L'
                    : block.type === 'section' || block.type === 'marker'
                      ? 'M'
                      : 'L'),
                lyricFontSize
              );

              const textColor = getShowColorHex(style.color || 'default', theme);
              const safeHtml = block.html ? sanitizeInlineHtml(block.html) : null;
              const isCentered = style.align === 'center';
              const isBold =
                typeof style.bold === 'boolean'
                  ? style.bold
                  : block.type === 'heading' || block.type === 'section';

              return (
                <div
                  key={block.id}
                  ref={(el) => {
                    if (el) blockRefs.current.set(block.id, el);
                    else blockRefs.current.delete(block.id);
                  }}
                  role="button"
                  tabIndex={0}
                  onClick={() => handleBlockOrDashClick(block)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleBlockOrDashClick(block);
                    }
                  }}
                  aria-current={isCurrentLive ? 'step' : undefined}
                  className={`rounded-2xl px-4 py-2.5 sm:px-5 sm:py-3 transition-all duration-200 cursor-pointer border-l-4 ${
                    isCurrentLive
                      ? isLight
                        ? 'opacity-100 border-amber-600 bg-amber-100/80 shadow-md ring-1 ring-amber-400/60'
                        : 'opacity-100 border-amber-400 bg-amber-500/15 shadow-lg shadow-amber-500/5 ring-1 ring-amber-400/35'
                      : isSelectedLocal
                        ? isLight
                          ? 'opacity-100 border-sky-600 bg-sky-100/70 ring-1 ring-sky-400'
                          : 'opacity-100 border-sky-400 bg-sky-500/15 ring-1 ring-sky-400/50'
                        : isPast
                          ? 'opacity-50 border-transparent hover:opacity-80'
                          : 'opacity-100 border-transparent hover:bg-white/5'
                  }`}
                >
                  {block.type === 'section' && (
                    <span
                      className={`inline-block mb-1 rounded-md px-2 py-0.5 text-xs font-bold uppercase tracking-wider ${
                        isLight ? 'bg-amber-100 text-amber-800' : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      Section
                    </span>
                  )}

                  {block.type === 'marker' && (
                    <span
                      className={`inline-block mr-2 rounded-md px-2 py-0.5 text-xs font-semibold uppercase tracking-wide ${
                        isLight ? 'bg-slate-200 text-slate-700' : 'bg-zinc-800 text-zinc-400'
                      }`}
                    >
                      Cue / Note
                    </span>
                  )}

                  <div
                    lang="mr"
                    style={{
                      fontSize: `${baseSizePx}px`,
                      lineHeight: 1.75,
                      letterSpacing: 'normal',
                      color: textColor,
                      fontWeight: isBold ? 700 : 400,
                      textAlign: isCentered ? 'center' : 'left',
                    }}
                    className={`${block.type === 'marker' ? 'opacity-80' : ''} whitespace-pre-line break-words`}
                  >
                    {safeHtml ? (
                      <div className="whitespace-pre-line" dangerouslySetInnerHTML={{ __html: safeHtml }} />
                    ) : (
                      <span className="whitespace-pre-line">{block.text || '\u00A0'}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Bottom anchor padding so last line can scroll up to 35% */}
          <div className="h-[60vh]" aria-hidden="true" />
        </div>
      </div>

      {/* Scroll Dashes / Section Rail on right edge */}
      <ScrollDashesRail
        song={displaySong}
        activeBlockId={isViewingLiveSong ? liveBlockId : null}
        selectedBlockId={selectedLocalBlockId}
        theme={theme}
        onSelectBlock={handleBlockOrDashClick}
      />

      {/* Floating Detached / Shared Navigation Action Pill */}
      {(showFloatingBar || sharingError) && (
        <div className="pointer-events-none absolute bottom-3 left-0 right-0 z-20 flex flex-col items-center gap-2 px-4">
          {sharingError && (
            <div className="pointer-events-auto rounded-xl border border-red-500/40 bg-red-950/90 px-3 py-1.5 text-xs text-red-200 shadow-lg">
              {sharingError}
            </div>
          )}

          {showFloatingBar && (
            <div
              className={`pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-2xl border px-3 py-2 shadow-2xl backdrop-blur-md ${
                isLight
                  ? 'bg-white/95 border-slate-300 text-slate-900'
                  : 'bg-zinc-900/95 border-zinc-700 text-zinc-100'
              }`}
            >
              {!canControlShow && (
                <button
                  type="button"
                  disabled={sharingBusy || connectionState !== 'connected'}
                  onClick={handleSyncEveryoneHere}
                  title={
                    connectionState !== 'connected'
                      ? 'Unavailable while offline'
                      : 'Move all following devices to this line'
                  }
                  className="min-h-[48px] inline-flex items-center gap-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-45 disabled:cursor-not-allowed text-zinc-950 font-semibold text-sm px-4 py-2 transition shadow-md"
                >
                  {connectionState !== 'connected' ? (
                    <WifiOff className="h-4 w-4" />
                  ) : (
                    <Send className="h-4 w-4" />
                  )}
                  <span>
                    {sharingBusy
                      ? 'Syncing...'
                      : connectionState !== 'connected'
                        ? 'Sync everyone here (Offline)'
                        : 'Sync everyone here'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={handleJumpToLiveClick}
                className="min-h-[48px] inline-flex items-center gap-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-zinc-950 font-semibold text-sm px-4 py-2 transition shadow-md"
              >
                <ArrowDownToLine className="h-4 w-4" />
                <span>Jump to live</span>
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
