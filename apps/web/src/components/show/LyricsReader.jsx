import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bell } from 'lucide-react';
import { ScrollDashesRail } from './ScrollDashesRail';
import {
  getFirstNavigableBlockId,
  getShowColorHex,
  getShowFontSizePx,
  getShowThemeCssVars,
  getSongBlocks,
  hexToRgba,
  isNavigableBlock,
  resolveBlockHighlightHex,
  sanitizeInlineHtml,
} from './showStyles';

function clamp01(val) {
  return Math.max(0, Math.min(1, Number.isFinite(val) ? val : 0));
}

export function LyricsReader({
  songs = [],
  liveSongId,
  liveBlockId,
  liveBlockProgress = 0,
  liveScrollProgress = 0,
  liveSeq = 0,
  senderDeviceId = null,
  myDeviceId = null,
  connectionState,
  theme = 'dark',
  lyricFontSize = 30,
  fontFamily = 'noto',
  onSyncScroll,
}) {
  const isLight = theme === 'light';
  const canScrollSync = connectionState === 'connected';

  const containerRef = useRef(null);
  const blockRefs = useRef(new Map());

  // Local input & remote glide state refs
  const lastLocalInputAtRef = useRef(0);
  const remoteRafRef = useRef(null);
  const targetScrollTopRef = useRef(0);
  const isApplyingRemoteScrollRef = useRef(false);
  const programmaticScrollUntilRef = useRef(0);
  const lastProgrammaticScrollTopRef = useRef(0);

  // Outgoing scroll throttle refs
  const lastSentAtRef = useRef(0);
  const trailingFlushTimerRef = useRef(null);
  const pendingPayloadRef = useRef(null);

  // Track active highlighted block locally while scrolling smoothly
  const [localActiveBlockId, setLocalActiveBlockId] = useState(liveBlockId);

  useEffect(() => {
    setLocalActiveBlockId(liveBlockId);
  }, [liveSongId, liveBlockId]);

  const effectiveSongId = liveSongId || songs[0]?.id || null;
  const displaySong = useMemo(
    () => songs.find((s) => s.id === effectiveSongId) || songs[0] || null,
    [songs, effectiveSongId]
  );

  const blocks = useMemo(() => getSongBlocks(displaySong), [displaySong]);
  const effectiveActiveBlockId =
    localActiveBlockId || liveBlockId || getFirstNavigableBlockId(displaySong);

  const activeBlockIndex = useMemo(() => {
    if (!effectiveActiveBlockId) return -1;
    return blocks.findIndex((b) => b.id === effectiveActiveBlockId);
  }, [blocks, effectiveActiveBlockId]);

  const cancelRemoteGlide = useCallback(() => {
    if (remoteRafRef.current !== null) {
      cancelAnimationFrame(remoteRafRef.current);
      remoteRafRef.current = null;
    }
    isApplyingRemoteScrollRef.current = false;
  }, []);

  const applyProgrammaticScrollTop = useCallback((container, nextTop) => {
    isApplyingRemoteScrollRef.current = true;
    lastProgrammaticScrollTopRef.current = nextTop;
    programmaticScrollUntilRef.current = performance.now() + 90;
    container.scrollTop = nextTop;
    requestAnimationFrame(() => {
      isApplyingRemoteScrollRef.current = false;
    });
  }, []);

  const startRemoteGlide = useCallback(
    (targetTop) => {
      const container = containerRef.current;
      if (!container) return;

      targetScrollTopRef.current = Math.max(0, targetTop);

      const step = () => {
        const el = containerRef.current;
        if (!el) {
          remoteRafRef.current = null;
          return;
        }
        // Stop gliding if user started touching/scrolling locally
        if (performance.now() - lastLocalInputAtRef.current <= 250) {
          remoteRafRef.current = null;
          return;
        }

        const diff = targetScrollTopRef.current - el.scrollTop;
        if (Math.abs(diff) < 0.75) {
          applyProgrammaticScrollTop(el, targetScrollTopRef.current);
          remoteRafRef.current = null;
          return;
        }

        const nextTop = el.scrollTop + diff * 0.28;
        applyProgrammaticScrollTop(el, nextTop);
        remoteRafRef.current = requestAnimationFrame(step);
      };

      if (remoteRafRef.current === null) {
        remoteRafRef.current = requestAnimationFrame(step);
      }
    },
    [applyProgrammaticScrollTop]
  );

  // Remote PositionChanged / StateSnapshot -> compute targetTop and glide smoothly
  useEffect(() => {
    if (!displaySong) return;
    // Ignore self-echoes from this device
    if (senderDeviceId && myDeviceId && senderDeviceId === myDeviceId) {
      return;
    }
    // Never fight recent local user scroll/touch/key input
    if (performance.now() - lastLocalInputAtRef.current <= 250) {
      return;
    }

    const container = containerRef.current;
    if (!container) return;

    const raf = requestAnimationFrame(() => {
      const el = liveBlockId ? blockRefs.current.get(liveBlockId) : null;
      const anchorOffset = container.clientHeight * 0.35;
      let targetTop;

      if (el) {
        const containerRect = container.getBoundingClientRect();
        const blockRect = el.getBoundingClientRect();
        const blockTopInScroll = blockRect.top - containerRect.top + container.scrollTop;
        targetTop = Math.max(
          0,
          blockTopInScroll + clamp01(liveBlockProgress) * blockRect.height - anchorOffset
        );
      } else {
        const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
        targetTop = clamp01(liveScrollProgress) * maxScroll;
      }

      startRemoteGlide(targetTop);
    });

    return () => cancelAnimationFrame(raf);
  }, [
    displaySong,
    liveSongId,
    liveBlockId,
    liveBlockProgress,
    liveScrollProgress,
    liveSeq,
    senderDeviceId,
    myDeviceId,
    startRemoteGlide,
  ]);

  useEffect(() => {
    return () => {
      cancelRemoteGlide();
      clearTimeout(trailingFlushTimerRef.current);
    };
  }, [cancelRemoteGlide]);

  const flushPendingScrollSync = useCallback(() => {
    const payload = pendingPayloadRef.current;
    if (!payload || !canScrollSync) return;
    pendingPayloadRef.current = null;
    lastSentAtRef.current = performance.now();
    onSyncScroll?.(
      payload.songId,
      payload.blockId,
      payload.blockProgress,
      payload.scrollProgress
    )?.catch?.(() => {});
  }, [canScrollSync, onSyncScroll]);

  const scheduleThrottledSync = useCallback(
    (songId, blockId, blockProgress, scrollProgress) => {
      if (!canScrollSync || !songId || !blockId) return;

      pendingPayloadRef.current = {
        songId,
        blockId,
        blockProgress: clamp01(blockProgress),
        scrollProgress: clamp01(scrollProgress),
      };

      const now = performance.now();
      const elapsed = now - lastSentAtRef.current;
      if (elapsed >= 60) {
        flushPendingScrollSync();
      }

      clearTimeout(trailingFlushTimerRef.current);
      trailingFlushTimerRef.current = setTimeout(() => {
        flushPendingScrollSync();
      }, 65);
    },
    [canScrollSync, flushPendingScrollSync]
  );

  const measureAnchorPosition = useCallback(() => {
    const container = containerRef.current;
    if (!container || !displaySong) return null;

    const containerRect = container.getBoundingClientRect();
    const anchorY = containerRect.top + containerRect.height * 0.35;

    let matchedBlock = null;
    let matchedRect = null;
    let bestDist = Infinity;

    for (const block of blocks) {
      if (!isNavigableBlock(block)) continue;
      const el = blockRefs.current.get(block.id);
      if (!el) continue;
      const rect = el.getBoundingClientRect();

      if (anchorY >= rect.top && anchorY <= rect.bottom) {
        matchedBlock = block;
        matchedRect = rect;
        break;
      }

      const center = rect.top + rect.height / 2;
      const dist = Math.abs(center - anchorY);
      if (dist < bestDist) {
        bestDist = dist;
        matchedBlock = block;
        matchedRect = rect;
      }
    }

    if (!matchedBlock || !matchedRect) return null;

    const blockProgress = clamp01(
      (anchorY - matchedRect.top) / Math.max(1, matchedRect.height)
    );
    const maxScroll = Math.max(1, container.scrollHeight - container.clientHeight);
    const scrollProgress = clamp01(container.scrollTop / maxScroll);

    return {
      songId: displaySong.id,
      blockId: matchedBlock.id,
      blockProgress,
      scrollProgress,
    };
  }, [blocks, displaySong]);

  const markLocalInput = useCallback(() => {
    lastLocalInputAtRef.current = performance.now();
    cancelRemoteGlide();
  }, [cancelRemoteGlide]);

  const handleContainerScroll = () => {
    const container = containerRef.current;
    if (!container) return;

    // Ignore scroll events triggered by our own remote glide frame
    if (isApplyingRemoteScrollRef.current) return;
    if (
      performance.now() < programmaticScrollUntilRef.current &&
      Math.abs(container.scrollTop - lastProgrammaticScrollTopRef.current) < 1.5
    ) {
      return;
    }

    lastLocalInputAtRef.current = performance.now();
    cancelRemoteGlide();

    const measured = measureAnchorPosition();
    if (!measured) return;

    setLocalActiveBlockId(measured.blockId);
    scheduleThrottledSync(
      measured.songId,
      measured.blockId,
      measured.blockProgress,
      measured.scrollProgress
    );
  };

  const handleBlockOrDashClick = (block) => {
    if (!displaySong || !block || !isNavigableBlock(block)) return;

    lastLocalInputAtRef.current = performance.now();
    cancelRemoteGlide();
    setLocalActiveBlockId(block.id);

    const container = containerRef.current;
    const el = blockRefs.current.get(block.id);
    let scrollProgress = 0;

    if (container && el) {
      const containerRect = container.getBoundingClientRect();
      const blockRect = el.getBoundingClientRect();
      const targetTop = Math.max(
        0,
        blockRect.top - containerRect.top + container.scrollTop - container.clientHeight * 0.35
      );
      const maxScroll = Math.max(1, container.scrollHeight - container.clientHeight);
      scrollProgress = clamp01(targetTop / maxScroll);
      applyProgrammaticScrollTop(container, targetTop);
    }

    if (canScrollSync) {
      pendingPayloadRef.current = null;
      lastSentAtRef.current = performance.now();
      onSyncScroll?.(displaySong.id, block.id, 0, scrollProgress)?.catch?.(() => {});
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

  return (
    <div
      className="relative flex-1 min-h-0 flex flex-col overflow-hidden"
      style={{ ...cssVars, fontFamily: fontStack }}
    >
      {/* Scrollable lyrics viewport */}
      <div
        ref={containerRef}
        onScroll={handleContainerScroll}
        onWheel={markLocalInput}
        onTouchStart={markLocalInput}
        onTouchMove={markLocalInput}
        onPointerDown={markLocalInput}
        lang="mr"
        className="devanagari-lyrics flex-1 overflow-y-auto px-4 sm:px-8 md:px-14 pr-12 sm:pr-16 no-scrollbar"
      >
        <div className="mx-auto max-w-4xl pt-[35vh] pb-[60vh]">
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
              const isCurrentLive = block.id === effectiveActiveBlockId;
              const isPast = activeBlockIndex >= 0 && index < activeBlockIndex;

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
              const highlightHex = resolveBlockHighlightHex(block, theme);
              const safeHtml = block.html ? sanitizeInlineHtml(block.html) : null;
              const isCentered = style.align === 'center';
              const isBold =
                typeof style.bold === 'boolean'
                  ? style.bold
                  : block.type === 'heading' || block.type === 'section';

              const activeHighlightStyle = isCurrentLive
                ? {
                    borderLeftColor: highlightHex,
                    backgroundColor: hexToRgba(highlightHex, isLight ? 0.12 : 0.14),
                    boxShadow: `inset 0 0 0 1px ${hexToRgba(highlightHex, 0.45)}`,
                  }
                : undefined;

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
                  data-active-highlight={isCurrentLive ? highlightHex : undefined}
                  style={activeHighlightStyle}
                  className={`rounded-2xl px-4 py-2.5 sm:px-5 sm:py-3 transition-all duration-150 cursor-pointer border-l-4 ${
                    isCurrentLive
                      ? 'opacity-100 shadow-lg'
                      : isPast
                        ? 'opacity-50 border-transparent hover:opacity-80'
                        : 'opacity-100 border-transparent hover:bg-white/5'
                  }`}
                >
                  {block.type === 'section' && (
                    <span
                      className={`inline-block mb-1 rounded-md px-2 py-0.5 text-xs font-bold uppercase tracking-wider ${
                        isLight ? 'bg-slate-200 text-slate-800' : 'bg-zinc-800 text-zinc-200'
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

                  {block.cue?.enabled && (
                    <div className="mb-1 flex items-center justify-end">
                      <span
                        data-testid="block-auto-cue-badge"
                        title={`Auto Cue: ${block.cue.text || block.text || ''} (${
                          block.cue.leadBlocks ?? 1
                        } block(s) before)`}
                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium border ${
                          isLight
                            ? 'bg-violet-50 text-violet-800 border-violet-300'
                            : 'bg-violet-500/15 text-violet-200 border-violet-400/35'
                        }`}
                      >
                        <Bell className="h-3 w-3 shrink-0" />
                        <span className="truncate max-w-[180px]" lang="mr">
                          {block.cue.text
                            ? `Auto Cue (${block.cue.leadBlocks ? `-${block.cue.leadBlocks}` : '0'}): ${block.cue.text}`
                            : 'Auto Cue'}
                        </span>
                      </span>
                    </div>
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
        </div>
      </div>

      {/* Scroll Dashes / Section Rail on right edge */}
      <ScrollDashesRail
        song={displaySong}
        activeBlockId={effectiveActiveBlockId}
        selectedBlockId={null}
        theme={theme}
        onSelectBlock={handleBlockOrDashClick}
      />
    </div>
  );
}
