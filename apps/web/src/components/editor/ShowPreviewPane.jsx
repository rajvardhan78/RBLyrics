import React, { useEffect, useRef } from 'react';
import {
  getBlockColorHex,
  getPreviewFontSizePx,
  getThemeCssVars,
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
  const isDark = theme !== 'light';

  const resolvedActiveId =
    activeBlockId && blocks.some((b) => b.id === activeBlockId)
      ? activeBlockId
      : blocks.find((b) => b.type !== 'spacer')?.id || blocks[0]?.id;

  const activeIndex = blocks.findIndex((b) => b.id === resolvedActiveId);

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
                lang="mr"
                className={`cursor-pointer rounded-2xl px-4 py-2 whitespace-pre-line [&_p]:m-0 transition-all duration-300 ${
                  fontFamily === 'mukta' ? 'devanagari-lyrics-mukta' : 'devanagari-lyrics'
                } ${block.style?.align === 'center' ? 'text-center' : 'text-left'} ${
                  isActive
                    ? isDark
                      ? 'bg-amber-500/12 ring-1 ring-amber-400/50 shadow-[0_0_24px_rgba(251,191,36,0.08)]'
                      : 'bg-amber-500/15 ring-1 ring-amber-600/40'
                    : isPast
                      ? 'opacity-50 hover:opacity-75'
                      : 'opacity-100 hover:opacity-90'
                }`}
                style={{
                  fontSize: `${fontSize}px`,
                  fontWeight: block.style?.bold ? 700 : 400,
                  color: colorHex,
                  lineHeight: 1.75,
                  letterSpacing: 'normal',
                }}
              >
                {block.type === 'section' && (
                  <span
                    className={`inline-block rounded-lg px-3 py-0.5 text-[0.75em] uppercase tracking-wider ${
                      isDark ? 'bg-amber-500/20' : 'bg-amber-200/70'
                    }`}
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
    </div>
  );
}
