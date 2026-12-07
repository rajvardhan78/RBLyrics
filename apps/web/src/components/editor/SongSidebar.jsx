import React, { useRef, useState } from 'react';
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
  useSortable,
  verticalListSortingStrategy,
  arrayMove,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  GripVertical,
  Plus,
  Pencil,
  Trash2,
  Check,
  X,
  Music2,
  Upload,
} from 'lucide-react';
import mammoth from 'mammoth';
import { normalizeNfc } from '../../services/auth';
import { splitLinesToBlocks } from './blockSchema';

function SortableSongItem({
  song,
  index,
  isActive,
  readOnly,
  onSelect,
  onRename,
  onDelete,
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: song.id, disabled: readOnly });

  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(song.title);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  const commitRename = async () => {
    const trimmed = normalizeNfc(draftTitle.trim());
    setEditing(false);
    if (!trimmed || trimmed === song.title) {
      setDraftTitle(song.title);
      return;
    }
    await onRename(song.id, trimmed);
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      data-testid={`song-list-item-${song.id}`}
      onClick={() => {
        if (!editing) onSelect(song.id);
      }}
      className={`group flex items-center gap-1.5 rounded-xl border px-2 py-2 text-sm transition-colors cursor-pointer ${
        isDragging ? 'z-30 opacity-60 ring-2 ring-amber-400' : ''
      } ${
        isActive
          ? 'border-amber-500/50 bg-amber-500/15 text-amber-100'
          : 'border-transparent bg-slate-900/40 text-slate-300 hover:border-slate-700/70 hover:bg-slate-800/70'
      }`}
    >
      {!readOnly && (
        <button
          type="button"
          title="Drag to reorder song"
          aria-label={`Reorder ${song.title}`}
          {...attributes}
          {...listeners}
          onClick={(e) => e.stopPropagation()}
          className="cursor-grab text-slate-500 hover:text-slate-300 active:cursor-grabbing"
        >
          <GripVertical className="h-4 w-4" />
        </button>
      )}

      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-slate-800 text-[11px] font-semibold text-slate-400">
        {index + 1}
      </span>

      <div className="min-w-0 flex-1">
        {editing ? (
          <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
            <input
              type="text"
              autoFocus
              lang="mr"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitRename();
                if (e.key === 'Escape') {
                  setDraftTitle(song.title);
                  setEditing(false);
                }
              }}
              className="w-full rounded border border-amber-400/50 bg-slate-950 px-1.5 py-0.5 text-xs text-slate-100 outline-none"
            />
            <button
              type="button"
              onClick={commitRename}
              className="text-emerald-400 hover:text-emerald-300"
              title="Save name"
            >
              <Check className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setDraftTitle(song.title);
                setEditing(false);
              }}
              className="text-slate-400 hover:text-slate-200"
              title="Cancel"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-1">
            <span lang="mr" className="truncate font-medium">
              {song.title}
            </span>
            <span className="shrink-0 text-[10px] text-slate-500">v{song.version ?? 1}</span>
          </div>
        )}
      </div>

      {!readOnly && !editing && (
        <div
          className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-hover:opacity-100"
          onClick={(e) => e.stopPropagation()}
        >
          {confirmDelete ? (
            <>
              <button
                type="button"
                title="Confirm delete song"
                onClick={() => {
                  setConfirmDelete(false);
                  onDelete(song.id);
                }}
                className="rounded bg-rose-600 px-1.5 py-0.5 text-[10px] font-semibold text-white hover:bg-rose-500"
              >
                Delete
              </button>
              <button
                type="button"
                title="Cancel delete"
                onClick={() => setConfirmDelete(false)}
                className="rounded px-1 py-0.5 text-[10px] text-slate-400 hover:text-slate-200"
              >
                No
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                title="Rename song"
                aria-label={`Rename ${song.title}`}
                onClick={() => {
                  setDraftTitle(song.title);
                  setEditing(true);
                }}
                className="rounded p-1 text-slate-400 hover:bg-slate-700 hover:text-slate-100"
              >
                <Pencil className="h-3 w-3" />
              </button>
              <button
                type="button"
                title="Delete song"
                aria-label={`Delete ${song.title}`}
                onClick={() => setConfirmDelete(true)}
                className="rounded p-1 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300"
              >
                <Trash2 className="h-3 w-3" />
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default function SongSidebar({
  songs = [],
  activeSongId,
  readOnly,
  onSelectSong,
  onAddSong,
  onRenameSong,
  onDeleteSong,
  onReorderSongs,
  onImportBlocksToNewSong,
}) {
  const [newTitle, setNewTitle] = useState('');
  const [adding, setAdding] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState('');
  const fileInputRef = useRef(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleAdd = async (e) => {
    e.preventDefault();
    const title = normalizeNfc(newTitle.trim());
    if (!title || readOnly || adding) return;
    setAdding(true);
    try {
      await onAddSong(title);
      setNewTitle('');
    } finally {
      setAdding(false);
    }
  };

  const handleDragEnd = (event) => {
    if (readOnly) return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = songs.findIndex((s) => s.id === active.id);
    const newIndex = songs.findIndex((s) => s.id === over.id);
    if (oldIndex < 0 || newIndex < 0) return;
    const reordered = arrayMove(songs, oldIndex, newIndex);
    onReorderSongs(reordered.map((s) => s.id));
  };

  const handleFileImport = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || readOnly) return;

    setImporting(true);
    setImportError('');
    try {
      let text = '';
      if (file.name.toLowerCase().endsWith('.docx')) {
        const buffer = await file.arrayBuffer();
        const result = await mammoth.extractRawText({ arrayBuffer: buffer });
        text = result.value || '';
      } else {
        text = await file.text();
      }
      const blocks = splitLinesToBlocks(text);
      if (blocks.length === 0) {
        setImportError('No text lines found in file.');
        return;
      }
      const baseName = file.name.replace(/\.(txt|docx)$/i, '').trim() || 'Imported Song';
      await onImportBlocksToNewSong?.(normalizeNfc(baseName), blocks);
    } catch (err) {
      setImportError(err?.message || 'Failed to import file');
    } finally {
      setImporting(false);
    }
  };

  return (
    <aside
      aria-label="Songs list"
      className="flex h-full w-full flex-col border-r border-slate-800 bg-slate-950/90 text-slate-100"
    >
      <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2.5">
        <div className="flex items-center gap-2">
          <Music2 className="h-4 w-4 text-amber-400" />
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-300">
            Songs ({songs.length})
          </h2>
        </div>

        {!readOnly && (
          <>
            <input
              ref={fileInputRef}
              type="file"
              accept=".txt,.docx"
              onChange={handleFileImport}
              className="hidden"
            />
            <button
              type="button"
              disabled={importing}
              onClick={() => fileInputRef.current?.click()}
              title="Import lyrics from .txt or .docx"
              className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-medium text-slate-300 hover:border-amber-500/40 hover:text-amber-300 disabled:opacity-50"
            >
              <Upload className="h-3 w-3" />
              <span>{importing ? 'Importing...' : 'Import'}</span>
            </button>
          </>
        )}
      </div>

      {importError && (
        <div className="mx-2 mt-2 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-300">
          {importError}
        </div>
      )}

      {!readOnly && (
        <form onSubmit={handleAdd} className="border-b border-slate-800/80 p-2.5">
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              lang="mr"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="New song title..."
              data-testid="new-song-title-input"
              className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-500 outline-none focus:border-amber-400"
            />
            <button
              type="submit"
              disabled={!newTitle.trim() || adding}
              data-testid="add-song-button"
              className="flex h-7 items-center gap-1 rounded-lg bg-amber-500 px-2.5 text-xs font-semibold text-slate-950 transition hover:bg-amber-400 disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add</span>
            </button>
          </div>
        </form>
      )}

      <div className="flex-1 space-y-1.5 overflow-y-auto p-2">
        {songs.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-800 p-4 text-center text-xs text-slate-500">
            No songs in this show yet. Add your first song above.
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragEnd={handleDragEnd}
          >
            <SortableContext
              items={songs.map((s) => s.id)}
              strategy={verticalListSortingStrategy}
            >
              {songs.map((song, idx) => (
                <SortableSongItem
                  key={song.id}
                  song={song}
                  index={idx}
                  isActive={song.id === activeSongId}
                  readOnly={readOnly}
                  onSelect={onSelectSong}
                  onRename={onRenameSong}
                  onDelete={onDeleteSong}
                />
              ))}
            </SortableContext>
          </DndContext>
        )}
      </div>
    </aside>
  );
}
