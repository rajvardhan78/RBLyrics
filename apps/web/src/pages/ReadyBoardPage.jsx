import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Laptop,
  Play,
  Radio,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Tablet,
  Users,
  Wifi,
  WifiOff,
  AlertTriangle,
} from 'lucide-react';
import { useAuthStore } from '../stores/authStore';
import { useGroupStore } from '../stores/groupStore';
import { useShowStore } from '../stores/showStore';
import { useLiveStore } from '../stores/liveStore';
import { ConnectionBadge } from '../components/common/ConnectionBadge';
import { getLocalDeviceId } from '../services/auth';

function DeviceIcon({ platform }) {
  if (platform === 'ios' || platform === 'android' || platform === 'capacitor') {
    return <Smartphone className="h-4 w-4 text-zinc-400" />;
  }
  if (platform === 'pwa') {
    return <Tablet className="h-4 w-4 text-zinc-400" />;
  }
  return <Laptop className="h-4 w-4 text-zinc-400" />;
}

export function ReadyBoardPage() {
  const { showId } = useParams();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const { activeGroup, fetchGroupDetail } = useGroupStore();
  const { activeShow, readinessList, fetchShow, fetchReadiness, loadPreparedShow } = useShowStore();
  const {
    connectionState,
    status: liveStatus,
    presence,
    readiness: liveReadiness,
    connectToShow,
    startShow,
  } = useLiveStore();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const myDeviceId = getLocalDeviceId();

  useEffect(() => {
    let active = true;
    (async () => {
      const prepared = await loadPreparedShow(showId).catch(() => null);
      const show = await fetchShow(showId).catch(() => null);
      if (show?.groupId && active) {
        fetchGroupDetail(show.groupId).catch(() => {});
      }
      await fetchReadiness(showId).catch(() => {});
      if (active) {
        connectToShow(showId, prepared?.showPass?.token || null).catch(() => {});
      }
    })();
    return () => {
      active = false;
    };
  }, [showId, fetchShow, fetchGroupDetail, fetchReadiness, loadPreparedShow, connectToShow]);

  const myRole =
    activeGroup?.members?.find((m) => m.userId === user?.id)?.role || 'singer';
  const isAdmin = myRole === 'admin';

  // Merge presence and readiness records by deviceId
  const readinessMap = new Map();
  for (const r of readinessList || []) {
    readinessMap.set(r.deviceId, r);
  }
  for (const r of liveReadiness || []) {
    readinessMap.set(r.deviceId, { ...(readinessMap.get(r.deviceId) || {}), ...r });
  }

  const deviceRows = [];
  const seenDevices = new Set();

  for (const p of presence || []) {
    seenDevices.add(p.deviceId);
    const r = readinessMap.get(p.deviceId) || {};
    deviceRows.push({
      ...r,
      ...p,
      isOnline: p.isOnline !== false,
    });
  }
  for (const [devId, r] of readinessMap.entries()) {
    if (!seenDevices.has(devId)) {
      deviceRows.push({
        ...r,
        isOnline: false,
      });
    }
  }

  const handleStartShow = async () => {
    setBusy(true);
    setError('');
    try {
      await startShow();
      navigate(`/shows/${showId}/live`);
    } catch (err) {
      setError(err.message || 'Failed to start Showtime');
    } finally {
      setBusy(false);
    }
  };

  const publishedVersion = activeShow?.contentVersion || 0;
  const readyCount = deviceRows.filter(
    (d) =>
      d.isOnline &&
      d.contentVersion > 0 &&
      (publishedVersion === 0 || d.contentVersion === publishedVersion) &&
      d.checklistDone
  ).length;

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to={`/shows/${showId}/lobby`}
            className="inline-flex items-center gap-1.5 text-sm text-zinc-400 hover:text-zinc-100"
          >
            <ArrowLeft className="h-4 w-4" />
            Show Lobby
          </Link>
        </div>

        <div className="flex items-center gap-2.5">
          <ConnectionBadge connectionState={connectionState} />
          <button
            type="button"
            onClick={() => fetchReadiness(showId)}
            className="rounded-xl border border-zinc-800 bg-zinc-900 p-2 text-zinc-400 hover:text-zinc-100"
            title="Refresh readiness"
          >
            <RefreshCw className="h-4 w-4" />
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {error}
        </div>
      )}

      {/* Header & Summary */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/75 p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-zinc-100">
            Ready Board — {activeShow?.title || 'Show'}
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Published v{publishedVersion} • {readyCount} of {deviceRows.length} device
            {deviceRows.length === 1 ? '' : 's'} fully ready
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isAdmin && liveStatus !== 'live' && (
            <button
              type="button"
              disabled={busy || publishedVersion === 0}
              onClick={handleStartShow}
              className="inline-flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
            >
              <Play className="h-4 w-4" />
              Start Showtime
            </button>
          )}
          <Link
            to={`/shows/${showId}/live`}
            className="inline-flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800 px-4 py-2 text-sm font-medium text-zinc-100 hover:bg-zinc-700"
          >
            <Radio className="h-4 w-4" />
            Show Mode
          </Link>
        </div>
      </div>

      {/* Shared Live Scroll Sync Banner */}
      <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-5 py-4 flex items-center gap-3">
        <Users className="h-5 w-5 text-emerald-400 shrink-0" />
        <p className="text-sm text-emerald-100">
          Everyone in the group has live scroll sync access during Showtime.
        </p>
      </div>

      {/* Devices Table */}
      <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-zinc-800 bg-zinc-950/60 text-xs uppercase tracking-wider text-zinc-400">
              <tr>
                <th className="px-4 py-3">Member &amp; Device</th>
                <th className="px-4 py-3">Connection</th>
                <th className="px-4 py-3">Snapshot</th>
                <th className="px-4 py-3">ShowPass</th>
                <th className="px-4 py-3">Keep-Awake</th>
                <th className="px-4 py-3">Checklist</th>
                <th className="px-4 py-3">Sync Access</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-800/70">
              {deviceRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-zinc-500">
                    No devices have connected or reported readiness for this show yet.
                  </td>
                </tr>
              ) : (
                deviceRows.map((d) => {
                  const versionMatch =
                    d.contentVersion > 0 &&
                    (publishedVersion === 0 || d.contentVersion === publishedVersion);
                  const isMe = d.deviceId === myDeviceId;

                  return (
                    <tr key={d.deviceId} className="hover:bg-zinc-900/80">
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <DeviceIcon platform={d.platform} />
                          <div>
                            <div className="font-medium text-zinc-100">
                              {d.userName || 'Participant'}{' '}
                              {isMe && <span className="text-xs text-amber-400">(this device)</span>}
                            </div>
                            <div className="text-xs text-zinc-400">
                              {d.deviceName || 'Browser'} • {d.platform || 'web'} • v
                              {d.appVersion || '1.0.0'}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        {d.isOnline ? (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-xs text-emerald-300">
                            <Wifi className="h-3 w-3" /> Online
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-700 bg-zinc-800 px-2.5 py-0.5 text-xs text-zinc-400">
                            <WifiOff className="h-3 w-3" /> Offline
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        {versionMatch ? (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-300">
                            <CheckCircle2 className="h-3.5 w-3.5" /> v{d.contentVersion}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-300">
                            <AlertTriangle className="h-3.5 w-3.5" />{' '}
                            {d.contentVersion ? `v${d.contentVersion} (stale)` : 'Not prepared'}
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        <span
                          className={`text-xs font-medium capitalize ${
                            d.showPassStatus === 'valid' ? 'text-emerald-300' : 'text-amber-300'
                          }`}
                        >
                          {d.showPassStatus || 'missing'}
                        </span>
                      </td>

                      <td className="px-4 py-3.5">
                        <span
                          className={`text-xs capitalize ${
                            d.keepAwakeStatus === 'supported' ||
                            d.keepAwakeStatus === 'native' ||
                            d.keepAwakeStatus === 'active'
                              ? 'text-emerald-300'
                              : 'text-amber-300'
                          }`}
                        >
                          {(d.keepAwakeStatus || 'unknown').replace('_', ' ')}
                        </span>
                      </td>

                      <td className="px-4 py-3.5">
                        {d.checklistDone ? (
                          <span className="inline-flex items-center gap-1 text-xs text-emerald-300">
                            <ShieldCheck className="h-3.5 w-3.5" /> Complete
                          </span>
                        ) : (
                          <span className="text-xs text-zinc-500">Pending</span>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-300 capitalize">
                          {d.role || 'member'} • Sync Enabled
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
