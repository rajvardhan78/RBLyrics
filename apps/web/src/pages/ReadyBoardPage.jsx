import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Crown,
  Laptop,
  Play,
  Radio,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Tablet,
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
    controllerUserId,
    controllerUserName,
    controllerDeviceId,
    controllerEpoch,
    connectToShow,
    assignController,
    takeControl,
    startShow,
  } = useLiveStore();

  const [selectedUserId, setSelectedUserId] = useState('');
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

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
  const isController =
    controllerUserId === user?.id && (!controllerDeviceId || controllerDeviceId === myDeviceId);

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

  const activeMembers = (activeGroup?.members || []).filter((m) => m.status === 'active');

  // Connected devices for the selected member in the Admin assignment dropdown
  const memberConnectedDevices = deviceRows.filter(
    (d) => d.userId === selectedUserId && d.isOnline
  );

  useEffect(() => {
    if (memberConnectedDevices.length > 0) {
      if (!memberConnectedDevices.some((d) => d.deviceId === selectedDeviceId)) {
        setSelectedDeviceId(memberConnectedDevices[0].deviceId);
      }
    } else {
      setSelectedDeviceId('');
    }
  }, [selectedUserId, presence]);

  const handleAssign = async (e) => {
    e.preventDefault();
    if (!selectedUserId || !selectedDeviceId) return;
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await assignController(selectedUserId, selectedDeviceId);
      setNotice('Controller lease assigned.');
    } catch (err) {
      setError(err.message || 'Failed to assign controller');
    } finally {
      setBusy(false);
    }
  };

  const handleTakeControl = async () => {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await takeControl(myDeviceId);
      setNotice('You took controller lease on this device.');
    } catch (err) {
      setError(err.message || 'Failed to take control');
    } finally {
      setBusy(false);
    }
  };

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
      {notice && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          {notice}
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
            {deviceRows.length === 1 ? '' : 's'} fully ready • Controller Epoch #{controllerEpoch}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isAdmin && (
            <button
              type="button"
              disabled={busy}
              onClick={handleTakeControl}
              className="inline-flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 py-2 text-sm font-semibold text-amber-200 hover:bg-amber-500/25 disabled:opacity-50"
            >
              <Crown className="h-4 w-4" />
              Take Control Here
            </button>
          )}
          {(isAdmin || isController) && liveStatus !== 'live' && (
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

      {/* Admin Controller Assignment Panel (Member + Specific Device) */}
      {isAdmin && (
        <form
          onSubmit={handleAssign}
          className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5 space-y-4"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-amber-200 flex items-center gap-2">
                <Crown className="h-4 w-4 text-amber-400" />
                Assign Active Controller (Member + Device)
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Current controller:{' '}
                <strong className="text-zinc-200">
                  {controllerUserName || 'None assigned'}
                </strong>
                {controllerDeviceId ? ` (device ${controllerDeviceId.slice(0, 8)}…)` : ''}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs text-zinc-400 mb-1">1. Approved Member</label>
              <select
                value={selectedUserId}
                onChange={(e) => setSelectedUserId(e.target.value)}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-sm text-zinc-100"
                required
              >
                <option value="">Select member…</option>
                {activeMembers.map((m) => (
                  <option key={m.userId} value={m.userId}>
                    {m.name} ({m.role})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1">2. Online Device</label>
              <select
                value={selectedDeviceId}
                onChange={(e) => setSelectedDeviceId(e.target.value)}
                disabled={!selectedUserId || memberConnectedDevices.length === 0}
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2.5 text-sm text-zinc-100 disabled:opacity-50"
                required
              >
                {memberConnectedDevices.length === 0 ? (
                  <option value="">No online device for member</option>
                ) : (
                  memberConnectedDevices.map((d) => (
                    <option key={d.deviceId} value={d.deviceId}>
                      {d.deviceName || 'Device'} ({d.platform || 'web'}) — {d.deviceId.slice(0, 6)}
                    </option>
                  ))
                )}
              </select>
            </div>

            <div className="flex items-end">
              <button
                type="submit"
                disabled={busy || !selectedUserId || !selectedDeviceId}
                className="w-full rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-semibold text-zinc-950 hover:bg-amber-400 transition-colors disabled:opacity-50"
              >
                Assign Controller
              </button>
            </div>
          </div>
        </form>
      )}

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
                <th className="px-4 py-3">Control</th>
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
                  const isThisController =
                    d.deviceId === controllerDeviceId && d.userId === controllerUserId;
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
                        {isThisController ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-xs font-semibold text-amber-300">
                            <Crown className="h-3 w-3" /> Controller
                          </span>
                        ) : (
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-zinc-400 capitalize">
                              {d.role || 'viewer'}
                            </span>
                            {isAdmin && d.isOnline && d.userId && (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => assignController(d.userId, d.deviceId)}
                                className="rounded-lg border border-zinc-700 bg-zinc-800 px-2 py-1 text-[11px] font-medium text-zinc-200 hover:border-amber-500/40 hover:text-amber-200"
                              >
                                Make Controller
                              </button>
                            )}
                          </div>
                        )}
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
