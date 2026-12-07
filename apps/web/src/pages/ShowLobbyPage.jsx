import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Cloud,
  Download,
  Edit3,
  FileDown,
  ListMusic,
  MonitorCheck,
  Play,
  Radio,
  Rocket,
  ShieldAlert,
  Wifi,
  AlertTriangle,
} from 'lucide-react';
import { useAuthStore } from '../stores/authStore';
import { useGroupStore } from '../stores/groupStore';
import { useShowStore, isChecklistComplete } from '../stores/showStore';
import { useLiveStore } from '../stores/liveStore';
import { PreShowChecklist } from '../components/common/PreShowChecklist';
import { ConnectionBadge } from '../components/common/ConnectionBadge';
import { getLocalDeviceId } from '../services/auth';

function detectKeepAwakeStatus() {
  if (typeof window === 'undefined') return 'unknown';
  if (window.Capacitor?.isNativePlatform?.()) return 'native';
  if (!window.isSecureContext) return 'insecure_http';
  if ('wakeLock' in navigator) return 'supported';
  return 'unsupported';
}

export function ShowLobbyPage() {
  const { showId } = useParams();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const { activeGroup, fetchGroupDetail } = useGroupStore();
  const {
    activeShow,
    preparedShow,
    checklist,
    loading,
    fetchShow,
    updateShow,
    publishShow,
    prepareDevice,
    loadPreparedShow,
    loadChecklist,
    toggleChecklistItem,
    reportReadiness,
    fetchBundle,
  } = useShowStore();

  const {
    connectionState,
    status: liveStatus,
    controllerUserId,
    controllerDeviceId,
    connectToShow,
    startShow,
    endShow,
    setDeviceReadiness,
  } = useLiveStore();

  const [busyAction, setBusyAction] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const keepAwakeCapability = detectKeepAwakeStatus();
  const deviceId = getLocalDeviceId();

  useEffect(() => {
    let mounted = true;
    (async () => {
      const prepared = await loadPreparedShow(showId).catch(() => null);
      await loadChecklist(showId).catch(() => {});
      const show = await fetchShow(showId).catch(() => null);
      if (show?.groupId && mounted) {
        fetchGroupDetail(show.groupId).catch(() => {});
      }
      if (mounted) {
        connectToShow(showId, prepared?.showPass?.token || null).catch(() => {});
      }
    })();
    return () => {
      mounted = false;
    };
  }, [showId, fetchShow, fetchGroupDetail, loadPreparedShow, loadChecklist, connectToShow]);

  const myRole =
    activeGroup?.members?.find((m) => m.userId === user?.id)?.role ||
    preparedShow?.showPass?.raw?.role ||
    'singer';
  const isAdmin = myRole === 'admin';
  const isEditorOrAdmin = myRole === 'admin' || myRole === 'editor';
  const isActiveController =
    controllerUserId === user?.id && (!controllerDeviceId || controllerDeviceId === deviceId);
  const canStartOrEnd = isAdmin || isActiveController;

  const isLive = activeShow?.status === 'live' || liveStatus === 'live';
  const publishedVersion = activeShow?.contentVersion || 0;
  const preparedVersion = preparedShow?.snapshot?.contentVersion || 0;
  const isPreparedUpToDate =
    preparedVersion > 0 && (publishedVersion === 0 || preparedVersion === publishedVersion);

  const syncReadiness = async (overrideChecklist) => {
    const curChecklist = overrideChecklist || checklist;
    const payload = {
      contentVersion: preparedShow?.snapshot?.contentVersion ?? 0,
      showPassStatus: preparedShow?.showPass?.token ? 'valid' : 'missing',
      checklistDone: isChecklistComplete(curChecklist),
      keepAwakeStatus: keepAwakeCapability,
    };
    await reportReadiness(showId, payload).catch(() => {});
    if (connectionState === 'connected') {
      await setDeviceReadiness(payload).catch(() => {});
    }
  };

  const handlePublish = async () => {
    setBusyAction('publish');
    setError('');
    setNotice('');
    try {
      const res = await publishShow(showId);
      setNotice(`Published immutable snapshot v${res.contentVersion}. Devices can now prepare.`);
    } catch (err) {
      setError(err.message || 'Publish failed');
    } finally {
      setBusyAction('');
    }
  };

  const handlePrepare = async () => {
    setBusyAction('prepare');
    setError('');
    setNotice('');
    try {
      const prepared = await prepareDevice(showId);
      const ver = prepared?.snapshot?.contentVersion || 0;
      await reportReadiness(showId, {
        contentVersion: ver,
        showPassStatus: prepared?.showPass?.token ? 'valid' : 'missing',
        keepAwakeStatus: keepAwakeCapability,
      }).catch(() => {});
      if (connectionState === 'connected') {
        await setDeviceReadiness({
          contentVersion: ver,
          showPassStatus: prepared?.showPass?.token ? 'valid' : 'missing',
          checklistDone: isChecklistComplete(checklist),
          keepAwakeStatus: keepAwakeCapability,
        }).catch(() => {});
      }
      setNotice(`Device prepared with Snapshot v${ver} and signed 48h ShowPass (saved offline).`);
    } catch (err) {
      setError(err.message || 'Prepare device failed. Publish the show first.');
    } finally {
      setBusyAction('');
    }
  };

  const handleToggleChecklist = async (key) => {
    const next = await toggleChecklistItem(showId, key);
    await syncReadiness(next);
  };

  const handleStartShow = async () => {
    setBusyAction('start');
    setError('');
    try {
      await startShow();
      navigate(`/shows/${showId}/live`);
    } catch (err) {
      setError(err.message || 'Could not start Showtime');
    } finally {
      setBusyAction('');
    }
  };

  const handleEndShow = async () => {
    setBusyAction('end');
    setError('');
    try {
      await endShow();
      await fetchShow(showId);
      setNotice('Showtime ended. Lyrics remain preserved.');
    } catch (err) {
      setError(err.message || 'Could not end Showtime');
    } finally {
      setBusyAction('');
    }
  };

  const handleExportBundle = async () => {
    setBusyAction('bundle');
    setError('');
    try {
      const bundle = await fetchBundle(showId);
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${(activeShow?.title || 'show').replace(/[^a-z0-9-_]+/gi, '_')}.sangat`;
      a.click();
      URL.revokeObjectURL(url);
      setNotice('Exported .sangat bundle for Sangat Host Local mode.');
    } catch (err) {
      setError(err.message || 'Failed to export .sangat bundle');
    } finally {
      setBusyAction('');
    }
  };

  const handleModeChange = async (mode) => {
    setError('');
    try {
      await updateShow(showId, { sessionMode: mode });
      await fetchShow(showId);
    } catch (err) {
      setError(err.message || 'Cannot change mode');
    }
  };

  if (loading && !activeShow) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 text-center text-zinc-400">
        Loading show lobby…
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 space-y-6">
      {/* Breadcrumb & Status */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/groups"
          className="inline-flex items-center gap-1.5 text-sm text-zinc-400 hover:text-zinc-100 transition-colors"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Groups
        </Link>
        <div className="flex items-center gap-2.5">
          <ConnectionBadge connectionState={connectionState} />
          <Link
            to={`/shows/${showId}/ready`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800"
          >
            <MonitorCheck className="h-4 w-4 text-amber-400" />
            Ready Board
          </Link>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          {notice}
        </div>
      )}

      {/* Show Header Card */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/75 p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-bold tracking-tight text-zinc-100">
                {activeShow?.title || 'Show Lobby'}
              </h1>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide ${
                  isLive
                    ? 'border-emerald-500/40 bg-emerald-500/20 text-emerald-300'
                    : 'border-zinc-700 bg-zinc-800 text-zinc-300'
                }`}
              >
                {isLive ? 'LIVE' : activeShow?.status || 'draft'}
              </span>
              <span className="rounded-full border border-zinc-700 bg-zinc-950 px-2.5 py-0.5 text-xs text-zinc-300">
                Published v{publishedVersion}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-zinc-400">
              <span>Role: <strong className="text-zinc-200 capitalize">{myRole}</strong></span>
              <span>•</span>
              <span className="inline-flex items-center gap-1">
                {activeShow?.sessionMode === 'lan' ? (
                  <>
                    <Wifi className="h-3.5 w-3.5 text-amber-400" /> Local Mode (Sangat Host)
                  </>
                ) : (
                  <>
                    <Cloud className="h-3.5 w-3.5 text-sky-400" /> Cloud Mode
                  </>
                )}
              </span>
              {activeShow?.isOfflineCached && (
                <>
                  <span>•</span>
                  <span className="text-amber-300">Loaded from offline IndexedDB cache</span>
                </>
              )}
            </div>
          </div>

          {/* Primary Actions */}
          <div className="flex flex-wrap items-center gap-2.5">
            {isEditorOrAdmin && !isLive && (
              <>
                <Link
                  to={`/shows/${showId}/editor`}
                  className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800 px-4 py-2.5 text-sm font-medium text-zinc-100 hover:bg-zinc-700 transition-colors"
                >
                  <Edit3 className="h-4 w-4" />
                  Edit Lyrics
                </Link>
                <button
                  type="button"
                  disabled={busyAction === 'publish'}
                  onClick={handlePublish}
                  className="inline-flex items-center gap-2 rounded-xl border border-sky-500/40 bg-sky-500/15 px-4 py-2.5 text-sm font-semibold text-sky-200 hover:bg-sky-500/25 transition-colors disabled:opacity-50"
                >
                  <Rocket className="h-4 w-4" />
                  {busyAction === 'publish' ? 'Publishing…' : 'Publish Snapshot'}
                </button>
              </>
            )}

            <button
              type="button"
              disabled={busyAction === 'prepare'}
              onClick={handlePrepare}
              className="inline-flex items-center gap-2 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400 transition-colors disabled:opacity-50"
            >
              <Download className="h-4 w-4" />
              {busyAction === 'prepare' ? 'Preparing…' : 'Prepare Device'}
            </button>

            <Link
              to={`/shows/${showId}/live`}
              className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-2.5 text-sm font-semibold text-emerald-200 hover:bg-emerald-500/25 transition-colors"
            >
              <Radio className="h-4 w-4" />
              {isLive ? 'Enter Show Mode' : 'Waiting Screen'}
            </Link>

            {canStartOrEnd && !isLive && (
              <button
                type="button"
                disabled={busyAction === 'start' || publishedVersion === 0}
                onClick={handleStartShow}
                title={publishedVersion === 0 ? 'Publish a snapshot first' : 'Start Showtime for all connected devices'}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 transition-colors disabled:opacity-50"
              >
                <Play className="h-4 w-4" />
                Start Showtime
              </button>
            )}

            {canStartOrEnd && isLive && (
              <button
                type="button"
                disabled={busyAction === 'end'}
                onClick={handleEndShow}
                className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-500 transition-colors disabled:opacity-50"
              >
                End Show
              </button>
            )}
          </div>
        </div>

        {/* Mode selector & Bundle export */}
        {isEditorOrAdmin && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-800 pt-4">
            <div className="flex items-center gap-2">
              <span className="text-xs text-zinc-400">Venue Session Mode:</span>
              <button
                type="button"
                disabled={isLive}
                onClick={() => handleModeChange('cloud')}
                className={`rounded-lg px-3 py-1 text-xs font-medium border transition-colors ${
                  activeShow?.sessionMode !== 'lan'
                    ? 'border-sky-500/40 bg-sky-500/15 text-sky-200'
                    : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Cloud Mode
              </button>
              <button
                type="button"
                disabled={isLive}
                onClick={() => handleModeChange('lan')}
                className={`rounded-lg px-3 py-1 text-xs font-medium border transition-colors ${
                  activeShow?.sessionMode === 'lan'
                    ? 'border-amber-500/40 bg-amber-500/15 text-amber-200'
                    : 'border-zinc-800 bg-zinc-950 text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Local Mode (Sangat Host)
              </button>
            </div>

            {publishedVersion > 0 && (
              <button
                type="button"
                disabled={busyAction === 'bundle'}
                onClick={handleExportBundle}
                className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-zinc-800"
              >
                <FileDown className="h-3.5 w-3.5 text-amber-400" />
                Export .sangat Bundle
              </button>
            )}
          </div>
        )}
      </div>

      {/* Prepared Status Banner */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div
          className={`rounded-2xl border p-4 flex items-start gap-3 ${
            isPreparedUpToDate
              ? 'border-emerald-500/30 bg-emerald-500/10'
              : 'border-amber-500/30 bg-amber-500/10'
          }`}
        >
          {isPreparedUpToDate ? (
            <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
          ) : (
            <ShieldAlert className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
          )}
          <div className="text-sm">
            <div className="font-semibold text-zinc-100">
              {isPreparedUpToDate
                ? `Device Prepared (Snapshot v${preparedVersion})`
                : preparedVersion > 0
                ? `Update Available: Prepared v${preparedVersion}, Published v${publishedVersion}`
                : 'Device Not Prepared Yet'}
            </div>
            <p className="text-xs text-zinc-300 mt-1">
              {preparedShow?.showPass?.token
                ? `Signed ShowPass cached offline (expires ${
                    preparedShow.showPass.expiresAt
                      ? new Date(preparedShow.showPass.expiresAt).toLocaleString()
                      : 'in 48h'
                  }).`
                : 'Tap "Prepare Device" to cache lyrics, Devanagari fonts, and your signed ShowPass in IndexedDB.'}
            </p>
          </div>
        </div>

        <div
          className={`rounded-2xl border p-4 flex items-start gap-3 ${
            keepAwakeCapability === 'supported' || keepAwakeCapability === 'native'
              ? 'border-zinc-800 bg-zinc-900/60'
              : 'border-amber-500/30 bg-amber-500/10'
          }`}
        >
          <AlertTriangle
            className={`h-5 w-5 shrink-0 mt-0.5 ${
              keepAwakeCapability === 'supported' || keepAwakeCapability === 'native'
                ? 'text-emerald-400'
                : 'text-amber-400'
            }`}
          />
          <div className="text-sm">
            <div className="font-semibold text-zinc-100">
              Keep-Awake Capability:{' '}
              <span className="capitalize">{keepAwakeCapability.replace('_', ' ')}</span>
            </div>
            <p className="text-xs text-zinc-300 mt-1">
              {keepAwakeCapability === 'insecure_http'
                ? 'Plain HTTP LAN addresses cannot use Browser Screen Wake Lock. Set device screen auto-lock to Never or use the Capacitor app.'
                : keepAwakeCapability === 'supported'
                ? 'Screen Wake Lock API is available and will activate when you arm Show Mode.'
                : 'Confirm screen timeout settings manually in the checklist below.'}
            </p>
          </div>
        </div>
      </div>

      {/* Main Grid: Songs + Checklist */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Song Setlist */}
        <div className="lg:col-span-6 rounded-2xl border border-zinc-800 bg-zinc-900/60 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-zinc-100 flex items-center gap-2">
              <ListMusic className="h-4 w-4 text-amber-400" />
              Setlist ({activeShow?.songs?.length || 0} songs)
            </h2>
            {isEditorOrAdmin && !isLive && (
              <Link
                to={`/shows/${showId}/editor`}
                className="text-xs font-medium text-amber-400 hover:text-amber-300"
              >
                Open Editor →
              </Link>
            )}
          </div>

          {!activeShow?.songs || activeShow.songs.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-800 p-8 text-center text-sm text-zinc-500">
              No songs in this show yet. Open the Lyrics Editor to add songs and blocks.
            </div>
          ) : (
            <ol className="space-y-2">
              {activeShow.songs.map((song, idx) => (
                <li
                  key={song.id}
                  className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950/60 px-4 py-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-zinc-800 text-xs font-semibold text-zinc-300">
                      {idx + 1}
                    </span>
                    <span className="devanagari-lyrics font-medium text-sm text-zinc-100 truncate" lang="mr">
                      {song.title}
                    </span>
                  </div>
                  <span className="text-xs text-zinc-500 shrink-0">
                    v{song.version || 1}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </div>

        {/* 7-Item Pre-Show Checklist */}
        <div className="lg:col-span-6">
          <PreShowChecklist checklist={checklist} onToggle={handleToggleChecklist} />
        </div>
      </div>
    </div>
  );
}
