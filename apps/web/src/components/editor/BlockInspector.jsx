import React from 'react';
import {
  AlignLeft,
  AlignCenter,
  Bold,
  Copy,
  Trash2,
  ArrowUp,
  ArrowDown,
  History,
  Rocket,
  SlidersHorizontal,
  PanelRightClose,
} from 'lucide-react';
import {
  BLOCK_COLOR_PRESETS,
  BLOCK_SIZE_PRESETS,
  BLOCK_TYPE_OPTIONS,
  getBlockTypeOption,
} from './blockSchema';

export default function BlockInspector({
  block,
  blockIndex,
  totalBlocks,
  song,
  show,
  theme = 'dark',
  readOnly,
  publishing,
  onCollapse,
  onChangeType,
  onChangeStyle,
  onDuplicateBlock,
  onMoveBlock,
  onDeleteBlock,
  onOpenHistory,
  onPublishShow,
}) {
  const isDark = theme !== 'light';
  const currentOption = block ? getBlockTypeOption(block.type, block.level) : null;

  return (
    <aside
      aria-label="Block Inspector"
      data-testid="block-inspector"
      className="flex h-full w-full flex-col border-l border-slate-800 bg-slate-950/90 text-slate-100"
    >
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2.5">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-amber-400" />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Inspector
          </h2>
        </div>
        {onCollapse && (
          <button
            type="button"
            onClick={onCollapse}
            title="Collapse inspector"
            className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          >
            <PanelRightClose className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Block Controls */}
      <div className="flex-1 space-y-5 overflow-y-auto p-3.5">
        {!block ? (
          <div className="rounded-xl border border-dashed border-slate-800 p-4 text-center text-xs text-slate-500">
            Select any block in the editor to customize its type, size, color, and alignment.
          </div>
        ) : (
          <>
            {/* Block Type */}
            <div>
              <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Block Type
              </label>
              <select
                disabled={readOnly}
                data-testid="inspector-block-type"
                value={currentOption?.id || 'line'}
                onChange={(e) => {
                  const opt = BLOCK_TYPE_OPTIONS.find((o) => o.id === e.target.value);
                  if (opt) onChangeType?.(block.id, opt, { clearText: false });
                }}
                className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-slate-100 outline-none focus:border-amber-400 disabled:opacity-50"
              >
                {BLOCK_TYPE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Heading Level */}
            {block.type === 'heading' && (
              <div>
                <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Heading Level
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {[1, 2, 3].map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      disabled={readOnly}
                      onClick={() => {
                        const opt = getBlockTypeOption('heading', lvl);
                        onChangeType?.(block.id, opt, { clearText: false });
                      }}
                      className={`rounded-lg border py-1.5 text-xs font-semibold transition-colors ${
                        block.level === lvl
                          ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                          : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
                      } disabled:opacity-50`}
                    >
                      H{lvl}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {block.type !== 'spacer' && (
              <>
                {/* Font Size Presets */}
                <div>
                  <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    Text Size
                  </label>
                  <div className="grid grid-cols-5 gap-1">
                    {BLOCK_SIZE_PRESETS.map((sz) => {
                      const active = (block.style?.size || 'L') === sz;
                      return (
                        <button
                          key={sz}
                          type="button"
                          disabled={readOnly}
                          data-testid={`inspector-size-${sz}`}
                          onClick={() => onChangeStyle?.(block.id, { size: sz })}
                          className={`rounded-lg border py-1.5 text-xs font-semibold transition-colors ${
                            active
                              ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                              : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
                          } disabled:opacity-50`}
                        >
                          {sz}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Bold & Alignment */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Weight
                    </label>
                    <button
                      type="button"
                      disabled={readOnly}
                      data-testid="inspector-bold-toggle"
                      onClick={() =>
                        onChangeStyle?.(block.id, { bold: !block.style?.bold })
                      }
                      className={`flex w-full items-center justify-center gap-1.5 rounded-lg border py-1.5 text-xs font-medium transition-colors ${
                        block.style?.bold
                          ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                          : 'border-slate-800 bg-slate-900 text-slate-300 hover:bg-slate-800'
                      } disabled:opacity-50`}
                    >
                      <Bold className="h-3.5 w-3.5" />
                      <span>Bold</span>
                    </button>
                  </div>

                  <div>
                    <label className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Alignment
                    </label>
                    <div className="grid grid-cols-2 gap-1">
                      <button
                        type="button"
                        disabled={readOnly}
                        title="Align left"
                        data-testid="inspector-align-left"
                        onClick={() => onChangeStyle?.(block.id, { align: 'left' })}
                        className={`flex items-center justify-center rounded-lg border py-1.5 transition-colors ${
                          (block.style?.align || 'left') === 'left'
                            ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                            : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
                        } disabled:opacity-50`}
                      >
                        <AlignLeft className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={readOnly}
                        title="Align center"
                        data-testid="inspector-align-center"
                        onClick={() => onChangeStyle?.(block.id, { align: 'center' })}
                        className={`flex items-center justify-center rounded-lg border py-1.5 transition-colors ${
                          block.style?.align === 'center'
                            ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                            : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
                        } disabled:opacity-50`}
                      >
                        <AlignCenter className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* 8 Color Presets */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      Color Preset
                    </label>
                    <span className="text-[10px] capitalize text-slate-500">
                      {block.style?.color || 'default'} ({isDark ? 'dark' : 'light'})
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {BLOCK_COLOR_PRESETS.map((preset) => {
                      const active = (block.style?.color || 'default') === preset.key;
                      const swatch = isDark ? preset.swatchDark : preset.swatchLight;
                      return (
                        <button
                          key={preset.key}
                          type="button"
                          disabled={readOnly}
                          title={preset.label}
                          data-testid={`inspector-color-${preset.key}`}
                          onClick={() => onChangeStyle?.(block.id, { color: preset.key })}
                          className={`flex flex-col items-center gap-1 rounded-lg border p-1.5 text-[10px] transition-colors ${
                            active
                              ? 'border-amber-400 bg-amber-500/15 text-amber-200'
                              : 'border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                          } disabled:opacity-50`}
                        >
                          <span
                            className="h-4 w-4 rounded-full border border-white/25"
                            style={{ backgroundColor: swatch }}
                          />
                          <span className="truncate">{preset.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            {/* Block Actions */}
            <div className="border-t border-slate-800 pt-4">
              <label className="mb-2 block text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Block Actions
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={readOnly || blockIndex <= 0}
                  onClick={() => onMoveBlock?.(block.id, 'up')}
                  className="flex items-center justify-center gap-1 rounded-lg border border-slate-800 bg-slate-900 py-1.5 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-40"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                  <span>Move Up</span>
                </button>
                <button
                  type="button"
                  disabled={readOnly || blockIndex >= totalBlocks - 1}
                  onClick={() => onMoveBlock?.(block.id, 'down')}
                  className="flex items-center justify-center gap-1 rounded-lg border border-slate-800 bg-slate-900 py-1.5 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-40"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                  <span>Move Down</span>
                </button>
                <button
                  type="button"
                  disabled={readOnly}
                  data-testid="inspector-duplicate-block"
                  onClick={() => onDuplicateBlock?.(block.id)}
                  className="flex items-center justify-center gap-1 rounded-lg border border-slate-800 bg-slate-900 py-1.5 text-xs text-slate-300 hover:bg-slate-800 disabled:opacity-40"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>Duplicate</span>
                </button>
                <button
                  type="button"
                  disabled={readOnly || totalBlocks <= 1}
                  data-testid="inspector-delete-block"
                  onClick={() => onDeleteBlock?.(block.id)}
                  className="flex items-center justify-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 py-1.5 text-xs text-rose-300 hover:bg-rose-500/20 disabled:opacity-40"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete</span>
                </button>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Bottom Song History & Publish Section */}
      <div className="space-y-2 border-t border-slate-800 p-3">
        {song && (
          <button
            type="button"
            data-testid="version-history-button"
            onClick={onOpenHistory}
            className="flex w-full items-center justify-between rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:border-slate-600 hover:bg-slate-800"
          >
            <span className="flex items-center gap-2">
              <History className="h-3.5 w-3.5 text-sky-400" />
              <span>Version History</span>
            </span>
            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
              v{song.version ?? 1}
            </span>
          </button>
        )}

        <button
          type="button"
          disabled={readOnly || publishing}
          data-testid="inspector-publish-button"
          onClick={onPublishShow}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-500 px-3 py-2.5 text-xs font-semibold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Rocket className="h-4 w-4" />
          <span>
            {publishing
              ? 'Publishing...'
              : show?.contentVersion > 0
                ? `Re-Publish Show (v${show.contentVersion})`
                : 'Publish Show'}
          </span>
        </button>
      </div>
    </aside>
  );
}
