import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import TextStyle from '@tiptap/extension-text-style';
import Color from '@tiptap/extension-color';
import Placeholder from '@tiptap/extension-placeholder';
import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  GripVertical,
  Plus,
  ChevronDown,
  Bold as BoldIcon,
  Trash2,
  Bell,
} from 'lucide-react';
import {
  BLOCK_COLOR_PRESETS,
  BLOCK_TYPE_OPTIONS,
  EDITOR_SIZE_PX,
  escapeHtml,
  getBlockColorHex,
  getBlockTypeOption,
  getDefaultCueText,
  splitStanzas,
} from './blockSchema';
import SlashMenu, { filterSlashOptions } from './SlashMenu';

function hasInlineFormatting(html) {
  if (!html) return false;
  return /<(strong|b|em|i|span)\b/i.test(html);
}

function buildEditorHtml(block) {
  if (block.type === 'spacer') return '';
  if (block.html && block.html.trim()) return block.html;
  if (block.text) {
    const htmlLines = escapeHtml(block.text).split('\n').join('<br>');
    return `<p>${htmlLines}</p>`;
  }
  return '';
}

export default function BlockItem({
  block,
  isSelected,
  readOnly,
  theme = 'dark',
  fontFamily = 'noto',
  pendingFocus,
  onFocusConsumed,
  onSelect,
  onChangeContent,
  onChangeType,
  onInsertBelow,
  onEnterSplit,
  onBackspaceAtStart,
  onPasteLines,
  onMoveFocus,
  onDeleteBlock,
  onChangeCue,
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: block.id, disabled: readOnly });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const typeOption = getBlockTypeOption(block.type, block.level);
  const [slashState, setSlashState] = useState({ open: false, query: '', activeIndex: 0 });
  const [typeDropdownOpen, setTypeDropdownOpen] = useState(false);
  const [hasSelection, setHasSelection] = useState(false);

  const isComposingRef = useRef(false);
  const slashRef = useRef(slashState);
  slashRef.current = slashState;

  const callbacksRef = useRef({});
  callbacksRef.current = {
    block,
    readOnly,
    onSelect,
    onChangeContent,
    onChangeType,
    onEnterSplit,
    onBackspaceAtStart,
    onPasteLines,
    onMoveFocus,
  };

  const lastSyncedRef = useRef({
    text: block.text,
    html: block.html || null,
  });

  const isDark = theme !== 'light';
  const blockColorHex = getBlockColorHex(block.style?.color || 'default', theme);
  const fontSizePx = EDITOR_SIZE_PX[block.style?.size || 'L'] || 22;

  const extensions = useMemo(
    () => [
      StarterKit.configure({
        heading: false,
        bulletList: false,
        orderedList: false,
        blockquote: false,
        codeBlock: false,
        horizontalRule: false,
        hardBreak: { keepMarks: true },
        history: false,
        dropcursor: false,
        gapcursor: false,
      }),
      TextStyle,
      Color,
      Placeholder.configure({
        placeholder: typeOption.placeholder,
        emptyEditorClass: 'is-editor-empty',
      }),
    ],
    [typeOption.placeholder]
  );

  const editor = useEditor(
    {
      extensions,
      content: buildEditorHtml(block),
      editable: !readOnly && block.type !== 'spacer',
      editorProps: {
        attributes: {
          lang: 'mr',
          spellcheck: 'false',
          class: 'outline-none w-full min-h-[1.75em] devanagari-lyrics focus:outline-none',
        },
        handleDOMEvents: {
          compositionstart: () => {
            isComposingRef.current = true;
            return false;
          },
          compositionend: () => {
            isComposingRef.current = false;
            return false;
          },
          focus: () => {
            callbacksRef.current.onSelect?.(callbacksRef.current.block.id);
            return false;
          },
        },
        handlePaste: (view, event) => {
          if (callbacksRef.current.readOnly) return true;
          const plain = event.clipboardData?.getData('text/plain');
          if (!plain) return false;

          const normalized = plain.normalize('NFC').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
          if (!normalized.includes('\n')) {
            return false;
          }

          event.preventDefault();
          const stanzas = splitStanzas(normalized);
          if (stanzas.length === 0) return true;

          const { state } = view;
          const { from, to } = state.selection;
          const contentEnd = Math.max(1, state.doc.content.size - 1);
          const beforeText = state.doc.textBetween(1, Math.max(1, from), '\n', '\n');
          const afterText = state.doc.textBetween(Math.min(to, contentEnd), contentEnd, '\n', '\n');

          callbacksRef.current.onPasteLines?.(
            callbacksRef.current.block.id,
            stanzas,
            beforeText,
            afterText
          );
          return true;
        },
        handleKeyDown: (view, event) => {
          if (event.isComposing || isComposingRef.current) return false;
          if (callbacksRef.current.readOnly) return false;

          const s = slashRef.current;
          if (s.open) {
            const opts = filterSlashOptions(s.query);
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              setSlashState((prev) => ({
                ...prev,
                activeIndex: opts.length > 0 ? (prev.activeIndex + 1) % opts.length : 0,
              }));
              return true;
            }
            if (event.key === 'ArrowUp') {
              event.preventDefault();
              setSlashState((prev) => ({
                ...prev,
                activeIndex:
                  opts.length > 0 ? (prev.activeIndex - 1 + opts.length) % opts.length : 0,
              }));
              return true;
            }
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault();
              const chosen = opts[s.activeIndex] || opts[0];
              if (chosen) {
                view.dispatch(view.state.tr.delete(0, view.state.doc.content.size));
                lastSyncedRef.current = { text: '', html: null };
                setSlashState({ open: false, query: '', activeIndex: 0 });
                callbacksRef.current.onChangeType?.(callbacksRef.current.block.id, chosen, {
                  clearText: true,
                });
              }
              return true;
            }
            if (event.key === 'Escape') {
              event.preventDefault();
              setSlashState({ open: false, query: '', activeIndex: 0 });
              return true;
            }
          }

          if (event.key === 'Enter' && !event.shiftKey) {
            event.preventDefault();
            const { state } = view;
            const { from, to } = state.selection;
            const contentEnd = Math.max(1, state.doc.content.size - 1);
            const beforeText = state.doc.textBetween(1, Math.max(1, from), '\n', '\n');
            const afterText = state.doc.textBetween(Math.min(to, contentEnd), contentEnd, '\n', '\n');

            callbacksRef.current.onEnterSplit?.(
              callbacksRef.current.block.id,
              beforeText,
              afterText
            );
            return true;
          }

          if (event.key === 'Backspace') {
            const { state } = view;
            const { selection } = state;
            if (selection.empty && selection.$from.parentOffset === 0) {
              event.preventDefault();
              callbacksRef.current.onBackspaceAtStart?.(callbacksRef.current.block.id);
              return true;
            }
          }

          if (event.key === 'ArrowUp' && !event.shiftKey && !event.altKey) {
            const { selection } = view.state;
            if (selection.empty && selection.$from.parentOffset === 0) {
              event.preventDefault();
              callbacksRef.current.onMoveFocus?.(callbacksRef.current.block.id, 'up');
              return true;
            }
          }

          if (event.key === 'ArrowDown' && !event.shiftKey && !event.altKey) {
            const { selection } = view.state;
            if (
              selection.empty &&
              selection.$from.parentOffset === selection.$from.parent.content.size
            ) {
              event.preventDefault();
              callbacksRef.current.onMoveFocus?.(callbacksRef.current.block.id, 'down');
              return true;
            }
          }

          return false;
        },
      },
      onUpdate: ({ editor: ed }) => {
        if (isComposingRef.current) return;
        const text = ed.getText({ blockSeparator: '\n' }).normalize('NFC');
        const rawHtml = ed.getHTML();
        const html = hasInlineFormatting(rawHtml) ? rawHtml.normalize('NFC') : null;

        lastSyncedRef.current = { text, html };

        if (!callbacksRef.current.readOnly && text.startsWith('/') && !text.includes('\n') && text.length <= 24) {
          const query = text.slice(1);
          setSlashState((prev) => ({
            open: true,
            query,
            activeIndex: prev.open ? Math.min(prev.activeIndex, Math.max(0, filterSlashOptions(query).length - 1)) : 0,
          }));
        } else if (slashRef.current.open) {
          setSlashState({ open: false, query: '', activeIndex: 0 });
        }

        callbacksRef.current.onChangeContent?.(callbacksRef.current.block.id, { text, html });
      },
      onSelectionUpdate: ({ editor: ed }) => {
        const { empty } = ed.state.selection;
        setHasSelection(!empty && !callbacksRef.current.readOnly);
      },
      onBlur: () => {
        setTimeout(() => {
          setHasSelection(false);
        }, 150);
      },
    },
    [block.id]
  );

  // Sync editable state
  useEffect(() => {
    if (editor && !editor.isDestroyed) {
      editor.setEditable(!readOnly && block.type !== 'spacer');
    }
  }, [editor, readOnly, block.type]);

  // Sync external updates (undo/redo, version restore, backspace merge, paste split)
  useEffect(() => {
    if (!editor || editor.isDestroyed || block.type === 'spacer') return;
    if (isComposingRef.current) return;

    const targetHtml = block.html || null;
    const targetText = block.text || '';
    if (
      lastSyncedRef.current.text === targetText &&
      lastSyncedRef.current.html === targetHtml
    ) {
      return;
    }

    lastSyncedRef.current = { text: targetText, html: targetHtml };
    editor.commands.setContent(buildEditorHtml(block), false);
  }, [editor, block.text, block.html, block.type]);

  // Handle programmatic focus requests
  useEffect(() => {
    if (!pendingFocus || pendingFocus.id !== block.id) return;
    if (block.type === 'spacer') {
      onFocusConsumed?.();
      return;
    }
    if (!editor || editor.isDestroyed) return;

    requestAnimationFrame(() => {
      if (editor.isDestroyed) return;
      if (pendingFocus.pos === 'start') {
        editor.commands.focus('start');
      } else if (pendingFocus.pos === 'end') {
        editor.commands.focus('end');
      } else if (typeof pendingFocus.pos === 'number') {
        const docSize = editor.state.doc.content.size;
        const pos = Math.max(1, Math.min(docSize, pendingFocus.pos + 1));
        editor.commands.focus(pos);
      } else {
        editor.commands.focus('end');
      }
      onFocusConsumed?.();
    });
  }, [pendingFocus, block.id, block.type, editor, onFocusConsumed]);

  const handleSelectSlashOption = (option) => {
    if (editor && !editor.isDestroyed) {
      editor.commands.clearContent(false);
      lastSyncedRef.current = { text: '', html: null };
    }
    setSlashState({ open: false, query: '', activeIndex: 0 });
    onChangeType?.(block.id, option, { clearText: true });
  };

  const applyInlineBold = () => {
    if (!editor) return;
    editor.chain().focus().toggleBold().run();
  };

  const applyInlineColor = (colorKey) => {
    if (!editor) return;
    if (colorKey === 'default') {
      editor.chain().focus().unsetColor().run();
      return;
    }
    editor.chain().focus().setColor(`var(--sangat-color-${colorKey})`).run();
  };

  const cueEnabled = Boolean(block.cue?.enabled && block.type !== 'spacer');
  const cueLead = block.cue?.leadBlocks ?? 1;
  const cueLabel = (block.cue?.text || '').trim() || getDefaultCueText(block);

  const handleToggleBlockCue = (e) => {
    e.stopPropagation();
    if (readOnly || block.type === 'spacer') return;
    if (cueEnabled) {
      onChangeCue?.(block.id, { ...block.cue, enabled: false });
    } else {
      onChangeCue?.(block.id, {
        enabled: true,
        text: block.cue?.text?.trim() ? block.cue.text : getDefaultCueText(block),
        leadBlocks: block.cue?.leadBlocks ?? 1,
        ttlSeconds: block.cue?.ttlSeconds ?? 6,
      });
    }
    onSelect?.(block.id);
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      data-testid={`editor-block-${block.id}`}
      data-block-type={block.type}
      onClick={(e) => {
        e.stopPropagation();
        onSelect?.(block.id);
      }}
      className={`group relative flex items-start gap-1.5 rounded-xl px-2 py-1.5 transition-colors ${
        isDragging ? 'z-30 opacity-60 ring-2 ring-amber-400/60' : ''
      } ${
        isSelected
          ? isDark
            ? 'bg-slate-800/70 ring-1 ring-amber-400/40'
            : 'bg-amber-50/70 ring-1 ring-amber-500/40'
          : isDark
            ? 'hover:bg-slate-800/35'
            : 'hover:bg-slate-100/80'
      }`}
    >
      {/* Left Notion-style Gutter: + add, ⋮⋮ drag handle, and block type pill */}
      <div
        className={`flex shrink-0 items-center gap-0.5 pt-1 transition-opacity ${
          isSelected ? 'opacity-100' : 'opacity-40 group-hover:opacity-100'
        }`}
      >
        {!readOnly && (
          <>
            <button
              type="button"
              title="Add block below"
              aria-label="Add block below"
              onClick={(e) => {
                e.stopPropagation();
                onInsertBelow?.(block.id);
              }}
              className={`flex h-6 w-6 items-center justify-center rounded-md transition-colors ${
                isDark
                  ? 'text-slate-400 hover:bg-slate-700 hover:text-amber-300'
                  : 'text-slate-500 hover:bg-slate-200 hover:text-amber-700'
              }`}
            >
              <Plus className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              title="Drag to reorder"
              aria-label="Drag to reorder block"
              {...attributes}
              {...listeners}
              className={`flex h-6 w-5 cursor-grab items-center justify-center rounded-md active:cursor-grabbing ${
                isDark
                  ? 'text-slate-500 hover:bg-slate-700 hover:text-slate-200'
                  : 'text-slate-400 hover:bg-slate-200 hover:text-slate-700'
              }`}
            >
              <GripVertical className="h-3.5 w-3.5" />
            </button>

            {block.type !== 'spacer' && (
              <button
                type="button"
                title={cueEnabled ? 'Remove from Auto Cue Sequence' : 'Add to Auto Cue Sequence'}
                aria-label={cueEnabled ? 'Remove from Auto Cue Sequence' : 'Add to Auto Cue Sequence'}
                data-testid={`block-cue-toggle-${block.id}`}
                onClick={handleToggleBlockCue}
                className={`flex h-6 w-6 items-center justify-center rounded-md transition-colors ${
                  cueEnabled
                    ? isDark
                      ? 'bg-violet-500/25 text-violet-300 ring-1 ring-violet-400/40'
                      : 'bg-violet-100 text-violet-700 ring-1 ring-violet-400/50'
                    : isDark
                      ? 'text-slate-500 hover:bg-slate-700 hover:text-violet-300'
                      : 'text-slate-400 hover:bg-slate-200 hover:text-violet-700'
                }`}
              >
                <Bell className="h-3.5 w-3.5" />
              </button>
            )}
          </>
        )}

        {/* Block type dropdown badge */}
        <div className="relative">
          <button
            type="button"
            disabled={readOnly}
            onClick={(e) => {
              e.stopPropagation();
              if (!readOnly) setTypeDropdownOpen((v) => !v);
            }}
            title={`Block type: ${typeOption.label}`}
            className={`flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[10px] font-semibold tracking-wider uppercase transition-colors ${
              block.type === 'section'
                ? isDark
                  ? 'bg-amber-500/20 text-amber-300'
                  : 'bg-amber-100 text-amber-800'
                : block.type === 'marker'
                  ? isDark
                    ? 'bg-slate-700/70 text-slate-300'
                    : 'bg-slate-200 text-slate-700'
                  : block.type === 'heading'
                    ? isDark
                      ? 'bg-sky-500/20 text-sky-300'
                      : 'bg-sky-100 text-sky-800'
                    : isDark
                      ? 'bg-slate-800 text-slate-400 hover:text-slate-200'
                      : 'bg-slate-200/70 text-slate-600 hover:text-slate-900'
            } ${readOnly ? 'cursor-default' : 'cursor-pointer'}`}
          >
            <span>{typeOption.shortLabel}</span>
            {!readOnly && <ChevronDown className="h-2.5 w-2.5 opacity-70" />}
          </button>

          {typeDropdownOpen && !readOnly && (
            <div
              onMouseLeave={() => setTypeDropdownOpen(false)}
              className="absolute left-0 top-full z-40 mt-1 w-44 rounded-lg border border-slate-700 bg-slate-900 p-1 text-slate-100 shadow-xl"
            >
              {BLOCK_TYPE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setTypeDropdownOpen(false);
                    onChangeType?.(block.id, opt, { clearText: false });
                  }}
                  className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-xs ${
                    opt.id === typeOption.id
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'hover:bg-slate-800'
                  }`}
                >
                  <span>{opt.label}</span>
                  <span className="text-[10px] text-slate-400">{opt.shortLabel}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Block Content Area */}
      <div className="relative min-w-0 flex-1">
        {/* Inline Selection Toolbar (Bold + 8 Color Swatches) */}
        {hasSelection && !readOnly && block.type !== 'spacer' && (
          <div
            onMouseDown={(e) => e.preventDefault()}
            data-testid="inline-format-toolbar"
            className="absolute -top-11 left-0 z-40 flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900/95 px-2 py-1.5 shadow-xl backdrop-blur"
          >
            <button
              type="button"
              onClick={applyInlineBold}
              title="Toggle bold on selected text"
              className={`flex h-6 w-6 items-center justify-center rounded transition-colors ${
                editor?.isActive('bold')
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-200 hover:bg-slate-800'
              }`}
            >
              <BoldIcon className="h-3.5 w-3.5" />
            </button>
            <div className="h-4 w-px bg-slate-700" />
            <div className="flex items-center gap-1">
              {BLOCK_COLOR_PRESETS.map((preset) => (
                <button
                  key={preset.key}
                  type="button"
                  title={`Text color: ${preset.label}`}
                  onClick={() => applyInlineColor(preset.key)}
                  className="h-4 w-4 rounded-full border border-white/30 transition-transform hover:scale-125"
                  style={{
                    backgroundColor: isDark ? preset.swatchDark : preset.swatchLight,
                  }}
                />
              ))}
            </div>
          </div>
        )}

        {block.type === 'spacer' ? (
          <div
            tabIndex={readOnly ? -1 : 0}
            onKeyDown={(e) => {
              if (readOnly) return;
              if (e.key === 'Backspace' || e.key === 'Delete') {
                e.preventDefault();
                onDeleteBlock?.(block.id);
              } else if (e.key === 'Enter') {
                e.preventDefault();
                onInsertBelow?.(block.id);
              }
            }}
            className="flex h-9 w-full items-center gap-3 px-1 outline-none"
          >
            <div
              className={`h-px flex-1 border-t border-dashed ${
                isDark ? 'border-slate-700' : 'border-slate-300'
              }`}
            />
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] uppercase tracking-wider ${
                isDark ? 'bg-slate-800 text-slate-400' : 'bg-slate-200 text-slate-600'
              }`}
            >
              Spacer
            </span>
            <div
              className={`h-px flex-1 border-t border-dashed ${
                isDark ? 'border-slate-700' : 'border-slate-300'
              }`}
            />
            {!readOnly && (
              <button
                type="button"
                title="Remove spacer"
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteBlock?.(block.id);
                }}
                className="opacity-0 transition-opacity group-hover:opacity-100 text-slate-400 hover:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        ) : (
          <div
            lang="mr"
            className={`w-full ${
              fontFamily === 'mukta' ? 'devanagari-lyrics-mukta' : 'devanagari-lyrics'
            } ${block.style?.align === 'center' ? 'text-center' : 'text-left'} ${
              block.type === 'section'
                ? `inline-block rounded-md px-2.5 py-0.5 ${
                    isDark ? 'bg-amber-500/15' : 'bg-amber-100/80'
                  }`
                : ''
            } ${block.type === 'marker' ? 'italic opacity-70' : ''}`}
            style={{
              fontSize: `${fontSizePx}px`,
              fontWeight: block.style?.bold ? 700 : 400,
              color: blockColorHex,
              lineHeight: 1.75,
              letterSpacing: 'normal',
            }}
          >
            <EditorContent editor={editor} />
          </div>
        )}

        {cueEnabled && (
          <div
            data-testid={`block-cue-badge-${block.id}`}
            className={`mt-1 inline-flex max-w-full items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium ${
              isDark
                ? 'border-violet-400/35 bg-violet-500/15 text-violet-200'
                : 'border-violet-300 bg-violet-100 text-violet-800'
            }`}
          >
            <Bell className="h-3 w-3 shrink-0 text-violet-400" />
            <span className="shrink-0 font-semibold">
              Cue ({cueLead === 0 ? 'here' : `-${cueLead}`})
            </span>
            {cueLabel && (
              <span lang="mr" className="truncate opacity-85">
                : {cueLabel}
              </span>
            )}
          </div>
        )}

        {/* Slash Command Menu */}
        {slashState.open && !readOnly && (
          <SlashMenu
            query={slashState.query}
            activeIndex={slashState.activeIndex}
            onHoverIndex={(idx) => setSlashState((prev) => ({ ...prev, activeIndex: idx }))}
            onSelect={handleSelectSlashOption}
            onClose={() => setSlashState({ open: false, query: '', activeIndex: 0 })}
          />
        )}
      </div>
    </div>
  );
}
