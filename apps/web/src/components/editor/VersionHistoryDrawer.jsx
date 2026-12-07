import React, { useEffect, useState } from 'react';
import { History, RotateCcw, X, Clock } from 'lucide-react';

export default function VersionHistoryDrawer({
  open,
  song,
  readOnly,
  onClose,
  fetchVersions,
  onRestoreVersion,
}) {
  const [versions, setVersions] = useState([]);
  const [loading, setLoading] = useState(false);
  const [restoringId, setRestoringId] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open || !song?.id) return;
    let active = true;
    setLoading(true);
    setError('');
    fetchVersions(song.id)
      .then((list) => {
        if (active) {
          setVersions(Array.isArray(list) ? list : []);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (active) {
          setError(err?.message || 'Failed to load version history');
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [open, song?.id, song?.version, fetchVersions]);

  if (!open) return null;

  const handleRestore = async (versionId) => {
    if (readOnly || restoringId) return;
    setRestoringId(versionId);
    setError('');
    try {
      await onRestoreVersion(song.id, versionId);
      onClose();
    } catch (err) {
      setError(err?.message || 'Failed to restore version');
    } finally {
      setRestoringId(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-xs"
      onClick={onClose}
      data-testid="version-history-drawer"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-md flex-col border-l border-slate-800 bg-slate-950 text-slate-100 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-sky-400" />
            <div>
              <h3 className="text-sm font-semibold">Version History</h3>
              <p lang="mr" className="text-xs text-slate-400">
                {song?.title} (current v{song?.version ?? 1})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-2.5 text-xs text-rose-300">
              {error}
            </div>
          )}

          {loading ? (
            <div className="py-12 text-center text-xs text-slate-400">
              Loading saved revisions...
            </div>
          ) : versions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-800 p-6 text-center text-xs text-slate-500">
              No saved revisions recorded yet. Edits are saved automatically 2 seconds after typing stops.
            </div>
          ) : (
            versions.map((ver) => {
              const blocks = Array.isArray(ver.content) ? ver.content : [];
              const previewLines = blocks
                .filter((b) => b.text && b.text.trim())
                .slice(0, 3)
                .map((b) => b.text.trim());
              const isCurrent = ver.version === song?.version;

              return (
                <div
                  key={ver.id}
                  data-testid={`version-item-${ver.version}`}
                  className="rounded-xl border border-slate-800 bg-slate-900/70 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-md bg-slate-800 px-2 py-0.5 text-xs font-semibold text-amber-300">
                        v{ver.version}
                      </span>
                      {isCurrent && (
                        <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
                          Current
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      disabled={readOnly || isCurrent || restoringId === ver.id}
                      onClick={() => handleRestore(ver.id)}
                      className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-amber-400/50 hover:text-amber-300 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>{restoringId === ver.id ? 'Restoring...' : 'Restore'}</span>
                    </button>
                  </div>

                  <div className="mt-1.5 flex items-center gap-2 text-[11px] text-slate-400">
                    <Clock className="h-3 w-3" />
                    <span>{new Date(ver.savedAt).toLocaleString()}</span>
                    {ver.savedByName && <span>• {ver.savedByName}</span>}
                    <span>• {blocks.length} blocks</span>
                  </div>

                  {previewLines.length > 0 && (
                    <div
                      lang="mr"
                      className="mt-2 space-y-0.5 rounded-lg bg-slate-950/80 px-2.5 py-2 text-xs text-slate-300"
                    >
                      {previewLines.map((line, i) => (
                        <p key={i} className="truncate">
                          {line}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
