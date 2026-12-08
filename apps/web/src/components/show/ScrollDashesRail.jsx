import { useMemo, useRef, useState } from 'react';
import { Bell } from 'lucide-react';
import {
  getSongBlocks,
  hexToRgba,
  isNavigableBlock,
  resolveBlockHighlightHex,
} from './showStyles';

export function ScrollDashesRail({
  song,
  activeBlockId,
  selectedBlockId,
  theme = 'dark',
  onSelectBlock,
}) {
  const [expanded, setExpanded] = useState(false);
  const holdTimerRef = useRef(null);
  const isLight = theme === 'light';

  const items = useMemo(() => {
    const blocks = getSongBlocks(song);
    return blocks.filter(isNavigableBlock);
  }, [song]);

  const sections = useMemo(
    () => items.filter((b) => b.type === 'section' || b.type === 'heading'),
    [items]
  );

  if (items.length === 0) return null;

  const handleTouchStart = () => {
    clearTimeout(holdTimerRef.current);
    holdTimerRef.current = setTimeout(() => {
      setExpanded(true);
    }, 200);
  };

  const handleTouchEnd = () => {
    clearTimeout(holdTimerRef.current);
    // Keep brief visibility if user tapped a section inside expanded rail;
    // collapse gently after selection or release.
    setTimeout(() => setExpanded(false), 180);
  };

  return (
    <aside
      aria-label="Song section and line rail"
      onMouseEnter={() => setExpanded(true)}
      onMouseLeave={() => setExpanded(false)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchEnd}
      className="absolute right-1.5 sm:right-3 top-3 bottom-3 z-20 flex items-center select-none"
    >
      {/* Expanded section label popover */}
      {expanded && sections.length > 0 && (
        <div
          className={`mr-2 max-h-[70vh] w-48 sm:w-56 overflow-y-auto rounded-2xl border p-2 shadow-2xl backdrop-blur-md transition-opacity ${
            isLight
              ? 'bg-white/95 border-slate-200 text-slate-900'
              : 'bg-zinc-900/95 border-zinc-700/80 text-zinc-100'
          }`}
        >
          <div
            className={`px-2 py-1 text-[10px] font-semibold uppercase tracking-wider ${
              isLight ? 'text-slate-500' : 'text-zinc-400'
            }`}
          >
            Sections
          </div>
          <div className="space-y-1 mt-1">
            {sections.map((sec) => {
              const isCurrent = sec.id === activeBlockId;
              const isSelected = sec.id === selectedBlockId && sec.id !== activeBlockId;
              const secColor = resolveBlockHighlightHex(sec, theme);
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => {
                    onSelectBlock?.(sec);
                    setExpanded(false);
                  }}
                  lang="mr"
                  style={
                    isCurrent
                      ? {
                          backgroundColor: hexToRgba(secColor, 0.22),
                          borderColor: secColor,
                          color: secColor,
                        }
                      : undefined
                  }
                  className={`w-full text-left rounded-xl px-2.5 py-2 text-xs sm:text-sm font-medium flex items-center justify-between gap-1.5 border transition ${
                    isCurrent
                      ? 'font-semibold'
                      : isSelected
                        ? isLight
                          ? 'bg-sky-100 text-sky-900 border-sky-300'
                          : 'bg-sky-500/20 text-sky-200 border-sky-400/40'
                        : isLight
                          ? 'border-transparent hover:bg-slate-100 text-slate-800'
                          : 'border-transparent hover:bg-zinc-800 text-zinc-200'
                  }`}
                >
                  <span className="truncate">
                    {sec.text || (sec.type === 'heading' ? 'Heading' : 'Section')}
                  </span>
                  {sec.cue?.enabled && <Bell className="h-3 w-3 shrink-0 opacity-75" />}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Slim vertical dashes rail */}
      <div
        className={`flex flex-col items-end justify-center gap-[4px] py-2 px-1.5 rounded-full transition-opacity duration-200 max-h-full overflow-y-auto no-scrollbar ${
          expanded
            ? isLight
              ? 'opacity-100 bg-white/80 border border-slate-200 shadow-md'
              : 'opacity-100 bg-zinc-900/80 border border-zinc-700/70 shadow-md'
            : 'opacity-60 hover:opacity-100'
        }`}
      >
        {items.map((block) => {
          const isSection = block.type === 'section' || block.type === 'heading';
          const isActive = block.id === activeBlockId;
          const isSelected = block.id === selectedBlockId && !isActive;
          const hasCue = Boolean(block.cue?.enabled);
          const activeColor = isActive ? resolveBlockHighlightHex(block, theme) : null;

          return (
            <button
              key={block.id}
              type="button"
              onClick={() => onSelectBlock?.(block)}
              title={`${block.text || block.type}${hasCue ? ' (Auto Cue)' : ''}`}
              aria-label={`Jump to ${block.type}: ${block.text || ''}`}
              className="group py-[2px] pl-2 pr-0.5 flex items-center justify-end gap-1 focus:outline-none"
            >
              {hasCue && (
                <span
                  data-testid="rail-cue-dot"
                  className="h-1.5 w-1.5 rounded-full bg-violet-400 shrink-0"
                />
              )}
              <span
                style={
                  isActive && activeColor
                    ? {
                        backgroundColor: activeColor,
                        boxShadow: `0 0 8px ${hexToRgba(activeColor, 0.65)}`,
                      }
                    : undefined
                }
                className={`block rounded-full transition-all duration-150 ${
                  isSection ? 'h-[3px] w-5 sm:w-6' : 'h-[2px] w-2.5 sm:w-3'
                } ${
                  isActive
                    ? 'w-7'
                    : isSelected
                      ? 'bg-sky-400 w-5'
                      : isSection
                        ? isLight
                          ? 'bg-slate-500 group-hover:bg-slate-800'
                          : 'bg-zinc-400 group-hover:bg-zinc-100'
                        : isLight
                          ? 'bg-slate-300 group-hover:bg-slate-600'
                          : 'bg-zinc-600 group-hover:bg-zinc-300'
                }`}
              />
            </button>
          );
        })}
      </div>
    </aside>
  );
}
