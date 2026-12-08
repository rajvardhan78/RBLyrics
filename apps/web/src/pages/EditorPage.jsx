import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  closestCenter,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  arrayMove,
} from '@dnd-kit/sortable';
import {
  ArrowLeft,
  CheckCircle2,
  CloudOff,
  Eye,
  Edit3,
  Loader2,
  Lock,
  Moon,
  PanelLeft,
  PanelRight,
  Plus,
  Redo2,
  Rocket,
  Sun,
  Undo2,
  Users,
  AlertTriangle,
} from 'lucide-react';
import { useShowStore } from '../stores/showStore';
import { useLiveStore } from '../stores/liveStore';
import { useSettingsStore } from '../stores/settingsStore';
import { normalizeNfc } from '../services/auth';
import {
  createBlock,
  getThemeCssVars,
  normalizeBlocks,
  normalizeCue,
} from '../components/editor/blockSchema';
import BlockItem from '../components/editor/BlockItem';
import SongSidebar from '../components/editor/SongSidebar';
import BlockInspector from '../components/editor/BlockInspector';
import ShowPreviewPane from '../components/editor/ShowPreviewPane';
import VersionHistoryDrawer from '../components/editor/VersionHistoryDrawer';
import '../components/editor/editor.css';

const AUTOSAVE_DELAY_MS = 2000;
const MAX_HISTORY = 100;

function cloneDraft(title, blocks) {
  return {
    title,
    blocks: blocks.map((b) => ({
      ...b,
      style: { ...(b.style || {}) },
      cue: b.cue ? { ...b.cue } : null,
    })),
  };
}

export function EditorPage() {
  const { showId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();

  const activeShow = useShowStore((s) => s.activeShow);
  const loading = useShowStore((s) => s.loading);
  const storeError = useShowStore((s) => s.error);
  const fetchShow = useShowStore((s) => s.fetchShow);
  const createSong = useShowStore((s) => s.createSong);
  const reorderSongs = useShowStore((s) => s.reorderSongs);
  const updateSong = useShowStore((s) => s.updateSong);
  const deleteSong = useShowStore((s) => s.deleteSong);
  const fetchSongVersions = useShowStore((s) => s.fetchSongVersions);
  const restoreSongVersion = useShowStore((s) => s.restoreSongVersion);
  const publishShow = useShowStore((s) => s.publishShow);

  const liveShowId = useLiveStore((s) => s.showId);
  const liveStatus = useLiveStore((s) => s.status);

  const theme = useSettingsStore((s) => s.theme);
  const toggleTheme = useSettingsStore((s) => s.toggleTheme);
  const fontFamily = useSettingsStore((s) => s.fontFamily);
  const setFontFamily = useSettingsStore((s) => s.setFontFamily);
  const lyricFontSize = useSettingsStore((s) => s.lyricFontSize);

  const [activeSongId, setActiveSongId] = useState(searchParams.get('songId') || null);
  const [viewMode, setViewMode] = useState('edit'); // 'edit' | 'preview'
  const [leftSidebarOpen, setLeftSidebarOpen] = useState(
    () => typeof window === 'undefined' || window.innerWidth >= 768
  );
  const [inspectorOpen, setInspectorOpen] = useState(
    () => typeof window === 'undefined' || window.innerWidth >= 1024
  );
  const [historyOpen, setHistoryOpen] = useState(false);

  const [draftTitle, setDraftTitle] = useState('');
  const [blocks, setBlocks] = useState([]);
  const [selectedBlockId, setSelectedBlockId] = useState(null);
  const [pendingFocus, setPendingFocus] = useState(null);

  const [localSaveState, setLocalSaveState] = useState('saved'); // 'saved' | 'dirty' | 'saving' | 'error'
  const [saveErrorMsg, setSaveErrorMsg] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [publishMessage, setPublishMessage] = useState('');

  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);

  const historyRef = useRef({ past: [], future: [] });
  const lastTypingSnapshotAtRef = useRef(0);
  const autosaveTimerRef = useRef(null);
  const dirtyRef = useRef(false);
  const loadedSongIdRef = useRef(null);
  const draftRef = useRef({ songId: null, title: '', blocks: [] });

  draftRef.current = { songId: activeSongId, title: draftTitle, blocks };

  const isLiveLocked =
    activeShow?.status === 'live' || (liveShowId === showId && liveStatus === 'live');
  const isOfflineCached = Boolean(activeShow?.isOfflineCached);
  const readOnly = isLiveLocked || isOfflineCached;

  const songs = useMemo(() => {
    const list = activeShow?.songs || [];
    return [...list].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  }, [activeShow?.songs]);

  const activeSong = useMemo(
    () => songs.find((s) => s.id === activeSongId) || null,
    [songs, activeSongId]
  );

  // Load show on mount or showId change
  useEffect(() => {
    if (!showId) return;
    fetchShow(showId).catch(() => {});
  }, [showId, fetchShow]);

  // Select initial song when show loads
  useEffect(() => {
    if (songs.length === 0) {
      setActiveSongId(null);
      return;
    }
    const paramSongId = searchParams.get('songId');
    if (paramSongId && songs.some((s) => s.id === paramSongId)) {
      if (activeSongId !== paramSongId) setActiveSongId(paramSongId);
      return;
    }
    if (!activeSongId || !songs.some((s) => s.id === activeSongId)) {
      setActiveSongId(songs[0].id);
    }
  }, [songs, activeSongId, searchParams]);

  // Sync draft state when switching to a different song
  useEffect(() => {
    if (!activeSong) {
      loadedSongIdRef.current = null;
      setDraftTitle('');
      setBlocks([]);
      setSelectedBlockId(null);
      historyRef.current = { past: [], future: [] };
      setCanUndo(false);
      setCanRedo(false);
      return;
    }

    if (loadedSongIdRef.current === activeSong.id) return;

    loadedSongIdRef.current = activeSong.id;
    const initialBlocks = normalizeBlocks(activeSong.content);
    setDraftTitle(normalizeNfc(activeSong.title || ''));
    setBlocks(initialBlocks);
    setSelectedBlockId(initialBlocks[0]?.id || null);
    dirtyRef.current = false;
    setLocalSaveState('saved');
    setSaveErrorMsg('');
    historyRef.current = { past: [], future: [] };
    lastTypingSnapshotAtRef.current = 0;
    setCanUndo(false);
    setCanRedo(false);
  }, [activeSong]);

  const flushSave = useCallback(async () => {
    clearTimeout(autosaveTimerRef.current);
    const { songId, title, blocks: currentBlocks } = draftRef.current;
    if (!songId || !dirtyRef.current || readOnly) return true;

    const normalizedTitle = normalizeNfc(title.trim() || 'Untitled Song');
    const normalizedBlocks = currentBlocks.map((b) => ({
      ...b,
      text: normalizeNfc(b.text || ''),
      html: typeof b.html === 'string' && b.html.length > 0 ? normalizeNfc(b.html) : null,
      cue: b.type === 'spacer' ? null : normalizeCue(b.cue),
    }));

    setLocalSaveState('saving');
    setSaveErrorMsg('');
    dirtyRef.current = false;
    try {
      await updateSong(songId, {
        title: normalizedTitle,
        content: normalizedBlocks,
      });
      if (!dirtyRef.current) {
        setLocalSaveState('saved');
      }
      return true;
    } catch (err) {
      dirtyRef.current = true;
      setLocalSaveState('error');
      setSaveErrorMsg(err?.message || 'Save failed');
      return false;
    }
  }, [readOnly, updateSong]);

  useEffect(() => {
    return () => {
      clearTimeout(autosaveTimerRef.current);
    };
  }, []);

  const scheduleAutosave = useCallback(() => {
    if (readOnly) return;
    dirtyRef.current = true;
    setLocalSaveState('dirty');
    setSaveErrorMsg('');
    clearTimeout(autosaveTimerRef.current);
    autosaveTimerRef.current = setTimeout(() => {
      flushSave();
    }, AUTOSAVE_DELAY_MS);
  }, [readOnly, flushSave]);

  const applyDraftMutation = useCallback(
    (nextTitle, nextBlocks, { coalesceTyping = false, recordHistory = true } = {}) => {
      if (readOnly) return;

      const prevTitle = draftRef.current.title;
      const prevBlocks = draftRef.current.blocks;

      if (recordHistory) {
        const now = Date.now();
        const shouldPush =
          !coalesceTyping || now - lastTypingSnapshotAtRef.current > 600;
        if (shouldPush) {
          const past = [...historyRef.current.past, cloneDraft(prevTitle, prevBlocks)];
          if (past.length > MAX_HISTORY) past.shift();
          historyRef.current = { past, future: [] };
          lastTypingSnapshotAtRef.current = coalesceTyping ? now : 0;
          setCanUndo(past.length > 0);
          setCanRedo(false);
        } else {
          lastTypingSnapshotAtRef.current = now;
        }
      }

      setDraftTitle(nextTitle);
      setBlocks(nextBlocks);
      scheduleAutosave();
    },
    [readOnly, scheduleAutosave]
  );

  const handleUndo = useCallback(() => {
    if (readOnly) return;
    const { past, future } = historyRef.current;
    if (past.length === 0) return;

    const previous = past[past.length - 1];
    const nextPast = past.slice(0, -1);
    const currentSnapshot = cloneDraft(draftRef.current.title, draftRef.current.blocks);
    const nextFuture = [currentSnapshot, ...future].slice(0, MAX_HISTORY);

    historyRef.current = { past: nextPast, future: nextFuture };
    lastTypingSnapshotAtRef.current = 0;
    setCanUndo(nextPast.length > 0);
    setCanRedo(nextFuture.length > 0);

    setDraftTitle(previous.title);
    setBlocks(previous.blocks);
    if (!previous.blocks.some((b) => b.id === selectedBlockId)) {
      setSelectedBlockId(previous.blocks[0]?.id || null);
    }
    scheduleAutosave();
  }, [readOnly, selectedBlockId, scheduleAutosave]);

  const handleRedo = useCallback(() => {
    if (readOnly) return;
    const { past, future } = historyRef.current;
    if (future.length === 0) return;

    const next = future[0];
    const nextFuture = future.slice(1);
    const currentSnapshot = cloneDraft(draftRef.current.title, draftRef.current.blocks);
    const nextPast = [...past, currentSnapshot].slice(-MAX_HISTORY);

    historyRef.current = { past: nextPast, future: nextFuture };
    lastTypingSnapshotAtRef.current = 0;
    setCanUndo(nextPast.length > 0);
    setCanRedo(nextFuture.length > 0);

    setDraftTitle(next.title);
    setBlocks(next.blocks);
    if (!next.blocks.some((b) => b.id === selectedBlockId)) {
      setSelectedBlockId(next.blocks[0]?.id || null);
    }
    scheduleAutosave();
  }, [readOnly, selectedBlockId, scheduleAutosave]);

  // Global keyboard shortcuts: Ctrl+Z, Ctrl+Shift+Z, Ctrl+Y, Ctrl+S
  useEffect(() => {
    const onKeyDown = (e) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod || e.altKey) return;
      const key = e.key.toLowerCase();

      if (key === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if (key === 'y') {
        e.preventDefault();
        handleRedo();
      } else if (key === 's') {
        e.preventDefault();
        flushSave();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [handleUndo, handleRedo, flushSave]);

  const triggerFocus = useCallback((id, pos = 'end') => {
    setSelectedBlockId(id);
    setPendingFocus({ id, pos, seq: Date.now() + Math.random() });
  }, []);

  const handleSelectSong = async (songId) => {
    if (songId === activeSongId) return;
    await flushSave();
    setActiveSongId(songId);
    setSearchParams({ songId }, { replace: true });
  };

  const handleAddSong = async (title) => {
    await flushSave();
    const initialContent = [
      createBlock('heading', { level: 1, text: title }),
      createBlock('section', { text: 'मुखडा' }),
      createBlock('line', { text: '' }),
    ];
    const created = await createSong(showId, { title, content: initialContent });
    if (created?.id) {
      setActiveSongId(created.id);
      setSearchParams({ songId: created.id }, { replace: true });
    }
  };

  const handleImportBlocksToNewSong = async (title, importedBlocks) => {
    await flushSave();
    const created = await createSong(showId, { title, content: importedBlocks });
    if (created?.id) {
      setActiveSongId(created.id);
      setSearchParams({ songId: created.id }, { replace: true });
    }
  };

  const handleRenameSong = async (songId, newTitle) => {
    if (songId === activeSongId) {
      setDraftTitle(newTitle);
    }
    await updateSong(songId, { title: newTitle });
  };

  const handleDeleteSong = async (songId) => {
    if (songId === activeSongId) {
      clearTimeout(autosaveTimerRef.current);
      dirtyRef.current = false;
    }
    await deleteSong(songId);
  };

  const handleReorderSongs = async (songIds) => {
    await reorderSongs(showId, songIds);
  };

  // Block mutations
  const handleChangeBlockContent = useCallback(
    (blockId, { text, html }) => {
      const nextBlocks = draftRef.current.blocks.map((b) =>
        b.id === blockId ? { ...b, text, html } : b
      );
      applyDraftMutation(draftRef.current.title, nextBlocks, { coalesceTyping: true });
    },
    [applyDraftMutation]
  );

  const handleChangeBlockType = useCallback(
    (blockId, option, { clearText = false } = {}) => {
      const nextBlocks = draftRef.current.blocks.map((b) => {
        if (b.id !== blockId) return b;
        const align = b.style?.align || 'left';
        return {
          ...b,
          type: option.type,
          level: option.type === 'heading' ? option.level : null,
          text: option.type === 'spacer' || clearText ? '' : b.text,
          html: option.type === 'spacer' || clearText ? null : b.html,
          cue: option.type === 'spacer' ? null : b.cue,
          style: {
            ...option.defaultStyle,
            align,
          },
        };
      });
      applyDraftMutation(draftRef.current.title, nextBlocks);
      if (option.type !== 'spacer') {
        triggerFocus(blockId, 'start');
      }
    },
    [applyDraftMutation, triggerFocus]
  );

  const handleChangeBlockStyle = useCallback(
    (blockId, stylePatch) => {
      const nextBlocks = draftRef.current.blocks.map((b) =>
        b.id === blockId ? { ...b, style: { ...b.style, ...stylePatch } } : b
      );
      applyDraftMutation(draftRef.current.title, nextBlocks);
    },
    [applyDraftMutation]
  );

  const handleChangeBlockCue = useCallback(
    (blockId, nextCue) => {
      const nextBlocks = draftRef.current.blocks.map((b) =>
        b.id === blockId
          ? { ...b, cue: b.type === 'spacer' ? null : normalizeCue(nextCue) }
          : b
      );
      applyDraftMutation(draftRef.current.title, nextBlocks);
    },
    [applyDraftMutation]
  );

  const handleInsertBelow = useCallback(
    (afterBlockId, type = 'line', overrides = {}) => {
      const current = draftRef.current.blocks;
      const idx = current.findIndex((b) => b.id === afterBlockId);
      const newBlock = createBlock(type, overrides);
      const next =
        idx >= 0
          ? [...current.slice(0, idx + 1), newBlock, ...current.slice(idx + 1)]
          : [...current, newBlock];
      applyDraftMutation(draftRef.current.title, next);
      triggerFocus(newBlock.id, 'start');
    },
    [applyDraftMutation, triggerFocus]
  );

  const handleEnterSplit = useCallback(
    (blockId, beforeText, afterText) => {
      const current = draftRef.current.blocks;
      const idx = current.findIndex((b) => b.id === blockId);
      if (idx < 0) return;
      const currBlock = current[idx];
      const updatedCurr = {
        ...currBlock,
        text: normalizeNfc(beforeText),
        html: afterText ? null : currBlock.html,
      };
      const newBlock = createBlock('line', {
        text: normalizeNfc(afterText),
        style: { align: currBlock.style?.align || 'left' },
      });
      const next = [
        ...current.slice(0, idx),
        updatedCurr,
        newBlock,
        ...current.slice(idx + 1),
      ];
      applyDraftMutation(draftRef.current.title, next);
      triggerFocus(newBlock.id, 'start');
    },
    [applyDraftMutation, triggerFocus]
  );

  const handleBackspaceAtStart = useCallback(
    (blockId) => {
      const current = draftRef.current.blocks;
      const idx = current.findIndex((b) => b.id === blockId);
      if (idx <= 0) return;

      const prev = current[idx - 1];
      const curr = current[idx];

      if (!curr.text || curr.type === 'spacer') {
        const next = [...current.slice(0, idx), ...current.slice(idx + 1)];
        applyDraftMutation(draftRef.current.title, next);
        triggerFocus(prev.id, 'end');
        return;
      }

      if (prev.type === 'spacer') {
        const next = [...current.slice(0, idx - 1), ...current.slice(idx)];
        applyDraftMutation(draftRef.current.title, next);
        triggerFocus(curr.id, 'start');
        return;
      }

      const prevText = prev.text || '';
      const mergedText = normalizeNfc(prevText + (curr.text || ''));
      const mergedBlock = {
        ...prev,
        text: mergedText,
        html: null,
      };
      const next = [
        ...current.slice(0, idx - 1),
        mergedBlock,
        ...current.slice(idx + 1),
      ];
      applyDraftMutation(draftRef.current.title, next);
      triggerFocus(prev.id, prevText.length);
    },
    [applyDraftMutation, triggerFocus]
  );

  const handlePasteLines = useCallback(
    (blockId, lines, beforeText, afterText) => {
      if (!lines || lines.length === 0) return;
      const current = draftRef.current.blocks;
      const idx = current.findIndex((b) => b.id === blockId);
      if (idx < 0) return;

      const target = current[idx];
      const created = lines.map((lineText, lineIdx) => {
        if (lineIdx === 0) {
          const combined =
            lines.length === 1
              ? normalizeNfc(beforeText + lineText + afterText)
              : normalizeNfc(beforeText + lineText);
          return {
            ...target,
            text: combined,
            html: null,
          };
        }
        const isLast = lineIdx === lines.length - 1;
        const text = isLast ? normalizeNfc(lineText + afterText) : normalizeNfc(lineText);
        return createBlock('line', {
          text,
          style: { align: target.style?.align || 'left' },
        });
      });

      const next = [
        ...current.slice(0, idx),
        ...created,
        ...current.slice(idx + 1),
      ];
      const lastInserted = created[created.length - 1];
      applyDraftMutation(draftRef.current.title, next);
      const focusPos =
        afterText === ''
          ? 'end'
          : normalizeNfc((lines.length === 1 ? beforeText : '') + lines[lines.length - 1]).length;
      triggerFocus(lastInserted.id, focusPos);
    },
    [applyDraftMutation, triggerFocus]
  );

  const handleMoveFocus = useCallback(
    (blockId, direction) => {
      const current = draftRef.current.blocks;
      const idx = current.findIndex((b) => b.id === blockId);
      if (idx < 0) return;
      const step = direction === 'up' ? -1 : 1;
      let targetIdx = idx + step;
      while (
        targetIdx >= 0 &&
        targetIdx < current.length &&
        current[targetIdx].type === 'spacer'
      ) {
        targetIdx += step;
      }
      if (targetIdx >= 0 && targetIdx < current.length) {
        triggerFocus(current[targetIdx].id, direction === 'up' ? 'end' : 'start');
      }
    },
    [triggerFocus]
  );

  const handleDuplicateBlock = useCallback(
    (blockId) => {
      const current = draftRef.current.blocks;
      const idx = current.findIndex((b) => b.id === blockId);
      if (idx < 0) return;
      const source = current[idx];
      const copy = createBlock(source.type, {
        level: source.level,
        text: source.text,
        html: source.html,
        style: { ...source.style },
      });
      const next = [...current.slice(0, idx + 1), copy, ...current.slice(idx + 1)];
      applyDraftMutation(draftRef.current.title, next);
      triggerFocus(copy.id, 'end');
    },
    [applyDraftMutation, triggerFocus]
  );

  const handleMoveBlock = useCallback(
    (blockId, direction) => {
      const current = draftRef.current.blocks;
      const idx = current.findIndex((b) => b.id === blockId);
      if (idx < 0) return;
      const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= current.length) return;
      const next = arrayMove(current, idx, targetIdx);
      applyDraftMutation(draftRef.current.title, next);
    },
    [applyDraftMutation]
  );

  const handleDeleteBlock = useCallback(
    (blockId) => {
      const current = draftRef.current.blocks;
      if (current.length <= 1) {
        const replacement = createBlock('line', { text: '' });
        applyDraftMutation(draftRef.current.title, [replacement]);
        triggerFocus(replacement.id, 'start');
        return;
      }
      const idx = current.findIndex((b) => b.id === blockId);
      if (idx < 0) return;
      const next = [...current.slice(0, idx), ...current.slice(idx + 1)];
      const focusTarget = next[Math.max(0, idx - 1)];
      applyDraftMutation(draftRef.current.title, next);
      if (focusTarget) triggerFocus(focusTarget.id, 'end');
    },
    [applyDraftMutation, triggerFocus]
  );

  const blockSensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleBlockDragEnd = (event) => {
    if (readOnly) return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = blocks.findIndex((b) => b.id === active.id);
    const newIndex = blocks.findIndex((b) => b.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    const next = arrayMove(blocks, oldIndex, newIndex);
    applyDraftMutation(draftRef.current.title, next);
  };

  const handleRestoreVersion = async (songId, versionId) => {
    clearTimeout(autosaveTimerRef.current);
    dirtyRef.current = false;
    const restored = await restoreSongVersion(songId, versionId);
    if (restored) {
      const restoredBlocks = normalizeBlocks(restored.content);
      setDraftTitle(normalizeNfc(restored.title || ''));
      setBlocks(restoredBlocks);
      setSelectedBlockId(restoredBlocks[0]?.id || null);
      setLocalSaveState('saved');
      historyRef.current = { past: [], future: [] };
      setCanUndo(false);
      setCanRedo(false);
    }
  };

  const handlePublishShow = async () => {
    if (readOnly || publishing) return;
    setPublishing(true);
    setPublishMessage('');
    try {
      const ok = await flushSave();
      if (!ok) return;
      const res = await publishShow(showId);
      setPublishMessage(`Published v${res?.contentVersion ?? activeShow?.contentVersion ?? ''}`);
      setTimeout(() => setPublishMessage(''), 4000);
    } catch (err) {
      setPublishMessage(err?.message || 'Publish failed');
    } finally {
      setPublishing(false);
    }
  };

  const selectedBlock = useMemo(
    () => blocks.find((b) => b.id === selectedBlockId) || null,
    [blocks, selectedBlockId]
  );
  const selectedBlockIndex = useMemo(
    () => blocks.findIndex((b) => b.id === selectedBlockId),
    [blocks, selectedBlockId]
  );

  const isDark = theme !== 'light';

  return (
    <div
      data-testid="editor-page"
      style={getThemeCssVars(theme)}
      className="flex h-[calc(100vh-3.5rem)] flex-col overflow-hidden bg-slate-950 text-slate-100"
    >
      {/* Live Edit Lock Banner */}
      {isLiveLocked && (
        <div
          role="alert"
          data-testid="live-edit-lock-banner"
          className="flex shrink-0 items-center justify-center gap-2 border-b border-rose-500/40 bg-rose-950/90 px-4 py-2 text-xs font-medium text-rose-100"
        >
          <Lock className="h-4 w-4 text-rose-400" />
          <span>
            Showtime is currently <strong>LIVE</strong> — editing, reordering, restoring, and publishing are locked.
          </span>
          <Link
            to={`/shows/${showId}/live`}
            className="ml-2 rounded-md bg-rose-500 px-2.5 py-0.5 text-[11px] font-semibold text-white hover:bg-rose-400"
          >
            Go to Show Mode
          </Link>
        </div>
      )}

      {isOfflineCached && !isLiveLocked && (
        <div
          role="status"
          className="flex shrink-0 items-center justify-center gap-2 border-b border-amber-500/40 bg-amber-950/80 px-4 py-1.5 text-xs text-amber-200"
        >
          <CloudOff className="h-4 w-4 text-amber-400" />
          <span>Offline cached snapshot — editing requires a connection to the server.</span>
        </div>
      )}

      {/* Top Editor Toolbar */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-slate-900/90 px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setLeftSidebarOpen((v) => !v)}
            title="Toggle songs sidebar"
            className="rounded-lg border border-slate-800 bg-slate-950 p-1.5 text-slate-300 hover:bg-slate-800"
          >
            <PanelLeft className="h-4 w-4" />
          </button>

          <Link
            to={`/shows/${showId}/lobby`}
            className="flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Lobby</span>
          </Link>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 lang="mr" className="truncate text-sm font-semibold text-slate-100">
                {activeShow?.title || 'Show Editor'}
              </h1>
              {activeShow?.contentVersion > 0 && (
                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                  Published v{activeShow.contentVersion}
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Center Controls: Edit / Preview Toggle + Undo / Redo + Save State */}
        <div className="flex items-center gap-2">
          {/* Undo / Redo */}
          <div className="flex items-center rounded-lg border border-slate-800 bg-slate-950 p-0.5">
            <button
              type="button"
              disabled={readOnly || !canUndo}
              onClick={handleUndo}
              title="Undo (Ctrl+Z)"
              data-testid="undo-button"
              className="rounded-md p-1.5 text-slate-300 hover:bg-slate-800 disabled:opacity-35"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled={readOnly || !canRedo}
              onClick={handleRedo}
              title="Redo (Ctrl+Shift+Z)"
              data-testid="redo-button"
              className="rounded-md p-1.5 text-slate-300 hover:bg-slate-800 disabled:opacity-35"
            >
              <Redo2 className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Autosave status pill */}
          <div
            data-testid="save-status-indicator"
            className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1 text-xs"
          >
            {localSaveState === 'saving' && (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
                <span className="text-amber-300">Saving...</span>
              </>
            )}
            {localSaveState === 'dirty' && (
              <button
                type="button"
                onClick={flushSave}
                className="text-amber-300 hover:underline"
              >
                Unsaved
              </button>
            )}
            {localSaveState === 'saved' && (
              <>
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                <span className="text-slate-300">Saved</span>
              </>
            )}
            {localSaveState === 'error' && (
              <button
                type="button"
                onClick={flushSave}
                title={saveErrorMsg}
                className="flex items-center gap-1 text-rose-400 hover:underline"
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                <span>Retry Save</span>
              </button>
            )}
          </div>

          {/* Edit / Preview Segmented Toggle */}
          <div className="flex items-center rounded-lg border border-slate-800 bg-slate-950 p-0.5">
            <button
              type="button"
              data-testid="mode-edit-button"
              onClick={() => setViewMode('edit')}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                viewMode === 'edit'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Edit3 className="h-3.5 w-3.5" />
              <span>Edit</span>
            </button>
            <button
              type="button"
              data-testid="mode-preview-button"
              onClick={() => setViewMode('preview')}
              className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                viewMode === 'preview'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Preview</span>
            </button>
          </div>
        </div>

        {/* Right Controls: Font toggle, Theme toggle, Publish, Ready Board, Inspector toggle */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setFontFamily(fontFamily === 'noto' ? 'mukta' : 'noto')}
            title="Switch Devanagari font (Noto Sans Devanagari / Mukta)"
            className="hidden rounded-lg border border-slate-800 bg-slate-950 px-2 py-1.5 text-[11px] font-medium text-slate-300 hover:bg-slate-800 md:block"
          >
            {fontFamily === 'noto' ? 'Noto' : 'Mukta'}
          </button>

          <button
            type="button"
            onClick={toggleTheme}
            title={`Switch to ${isDark ? 'Light' : 'Dark'} theme`}
            data-testid="editor-theme-toggle"
            className="rounded-lg border border-slate-800 bg-slate-950 p-1.5 text-slate-300 hover:bg-slate-800"
          >
            {isDark ? <Sun className="h-4 w-4 text-amber-300" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            type="button"
            disabled={readOnly || publishing || songs.length === 0}
            onClick={handlePublishShow}
            data-testid="header-publish-button"
            className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-45"
          >
            <Rocket className="h-3.5 w-3.5" />
            <span>{publishing ? 'Publishing...' : 'Publish'}</span>
          </button>

          <Link
            to={`/shows/${showId}/ready`}
            className="hidden items-center gap-1 rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 sm:flex"
          >
            <Users className="h-3.5 w-3.5 text-sky-400" />
            <span>Ready</span>
          </Link>

          <button
            type="button"
            onClick={() => setInspectorOpen((v) => !v)}
            title="Toggle Inspector"
            className="rounded-lg border border-slate-800 bg-slate-950 p-1.5 text-slate-300 hover:bg-slate-800"
          >
            <PanelRight className="h-4 w-4" />
          </button>
        </div>
      </header>

      {publishMessage && (
        <div className="shrink-0 border-b border-emerald-500/30 bg-emerald-950/70 px-4 py-1.5 text-center text-xs text-emerald-200">
          {publishMessage}
        </div>
      )}

      {storeError && (
        <div className="shrink-0 border-b border-rose-500/30 bg-rose-950/70 px-4 py-1.5 text-center text-xs text-rose-200">
          {storeError}
        </div>
      )}

      {/* Main 3-Pane Workspace */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Left Pane: Song List */}
        {leftSidebarOpen && (
          <div className="absolute inset-y-0 left-0 z-30 w-64 shrink-0 overflow-hidden shadow-2xl md:static md:shadow-none lg:w-68">
            <SongSidebar
              songs={songs}
              activeSongId={activeSongId}
              readOnly={readOnly}
              onSelectSong={handleSelectSong}
              onAddSong={handleAddSong}
              onRenameSong={handleRenameSong}
              onDeleteSong={handleDeleteSong}
              onReorderSongs={handleReorderSongs}
              onImportBlocksToNewSong={handleImportBlocksToNewSong}
            />
          </div>
        )}

        {/* Center Pane: Notion Block Editor OR Show Mode Preview */}
        <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
          {loading && !activeShow ? (
            <div className="flex flex-1 items-center justify-center text-sm text-slate-400">
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Loading show editor...
            </div>
          ) : !activeSong ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
              <p className="text-sm text-slate-400">
                {songs.length === 0
                  ? 'Add a song in the left sidebar to begin writing lyrics.'
                  : 'Select a song from the left sidebar.'}
              </p>
            </div>
          ) : viewMode === 'preview' ? (
            <ShowPreviewPane
              songTitle={draftTitle}
              blocks={blocks}
              activeBlockId={selectedBlockId}
              theme={theme}
              fontFamily={fontFamily}
              baseLyricFontSize={lyricFontSize}
              onSelectBlock={(id) => setSelectedBlockId(id)}
            />
          ) : (
            <div
              className={`sangat-editor-surface flex-1 overflow-y-auto transition-colors ${
                isDark ? 'bg-slate-950 text-slate-100' : 'bg-[#faf8f5] text-slate-900'
              }`}
              onClick={() => setSelectedBlockId(null)}
            >
              <div className="mx-auto max-w-3xl px-4 py-8 sm:px-10">
                {/* Song Title Header */}
                <div className="mb-6 border-b border-slate-800/40 pb-4">
                  <div className="mb-1 flex items-center justify-between text-[11px] uppercase tracking-wider text-slate-500">
                    <span>Song Title (Devanagari / English)</span>
                    <span>v{activeSong.version ?? 1}</span>
                  </div>
                  <input
                    type="text"
                    lang="mr"
                    disabled={readOnly}
                    value={draftTitle}
                    data-testid="editor-song-title-input"
                    onChange={(e) => {
                      applyDraftMutation(e.target.value, draftRef.current.blocks, {
                        coalesceTyping: true,
                      });
                    }}
                    placeholder="Song title..."
                    className={`w-full bg-transparent text-2xl font-bold outline-none sm:text-3xl ${
                      fontFamily === 'mukta' ? 'devanagari-lyrics-mukta' : 'devanagari-lyrics'
                    } ${isDark ? 'text-white placeholder-slate-600' : 'text-slate-900 placeholder-slate-400'}`}
                  />
                </div>

                {/* Draggable Block List */}
                <DndContext
                  sensors={blockSensors}
                  collisionDetection={closestCenter}
                  onDragEnd={handleBlockDragEnd}
                >
                  <SortableContext
                    items={blocks.map((b) => b.id)}
                    strategy={verticalListSortingStrategy}
                  >
                    <div className="space-y-1">
                      {blocks.map((block, index) => (
                        <BlockItem
                          key={block.id}
                          block={block}
                          index={index}
                          isSelected={block.id === selectedBlockId}
                          readOnly={readOnly}
                          theme={theme}
                          fontFamily={fontFamily}
                          pendingFocus={pendingFocus}
                          onFocusConsumed={() => setPendingFocus(null)}
                          onSelect={(id) => setSelectedBlockId(id)}
                          onChangeContent={handleChangeBlockContent}
                          onChangeType={handleChangeBlockType}
                          onInsertBelow={handleInsertBelow}
                          onEnterSplit={handleEnterSplit}
                          onBackspaceAtStart={handleBackspaceAtStart}
                          onPasteLines={handlePasteLines}
                          onMoveFocus={handleMoveFocus}
                          onDeleteBlock={handleDeleteBlock}
                          onChangeCue={handleChangeBlockCue}
                        />
                      ))}
                    </div>
                  </SortableContext>
                </DndContext>

                {/* Quick Add Block Bar */}
                {!readOnly && (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="mt-6 flex flex-wrap items-center gap-2 border-t border-slate-800/40 pt-4 text-xs"
                  >
                    <span className="text-slate-500">Quick add:</span>
                    <button
                      type="button"
                      data-testid="quick-add-line"
                      onClick={() =>
                        handleInsertBelow(blocks[blocks.length - 1]?.id, 'line')
                      }
                      className="flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1 text-slate-200 hover:border-amber-400/50 hover:text-amber-300"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Lyric Line</span>
                    </button>
                    <button
                      type="button"
                      data-testid="quick-add-section"
                      onClick={() =>
                        handleInsertBelow(blocks[blocks.length - 1]?.id, 'section', {
                          text: 'मुखडा',
                        })
                      }
                      className="flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1 text-amber-300 hover:border-amber-400/50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Section (मुखडा)</span>
                    </button>
                    <button
                      type="button"
                      data-testid="quick-add-heading"
                      onClick={() =>
                        handleInsertBelow(blocks[blocks.length - 1]?.id, 'heading', {
                          level: 2,
                        })
                      }
                      className="flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1 text-sky-300 hover:border-sky-400/50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Heading</span>
                    </button>
                    <button
                      type="button"
                      data-testid="quick-add-marker"
                      onClick={() =>
                        handleInsertBelow(blocks[blocks.length - 1]?.id, 'marker', {
                          text: 'इन्स्ट्रुमेंटल',
                        })
                      }
                      className="flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1 text-slate-300 hover:border-slate-500"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Marker</span>
                    </button>
                    <button
                      type="button"
                      data-testid="quick-add-spacer"
                      onClick={() =>
                        handleInsertBelow(blocks[blocks.length - 1]?.id, 'spacer')
                      }
                      className="flex items-center gap-1 rounded-lg border border-slate-700/80 bg-slate-900 px-2.5 py-1 text-slate-400 hover:border-slate-500"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Spacer</span>
                    </button>
                    <span className="ml-auto text-[11px] text-slate-500">
                      <kbd className="rounded bg-slate-800 px-1 py-0.5 text-slate-300">Enter</kbd> new block ·{' '}
                      <kbd className="rounded bg-slate-800 px-1 py-0.5 text-slate-300">Shift+Enter</kbd> new line ·{' '}
                      <kbd className="rounded bg-slate-800 px-1 py-0.5 text-slate-300">/</kbd> commands
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}
        </main>

        {/* Right Pane: Collapsible Block Inspector */}
        {inspectorOpen && (
          <div className="absolute inset-y-0 right-0 z-30 w-72 shrink-0 overflow-hidden shadow-2xl lg:static lg:shadow-none">
            <BlockInspector
              block={selectedBlock}
              blocks={blocks}
              blockIndex={selectedBlockIndex}
              totalBlocks={blocks.length}
              song={activeSong}
              show={activeShow}
              theme={theme}
              readOnly={readOnly}
              publishing={publishing}
              onCollapse={() => setInspectorOpen(false)}
              onSelectBlock={(id) => setSelectedBlockId(id)}
              onChangeType={handleChangeBlockType}
              onChangeStyle={handleChangeBlockStyle}
              onChangeCue={handleChangeBlockCue}
              onDuplicateBlock={handleDuplicateBlock}
              onMoveBlock={handleMoveBlock}
              onDeleteBlock={handleDeleteBlock}
              onOpenHistory={() => setHistoryOpen(true)}
              onPublishShow={handlePublishShow}
            />
          </div>
        )}
      </div>

      {/* Version History Drawer */}
      <VersionHistoryDrawer
        open={historyOpen}
        song={activeSong}
        readOnly={readOnly}
        onClose={() => setHistoryOpen(false)}
        fetchVersions={fetchSongVersions}
        onRestoreVersion={handleRestoreVersion}
      />
    </div>
  );
}

export default EditorPage;
