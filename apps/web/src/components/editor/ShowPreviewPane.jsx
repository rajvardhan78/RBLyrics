import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, X } from 'lucide-react';
import {
  getBlockColorHex,
  getDefaultCueText,
  getPreviewFontSizePx,
  getThemeCssVars,
  hexToRgba,
  resolveBlockHighlightHex,
} from './blockSchema';
import ScrollDashesRail from './ScrollDashesRail';

export default function ShowPreviewPane({
  songTitle,
  blocks = [],
  activeBlockId,
  theme = 'dark',
  fontFamily = 'noto',
  baseLyricFontSize = 30,
  onSelectBlock,
}) {
  const containerRef = useRef(null);
  const blockRefs = useRef({});
  const triggeredKeysRef = useRef(new Set());
  const cueTimerRef = useRef(null);
  const [previewCue, setPreviewCue] = useState(null);
  const isDark = theme !== 'light';

  const resolvedActiveId =
    activeBlockId && blocks.some((b) => b.id === activeBlockId)
      ? activeBlockId
      : blocks.find((b) => b.type !== 'spacer')?.id || blocks[0]?.id;

  const activeIndex = blocks.findIndex((b) => b.id === resolvedActiveId);
  const navBlocks = useMemo(() => blocks.filter((b) => b.type !== 'spacer'), [blocks]);

  useEffect(() => {
    const i = navBlocks.findIndex((b) => b.id === resolvedActiveId);
    if (i < 0) return;

    for (let j = 0; j < navBlocks.length; j += 1) {
      const b = navBlocks[j];
      const lead = Math.max(0, Math.min(5, b.cue?.leadBlocks ?? 1));
      if (!b.cue?.enabled || i < j - lead || i > j) {
        triggeredKeysRef.current.delete(b.id);
      }
    }

    let matched = null;
    for (let j = i; j < navBlocks.length; j += 1) {
      const b = navBlocks[j];
      if (!b.cue?.enabled) continue;
      const lead = Math.max(0, Math.min(5, b.cue.leadBlocks ?? 1));
      if (j - i <= lead && !triggeredKeysRef.current.has(b.id)) {
        matched = { block: b, distance: j - i };
        break;
      }
    }

    if (matched) {
      triggeredKeysRef.current.add(matched.block.id);
      const ttl = Math.max(1, Math.min(30, matched.block.cue.ttlSeconds ?? 6));
      const text =
        (matched.block.cue.text || '').trim() || getDefaultCueText(matched.block) || 'Cue';
      setPreviewCue({
        id: `${matched.block.id}-${Date.now()}`,
        text,
        distance: matched.distance,
        ttlSeconds: ttl,
      });
      clearTimeout(cueTimerRef.current);
      cueTimerRef.current = setTimeout(() => {
        setPreviewCue(null);
      }, ttl * 1000);
    }
  }, [resolvedActiveId, navBlocks]);

  useEffect(() => () => clearTimeout(cueTimerRef.current), []);

  useEffect(() => {
    const container = containerRef.current;
    const el = resolvedActiveId ? blockRefs.current[resolvedActiveId] : null;
    if (!container || !el) return;

    const anchorOffset = container.clientHeight * 0.35;
    const targetTop = Math.max(0, el.offsetTop - anchorOffset);
    if (typeof container.scrollTo === 'function') {
      container.scrollTo({ top: targetTop, behavior: 'smooth' });
    } else {
      container.scrollTop = targetTop;
    }
  }, [resolvedActiveId]);

  return (
    <div
      data-testid="show-preview-pane"
      style={getThemeCssVars(theme)}
      className={`relative flex h-full w-full flex-col overflow-hidden transition-colors ${
        isDark ? 'bg-slate-950 text-slate-50' : 'bg-[#faf8f5] text-slate-900'
      }`}
    >
      {/* Compact Show Mode Preview Header */}
      <div
        className={`flex shrink-0 items-center justify-between border-b px-5 py-2.5 text-xs ${
          isDark
            ? 'border-slate-800/80 bg-slate-900/60 text-slate-300'
            : 'border-slate-200 bg-white/80 text-slate-700'
        }`}
      >
        <div className="flex items-center gap-2">
          <span className="inline-block h-2 w-2 rounded-full bg-emerald-400" />
          <span className="font-semibold">Show Mode Preview</span>
          <span className="opacity-60">•</span>
          <span lang="mr" className="font-medium">
            {songTitle || 'Untitled Song'}
          </span>
        </div>
        <span className="opacity-65">Click any block or dash to preview focus</span>
      </div>

      {/* Scrollable Stage Lyrics Area */}
      <div
        ref={containerRef}
        className="no-scrollbar relative flex-1 overflow-y-auto px-6 py-[28vh] sm:px-12"
      >
        <div className="mx-auto max-w-3xl space-y-4">
          {blocks.map((block, idx) => {
            const isActive = block.id === resolvedActiveId;
            const isPast = activeIndex >= 0 && idx < activeIndex;
            const colorHex = getBlockColorHex(block.style?.color || 'default', theme);
            const highlightHex = resolveBlockHighlightHex(block, theme);
            const fontSize = getPreviewFontSizePx(
              block.style?.size || 'L',
              Math.max(28, baseLyricFontSize)
            );

            if (block.type === 'spacer') {
              return <div key={block.id} className="h-8" aria-hidden="true" />;
            }

            return (
              <div
                key={block.id}
                ref={(node) => {
                  if (node) blockRefs.current[block.id] = node;
                  else delete blockRefs.current[block.id];
                }}
                onClick={() => onSelectBlock?.(block.id)}
                data-testid={`preview-block-${block.id}`}
                data-active={isActive ? 'true' : 'false'}
                lang="mr"
                className={`cursor-pointer rounded-2xl border-l-4 px-4 py-2 whitespace-pre-line [&_p]:m-0 transition-all duration-300 ${
                  fontFamily === 'mukta' ? 'devanagari-lyrics-mukta' : 'devanagari-lyrics'
                } ${block.style?.align === 'center' ? 'text-center' : 'text-left'} ${
                  isActive
                    ? 'opacity-100'
                    : isPast
                      ? 'border-transparent opacity-50 hover:opacity-75'
                      : 'border-transparent opacity-100 hover:opacity-90'
                }`}
                style={{
                  fontSize: `${fontSize}px`,
                  fontWeight: block.style?.bold ? 700 : 400,
                  color: colorHex,
                  lineHeight: 1.75,
                  letterSpacing: 'normal',
                  ...(isActive
                    ? {
                        borderLeftColor: highlightHex,
                        backgroundColor: hexToRgba(highlightHex, isDark ? 0.14 : 0.12),
                        boxShadow: `inset 0 0 0 1px ${hexToRgba(highlightHex, 0.45)}, 0 0 24px ${hexToRgba(highlightHex, 0.12)}`,
                      }
                    : {}),
                }}
              >
                {block.type === 'section' && (
                  <span
                    className="inline-block rounded-lg px-3 py-0.5 text-[0.75em] uppercase tracking-wider"
                    style={{
                      backgroundColor: hexToRgba(highlightHex, isDark ? 0.2 : 0.16),
                    }}
                  >
                    {block.html ? (
                      <span dangerouslySetInnerHTML={{ __html: block.html }} />
                    ) : (
                      block.text || 'Section'
                    )}
                  </span>
                )}

                {block.type === 'marker' && (
                  <span className="italic opacity-75">
                    {block.html ? (
                      <span dangerouslySetInnerHTML={{ __html: block.html }} />
                    ) : (
                      block.text || 'Marker'
                    )}
                  </span>
                )}

                {(block.type === 'line' || block.type === 'heading') &&
                  (block.html ? (
                    <span dangerouslySetInnerHTML={{ __html: block.html }} />
                  ) : (
                    <span>{block.text || '\u00A0'}</span>
                  ))}

                {block.cue?.enabled && (
                  <span
                    className={`ml-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 align-middle text-[11px] font-medium ${
                      isDark
                        ? 'bg-violet-500/20 text-violet-300'
                        : 'bg-violet-100 text-violet-700'
                    }`}
                  >
                    <Bell className="h-3 w-3" />
                    <span>{block.cue.leadBlocks === 0 ? 'Cue' : `Cue -${block.cue.leadBlocks}`}</span>
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Scroll Dashes Right Rail */}
      <ScrollDashesRail
        blocks={blocks}
        activeBlockId={resolvedActiveId}
        theme={theme}
        onSelectBlock={onSelectBlock}
      />

      {/* Bottom Auto Cue Strip Preview */}
      {previewCue && (
        <div
          key={previewCue.id}
          role="status"
          data-testid="preview-cue-strip"
          className={`animate-cue-flash flex min-h-[72px] shrink-0 items-center justify-between gap-3 border-t px-5 py-3 shadow-2xl ${
            isDark
              ? 'border-violet-400/50 bg-violet-950/95 text-violet-50'
              : 'border-violet-400 bg-violet-100 text-violet-950'
          }`}
        >
          <div className="flex min-w-0 items-center gap-3">
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-violet-500 px-2.5 py-1 text-[11px] font-bold tracking-wider text-white uppercase">
              <Bell className="h-3.5 w-3.5" />
              <span>AUTO CUE</span>
            </span>
            <span lang="mr" className="truncate text-xl font-bold devanagari-lyrics">
              {previewCue.text}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-2 text-xs opacity-75">
            <span>
              {previewCue.distance === 0
                ? 'On target block'
                : `${previewCue.distance} block${previewCue.distance > 1 ? 's' : ''} ahead`}
            </span>
            <button
              type="button"
              aria-label="Dismiss cue preview"
              onClick={() => {
                clearTimeout(cueTimerRef.current);
                setPreviewCue(null);
              }}
              className="rounded-md p-1 hover:bg-black/15"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
