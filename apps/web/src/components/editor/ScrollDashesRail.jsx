import React, { useRef, useState } from 'react';

export default function ScrollDashesRail({
  blocks = [],
  activeBlockId,
  theme = 'dark',
  onSelectBlock,
}) {
  const [expanded, setExpanded] = useState(false);
  const holdTimerRef = useRef(null);
  const isDark = theme !== 'light';

  const navBlocks = blocks.filter((b) => b.type !== 'spacer');
  if (navBlocks.length === 0) return null;

  const handleTouchStart = () => {
    clearTimeout(holdTimerRef.current);
    holdTimerRef.current = setTimeout(() => {
      setExpanded(true);
    }, 200);
  };

  const handleTouchEnd = () => {
    clearTimeout(holdTimerRef.current);
    setTimeout(() => setExpanded(false), 1200);
  };

  return (
    <nav
      aria-label="Scroll dashes navigation"
      data-testid="scroll-dashes-rail"
      onMouseEnter={() => setExpanded(true)}
      onMouseLeave={() => setExpanded(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className={`absolute right-2 top-1/2 z-20 flex -translate-y-1/2 flex-col items-end gap-1.5 rounded-2xl border px-2 py-3 transition-all duration-200 ${
        expanded
          ? isDark
            ? 'max-h-[75vh] w-52 overflow-y-auto border-slate-700/90 bg-slate-900/90 opacity-100 shadow-2xl backdrop-blur-md'
            : 'max-h-[75vh] w-52 overflow-y-auto border-slate-300 bg-white/95 opacity-100 shadow-xl backdrop-blur-md'
          : 'max-h-[70vh] w-9 overflow-hidden border-transparent bg-transparent opacity-55 hover:opacity-100'
      }`}
    >
      {navBlocks.map((block) => {
        const isSectionOrHeading = block.type === 'section' || block.type === 'heading';
        const isActive = block.id === activeBlockId;
        const label =
          block.text?.trim() || (block.type === 'section' ? 'Section' : block.type === 'heading' ? 'Heading' : 'Line');

        return (
          <button
            key={block.id}
            type="button"
            title={label}
            data-testid={`scroll-dash-${block.id}`}
            onClick={() => onSelectBlock?.(block.id)}
            className={`group flex w-full items-center justify-end gap-2 rounded-md py-0.5 text-right transition-colors ${
              expanded ? 'px-1.5 hover:bg-amber-500/10' : 'px-0.5'
            }`}
          >
            {expanded && isSectionOrHeading && (
              <span
                lang="mr"
                className={`truncate text-xs font-semibold ${
                  isActive
                    ? isDark
                      ? 'text-amber-300'
                      : 'text-amber-700'
                    : isDark
                      ? 'text-slate-200'
                      : 'text-slate-800'
                }`}
              >
                {label}
              </span>
            )}
            {expanded && !isSectionOrHeading && isActive && (
              <span
                lang="mr"
                className={`truncate text-[11px] ${
                  isDark ? 'text-amber-200/90' : 'text-amber-700'
                }`}
              >
                {label}
              </span>
            )}
            <span
              className={`block shrink-0 rounded-full transition-all ${
                isSectionOrHeading ? 'h-[3px] w-5' : 'h-[2px] w-2.5'
              } ${
                isActive
                  ? isDark
                    ? 'w-6 bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.75)]'
                    : 'w-6 bg-amber-600'
                  : isSectionOrHeading
                    ? isDark
                      ? 'bg-slate-400 group-hover:bg-slate-200'
                      : 'bg-slate-500 group-hover:bg-slate-800'
                    : isDark
                      ? 'bg-slate-600 group-hover:bg-slate-400'
                      : 'bg-slate-300 group-hover:bg-slate-600'
              }`}
            />
          </button>
        );
      })}
    </nav>
  );
}
