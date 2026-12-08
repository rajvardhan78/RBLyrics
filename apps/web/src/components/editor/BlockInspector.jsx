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
  Bell,
  X,
} from 'lucide-react';
import {
  BLOCK_COLOR_PRESETS,
  BLOCK_SIZE_PRESETS,
  BLOCK_TYPE_OPTIONS,
  CUE_LEAD_OPTIONS,
  CUE_PRESETS,
  CUE_TTL_OPTIONS,
  getBlockTypeOption,
  getDefaultCueText,
} from './blockSchema';
import { normalizeNfc } from '../../services/auth';

export default function BlockInspector({
  block,
  blocks = [],
  blockIndex,
  totalBlocks,
  song,
  show,
  theme = 'dark',
  readOnly,
  publishing,
  onCollapse,
  onSelectBlock,
  onChangeType,
  onChangeStyle,
  onChangeCue,
  onDuplicateBlock,
  onMoveBlock,
  onDeleteBlock,
  onOpenHistory,
  onPublishShow,
}) {
  const isDark = theme !== 'light';
  const currentOption = block ? getBlockTypeOption(block.type, block.level) : null;
  const queuedBlocks = blocks.filter((b) => b.type !== 'spacer' && b.cue?.enabled);
  const cueEnabled = Boolean(block && block.type !== 'spacer' && block.cue?.enabled);
  const activeCue = block?.cue || {
    enabled: false,
    text: '',
    leadBlocks: 1,
    ttlSeconds: 6,
  };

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
                {/* Auto Cue Sequence Panel */}
                <div className="border-t border-slate-800 pt-4">
                  <div className="mb-2 flex items-center justify-between">
                    <label className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      <Bell className="h-3.5 w-3.5 text-violet-400" />
                      <span>Auto Cue Sequence</span>
                    </label>
                    <button
                      type="button"
                      disabled={readOnly}
                      data-testid="inspector-cue-toggle"
                      onClick={() => {
                        const nextEnabled = !cueEnabled;
                        onChangeCue?.(block.id, {
                          enabled: nextEnabled,
                          text: activeCue.text?.trim()
                            ? activeCue.text
                            : getDefaultCueText(block),
                          leadBlocks: activeCue.leadBlocks ?? 1,
                          ttlSeconds: activeCue.ttlSeconds ?? 6,
                        });
                      }}
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-colors ${
                        cueEnabled
                          ? 'bg-violet-500 text-white'
                          : 'border border-slate-700 bg-slate-900 text-slate-300 hover:border-violet-400/50'
                      } disabled:opacity-50`}
                    >
                      {cueEnabled ? 'Enabled' : 'Add to Cue Sequence'}
                    </button>
                  </div>

                  {cueEnabled && (
                    <div className="space-y-3 rounded-xl border border-violet-500/30 bg-violet-950/20 p-2.5">
                      <div>
                        <div className="mb-1 flex items-center justify-between text-[10px] text-slate-400">
                          <span>Cue Text (max 48 chars)</span>
                          <span>{(activeCue.text || '').length}/48</span>
                        </div>
                        <input
                          type="text"
                          lang="mr"
                          maxLength={48}
                          disabled={readOnly}
                          data-testid="inspector-cue-text"
                          value={activeCue.text || ''}
                          onChange={(e) =>
                            onChangeCue?.(block.id, {
                              ...activeCue,
                              enabled: true,
                              text: normalizeNfc(e.target.value).slice(0, 48),
                            })
                          }
                          placeholder={getDefaultCueText(block) || 'Enter cue text...'}
                          className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1.5 text-xs text-slate-100 outline-none focus:border-violet-400 disabled:opacity-50"
                        />
                        <div className="mt-1.5 flex flex-wrap gap-1">
                          {CUE_PRESETS.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              disabled={readOnly}
                              lang="mr"
                              onClick={() =>
                                onChangeCue?.(block.id, {
                                  ...activeCue,
                                  enabled: true,
                                  text: normalizeNfc(preset),
                                })
                              }
                              className="rounded-md border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] text-slate-200 hover:border-violet-400 hover:text-violet-200 disabled:opacity-50"
                            >
                              {preset}
                            </button>
                          ))}
                          <button
                            type="button"
                            disabled={readOnly}
                            onClick={() =>
                              onChangeCue?.(block.id, {
                                ...activeCue,
                                enabled: true,
                                text: getDefaultCueText(block),
                              })
                            }
                            className="rounded-md border border-violet-500/40 bg-violet-500/15 px-1.5 py-0.5 text-[10px] text-violet-200 hover:bg-violet-500/25 disabled:opacity-50"
                          >
                            Use line text
                          </button>
                        </div>
                      </div>

                      <div>
                        <label className="mb-1 block text-[10px] text-slate-400">
                          Trigger When Near
                        </label>
                        <div className="grid grid-cols-2 gap-1">
                          {CUE_LEAD_OPTIONS.map((opt) => {
                            const selected = (activeCue.leadBlocks ?? 1) === opt.value;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                disabled={readOnly}
                                data-testid={`inspector-cue-lead-${opt.value}`}
                                onClick={() =>
                                  onChangeCue?.(block.id, {
                                    ...activeCue,
                                    enabled: true,
                                    leadBlocks: opt.value,
                                  })
                                }
                                className={`rounded-md border px-2 py-1 text-[10px] font-medium transition-colors ${
                                  selected
                                    ? 'border-violet-400 bg-violet-500/25 text-violet-100'
                                    : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
                                } disabled:opacity-50`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <label className="mb-1 block text-[10px] text-slate-400">
                          Cue Duration
                        </label>
                        <div className="grid grid-cols-4 gap-1">
                          {CUE_TTL_OPTIONS.map((sec) => {
                            const selected = (activeCue.ttlSeconds ?? 6) === sec;
                            return (
                              <button
                                key={sec}
                                type="button"
                                disabled={readOnly}
                                data-testid={`inspector-cue-ttl-${sec}`}
                                onClick={() =>
                                  onChangeCue?.(block.id, {
                                    ...activeCue,
                                    enabled: true,
                                    ttlSeconds: sec,
                                  })
                                }
                                className={`rounded-md border py-1 text-[10px] font-semibold transition-colors ${
                                  selected
                                    ? 'border-violet-400 bg-violet-500/25 text-violet-100'
                                    : 'border-slate-800 bg-slate-900 text-slate-400 hover:text-slate-200'
                                } disabled:opacity-50`}
                              >
                                {sec}s
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}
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

        {/* Song Cue Sequence Overview */}
        <div className="border-t border-slate-800 pt-4" data-testid="song-cue-sequence-list">
          <div className="mb-2 flex items-center justify-between">
            <label className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Song Cue Sequence ({queuedBlocks.length})
            </label>
          </div>
          {queuedBlocks.length === 0 ? (
            <p className="text-[11px] text-slate-500">
              No auto cues queued yet. Select any lyric/section block and enable Auto Cue Sequence.
            </p>
          ) : (
            <div className="space-y-1.5">
              {queuedBlocks.map((qb) => {
                const lead = qb.cue?.leadBlocks ?? 1;
                const displayCue = (qb.cue?.text || '').trim() || getDefaultCueText(qb) || 'Cue';
                const isCurr = qb.id === block?.id;
                return (
                  <div
                    key={qb.id}
                    data-testid={`cue-sequence-item-${qb.id}`}
                    className={`flex items-center justify-between gap-1.5 rounded-lg border px-2 py-1.5 text-xs ${
                      isCurr
                        ? 'border-violet-400/60 bg-violet-500/15 text-violet-100'
                        : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-700'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectBlock?.(qb.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="rounded bg-violet-500/20 px-1 py-0.2 text-[10px] font-semibold text-violet-300">
                          {lead === 0 ? 'here' : `-${lead}`}
                        </span>
                        <span lang="mr" className="truncate font-medium">
                          {displayCue}
                        </span>
                      </div>
                      <p lang="mr" className="truncate text-[10px] text-slate-500">
                        Target: {qb.text || qb.type}
                      </p>
                    </button>
                    {!readOnly && (
                      <button
                        type="button"
                        title="Remove from Cue Sequence"
                        onClick={() =>
                          onChangeCue?.(qb.id, { ...qb.cue, enabled: false })
                        }
                        className="rounded p-1 text-slate-500 hover:bg-slate-800 hover:text-rose-300"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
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
