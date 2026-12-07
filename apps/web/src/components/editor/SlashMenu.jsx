import React from 'react';
import {
  Heading1,
  Heading2,
  Heading3,
  Tag,
  AlignLeft,
  Bookmark,
  Minus,
} from 'lucide-react';
import { BLOCK_TYPE_OPTIONS } from './blockSchema';

const ICON_MAP = {
  'heading-1': Heading1,
  'heading-2': Heading2,
  'heading-3': Heading3,
  section: Tag,
  line: AlignLeft,
  marker: Bookmark,
  spacer: Minus,
};

export function filterSlashOptions(query = '') {
  const q = query.trim().toLowerCase();
  if (!q) return BLOCK_TYPE_OPTIONS;
  return BLOCK_TYPE_OPTIONS.filter(
    (opt) =>
      opt.label.toLowerCase().includes(q) ||
      opt.shortLabel.toLowerCase().includes(q) ||
      opt.description.toLowerCase().includes(q) ||
      opt.keywords.some((k) => k.toLowerCase().includes(q))
  );
}

export default function SlashMenu({
  query = '',
  activeIndex = 0,
  onSelect,
  onHoverIndex,
  onClose,
}) {
  const options = filterSlashOptions(query);

  return (
    <div
      role="listbox"
      aria-label="Block type commands"
      data-testid="slash-menu"
      className="absolute left-0 top-full z-40 mt-1.5 w-72 rounded-xl border border-slate-700/80 bg-slate-900/95 p-1.5 text-slate-100 shadow-2xl backdrop-blur-md"
      onMouseDown={(e) => e.preventDefault()}
    >
      <div className="flex items-center justify-between px-2.5 py-1 text-[11px] font-medium uppercase tracking-wider text-slate-400">
        <span>Turn into block</span>
        {query ? <span className="text-amber-400">/{query}</span> : <span>↑↓ · Enter</span>}
      </div>

      {options.length === 0 ? (
        <div className="px-3 py-3 text-xs text-slate-400">
          No matching block type. Press Esc to dismiss.
        </div>
      ) : (
        <div className="max-h-64 overflow-y-auto py-0.5">
          {options.map((opt, idx) => {
            const Icon = ICON_MAP[opt.id] || AlignLeft;
            const isActive = idx === activeIndex;
            return (
              <button
                key={opt.id}
                type="button"
                role="option"
                aria-selected={isActive}
                data-testid={`slash-option-${opt.id}`}
                onMouseEnter={() => onHoverIndex?.(idx)}
                onClick={() => onSelect(opt)}
                className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors ${
                  isActive
                    ? 'bg-amber-500/20 text-amber-200 ring-1 ring-amber-400/40'
                    : 'text-slate-200 hover:bg-slate-800/80'
                }`}
              >
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border text-xs ${
                    isActive
                      ? 'border-amber-400/50 bg-amber-500/20 text-amber-300'
                      : 'border-slate-700 bg-slate-800 text-slate-300'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium">{opt.label}</span>
                    <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-400">
                      {opt.shortLabel}
                    </span>
                  </div>
                  <p className="truncate text-xs text-slate-400">{opt.description}</p>
                </div>
              </button>
            );
          })}
        </div>
      )}

      <div className="mt-1 flex items-center justify-between border-t border-slate-800 px-2.5 pt-1.5 pb-0.5 text-[10px] text-slate-500">
        <span>Esc to close</span>
        <button
          type="button"
          onClick={onClose}
          className="text-slate-400 hover:text-slate-200"
        >
          Close
        </button>
      </div>
    </div>
  );
}
