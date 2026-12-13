import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Users,
  Plus,
  KeyRound,
  Copy,
  Check,
  RefreshCw,
  UserPlus,
  Trash2,
  Calendar,
  ChevronRight,
  Radio,
  Edit3,
  Clock,
  Shield,
  Cloud,
  Wifi,
} from 'lucide-react';
import { useAuthStore } from '../stores/authStore';
import { useGroupStore } from '../stores/groupStore';
import { useShowStore } from '../stores/showStore';

// Format 10-char unambiguous code as xxx-xxxx-xxx while typing
export function formatJoinCodeInput(raw) {
  const cleaned = (raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .slice(0, 10);
  if (cleaned.length <= 3) return cleaned;
  if (cleaned.length <= 7) return `${cleaned.slice(0, 3)}-${cleaned.slice(3)}`;
  return `${cleaned.slice(0, 3)}-${cleaned.slice(3, 7)}-${cleaned.slice(7)}`;
}

export function formatCodeDisplay(code) {
  if (!code) return '';
  if (code.includes('-')) return code;
  return formatJoinCodeInput(code);
}

const ROLE_STYLES = {
  admin: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  editor: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  singer: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
};

const SHOW_STATUS_STYLES = {
  draft: 'bg-zinc-800 text-zinc-300 border-zinc-700',
  ready: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  live: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
  ended: 'bg-zinc-800/60 text-zinc-400 border-zinc-700/60',
};

async function fetchLanNetworkUrls() {
  const response = await fetch('/__sangat/network-info', { cache: 'no-store' });
  if (!response.ok) throw new Error('Could not read the current LAN address.');
  const data = await response.json();
  return Array.isArray(data.urls) ? data.urls : [];
}

async function copyTextToClipboard(text) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return;
    }
  } catch {
    // HTTP LAN pages may not have access to the Clipboard API.
  }

  const input = document.createElement('textarea');
  input.value = text;
  input.setAttribute('readonly', '');
  input.style.position = 'fixed';
  input.style.opacity = '0';
  document.body.appendChild(input);
  input.select();
  const copied = document.execCommand('copy');
  input.remove();
  if (!copied) throw new Error('Clipboard access is unavailable on this device.');
}

export function GroupsPage() {
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const {
    groups,
    activeGroup,
    loading,
    error,
    fetchGroups,
    fetchGroupDetail,
    createGroup,
    joinGroup,
    approveMember,
    updateMemberRole,
    rotateCode,
    removeMember,
    clearError,
  } = useGroupStore();

  const { showsByGroup, fetchGroupShows, createShow } = useShowStore();

  const [selectedGroupId, setSelectedGroupId] = useState(null);
  const [newGroupName, setNewGroupName] = useState('');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joinMessage, setJoinMessage] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [lanUrls, setLanUrls] = useState([]);
  const [lanUrlMessage, setLanUrlMessage] = useState('');
  const [copiedLanUrl, setCopiedLanUrl] = useState(false);

  const [showTitle, setShowTitle] = useState('');
  const [showMode, setShowMode] = useState('cloud');
  const [creatingShow, setCreatingShow] = useState(false);
  const [pendingRoles, setPendingRoles] = useState({});
  const [actionError, setActionError] = useState('');

  useEffect(() => {
    fetchGroups()
      .then((list) => {
        const firstActive = (list || []).find((g) => g.status !== 'pending') || list?.[0];
        if (firstActive && !selectedGroupId) {
          setSelectedGroupId(firstActive.id);
        }
      })
      .catch(() => {});
  }, [fetchGroups]);

  const refreshSelectedGroup = (groupId) => {
    if (!groupId) return;
    const grp = groups.find((g) => g.id === groupId);
    if (grp && grp.status === 'pending') return;
    fetchGroupDetail(groupId).catch(() => {});
    fetchGroupShows(groupId).catch(() => {});
  };

  const handleRefreshAll = async () => {
    const list = await fetchGroups().catch(() => null);
    if (selectedGroupId) {
      const target = (list || groups).find((g) => g.id === selectedGroupId);
      if (!target || target.status !== 'pending') {
        fetchGroupDetail(selectedGroupId).catch(() => {});
        fetchGroupShows(selectedGroupId).catch(() => {});
      }
    }
  };

  useEffect(() => {
    if (!selectedGroupId) return;
    refreshSelectedGroup(selectedGroupId);
  }, [selectedGroupId, groups.length, fetchGroupDetail, fetchGroupShows]);

  const handleCreateGroup = async (e) => {
    e.preventDefault();
    setActionError('');
    clearError();
    if (!newGroupName.trim()) return;
    try {
      const created = await createGroup(newGroupName.trim());
      setNewGroupName('');
      setSelectedGroupId(created.id);
    } catch (err) {
      setActionError(err.message);
    }
  };

  const handleJoinGroup = async (e) => {
    e.preventDefault();
    setActionError('');
    setJoinMessage('');
    clearError();
    const raw = joinCodeInput.replace(/-/g, '').trim();
    if (raw.length !== 10) {
      setActionError('Enter a full 10-character join code (xxx-xxxx-xxx).');
      return;
    }
    try {
      const res = await joinGroup(joinCodeInput.trim());
      setJoinCodeInput('');
      setJoinMessage(`Join request sent to "${res.groupName}" — waiting for Admin approval.`);
    } catch (err) {
      setActionError(err.message);
    }
  };

  const handleCopyCode = async (code) => {
    const formatted = formatCodeDisplay(code);
    try {
      await navigator.clipboard.writeText(formatted);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const handleCreateShow = async (e) => {
    e.preventDefault();
    if (!selectedGroupId || !showTitle.trim()) return;
    setCreatingShow(true);
    setActionError('');
    try {
      const created = await createShow(selectedGroupId, {
        title: showTitle.trim(),
        sessionMode: showMode,
      });
      setShowTitle('');
      navigate(`/shows/${created.id}/lobby`);
    } catch (err) {
      setActionError(err.message);
    } finally {
      setCreatingShow(false);
    }
  };

  const myMembership = activeGroup?.members?.find((m) => m.userId === user?.id);
  const myRole = myMembership?.role || groups.find((g) => g.id === selectedGroupId)?.role;
  const isAdmin = myRole === 'admin';
  const isEditorOrAdmin = myRole === 'admin' || myRole === 'editor';

  useEffect(() => {
    if (!isAdmin || !import.meta.env.DEV) {
      setLanUrls([]);
      setLanUrlMessage('');
      return undefined;
    }

    let active = true;
    const refreshLanUrls = async () => {
      try {
        const urls = await fetchLanNetworkUrls();
        if (!active) return;
        setLanUrls(urls);
        setLanUrlMessage(urls.length ? '' : 'No Wi-Fi network address is available yet.');
      } catch (err) {
        if (!active) return;
        setLanUrls([]);
        setLanUrlMessage(err.message || 'Could not read the current LAN address.');
      }
    };

    const refreshWhenVisible = () => {
      if (document.visibilityState === 'visible') refreshLanUrls();
    };
    refreshLanUrls();
    const timer = setInterval(refreshLanUrls, 30000);
    window.addEventListener('focus', refreshLanUrls);
    document.addEventListener('visibilitychange', refreshWhenVisible);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener('focus', refreshLanUrls);
      document.removeEventListener('visibilitychange', refreshWhenVisible);
    };
  }, [isAdmin]);

  const handleCopyLanUrl = async () => {
    setLanUrlMessage('');
    setCopiedLanUrl(false);
    try {
      const urls = await fetchLanNetworkUrls();
      setLanUrls(urls);
      if (!urls.length) {
        setLanUrlMessage('No Wi-Fi network address is available yet.');
        return;
      }
      await copyTextToClipboard(urls[0]);
      setCopiedLanUrl(true);
      setTimeout(() => setCopiedLanUrl(false), 1800);
    } catch (err) {
      setLanUrls([]);
      setLanUrlMessage(err.message || 'Could not copy the network URL.');
    }
  };

  // Gentle 5s polling while Admin views an active group so newly joined singers appear automatically
  useEffect(() => {
    if (!selectedGroupId || !isAdmin) return undefined;
    const grp = groups.find((g) => g.id === selectedGroupId);
    if (grp && grp.status === 'pending') return undefined;

    const timer = setInterval(() => {
      fetchGroupDetail(selectedGroupId).catch(() => {});
    }, 5000);
    return () => clearInterval(timer);
  }, [selectedGroupId, isAdmin, groups, fetchGroupDetail]);

  const activeMembers = (activeGroup?.members || []).filter((m) => m.status === 'active');
  const pendingMembers = (activeGroup?.members || []).filter((m) => m.status === 'pending');
  const groupShows = selectedGroupId ? showsByGroup[selectedGroupId] || [] : [];

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-zinc-100">Groups &amp; Shows</h1>
          <p className="text-sm text-zinc-400">
            Manage your band or kirtan group, approve members, and prepare shows for stage.
          </p>
        </div>
      </div>

      {isAdmin && import.meta.env.DEV && (
        <section className="flex flex-col gap-4 rounded-2xl border border-amber-500/25 bg-amber-500/5 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-3">
            <Wifi className="mt-0.5 h-5 w-5 shrink-0 text-amber-300" />
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-zinc-100">Share this host on your Wi-Fi</h2>
              <p className="mt-1 text-xs text-zinc-400">
                Give this current address to the singer and controller devices.
              </p>
              {lanUrls[0] ? (
                <code className="mt-2 block break-all text-sm text-amber-200">{lanUrls[0]}</code>
              ) : (
                <p className="mt-2 text-xs text-zinc-400">{lanUrlMessage || 'Finding this laptop’s Wi-Fi address…'}</p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={handleCopyLanUrl}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm font-medium text-amber-100 hover:bg-amber-500/20"
          >
            {copiedLanUrl ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            {copiedLanUrl ? 'Copied' : 'Copy network URL'}
          </button>
          {lanUrlMessage && lanUrls.length > 0 && (
            <p role="status" className="text-xs text-red-300 sm:basis-full">{lanUrlMessage}</p>
          )}
        </section>
      )}

      {(error || actionError) && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
          {actionError || error}
        </div>
      )}

      {joinMessage && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
          {joinMessage}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left column: Create, Join, and Group List */}
        <div className="lg:col-span-4 space-y-5">
          {/* Create Group */}
          <form
            onSubmit={handleCreateGroup}
            className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 space-y-3"
          >
            <h2 className="text-sm font-semibold text-zinc-200 flex items-center gap-2">
              <Plus className="h-4 w-4 text-amber-400" />
              Create New Group
            </h2>
            <div className="flex gap-2">
              <input
                type="text"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                placeholder="e.g. RitualBox"
                className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
                required
              />
              <button
                type="submit"
                disabled={loading}
                className="rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-400 transition-colors disabled:opacity-50"
              >
                Create
              </button>
            </div>
          </form>

          {/* Join Group */}
          <form
            onSubmit={handleJoinGroup}
            className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 space-y-3"
          >
            <h2 className="text-sm font-semibold text-zinc-200 flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-sky-400" />
              Join with 10-Char Code
            </h2>
            <div className="flex gap-2">
              <input
                type="text"
                value={joinCodeInput}
                onChange={(e) => setJoinCodeInput(formatJoinCodeInput(e.target.value))}
                placeholder="xxx-xxxx-xxx"
                maxLength={12}
                className="flex-1 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2 font-mono text-sm tracking-wider text-zinc-100 placeholder:text-zinc-600 focus:border-sky-500/60 focus:outline-none"
              />
              <button
                type="submit"
                disabled={loading}
                className="rounded-xl bg-zinc-800 px-4 py-2 text-sm font-medium text-zinc-100 hover:bg-zinc-700 transition-colors disabled:opacity-50"
              >
                Request
              </button>
            </div>
          </form>

          {/* Group List */}
          <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-zinc-200 flex items-center gap-2">
                <Users className="h-4 w-4 text-zinc-400" />
                Your Groups ({groups.length})
              </h2>
              <button
                type="button"
                onClick={handleRefreshAll}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200"
                title="Refresh groups"
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            </div>

            {groups.length === 0 ? (
              <p className="text-xs text-zinc-500 py-4 text-center">
                No groups yet. Create one or join with an invite code.
              </p>
            ) : (
              <div className="space-y-2">
                {groups.map((grp) => {
                  const isSelected = grp.id === selectedGroupId;
                  const isPending = grp.status === 'pending';
                  return (
                    <button
                      key={grp.id}
                      type="button"
                      onClick={() => {
                        if (grp.id === selectedGroupId) {
                          refreshSelectedGroup(grp.id);
                        } else {
                          setSelectedGroupId(grp.id);
                        }
                      }}
                      className={`w-full rounded-xl border p-3 text-left transition-all ${
                        isSelected
                          ? 'border-amber-500/50 bg-amber-500/10'
                          : 'border-zinc-800 bg-zinc-950/60 hover:border-zinc-700 hover:bg-zinc-900'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-sm text-zinc-100 truncate">
                          {grp.name}
                        </span>
                        {isPending ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] text-amber-300">
                            <Clock className="h-3 w-3" /> Pending
                          </span>
                        ) : (
                          <span
                            className={`rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize ${
                              ROLE_STYLES[grp.role] || 'bg-zinc-800 text-zinc-300 border-zinc-700'
                            }`}
                          >
                            {grp.role}
                          </span>
                        )}
                      </div>
                      {grp.joinCode && !isPending && (
                        <div className="mt-1.5 font-mono text-xs text-zinc-400">
                          Code: {formatCodeDisplay(grp.formattedJoinCode || grp.joinCode)}
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right column: Selected Group Detail (Shows + Members) */}
        <div className="lg:col-span-8 space-y-6">
          {!selectedGroupId ? (
            <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-900/30 p-12 text-center text-zinc-500">
              Select a group on the left to manage shows and members.
            </div>
          ) : groups.find((g) => g.id === selectedGroupId)?.status === 'pending' ? (
            <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-8 text-center space-y-2">
              <Clock className="h-8 w-8 text-amber-400 mx-auto" />
              <h2 className="text-lg font-semibold text-zinc-100">Pending Admin Approval</h2>
              <p className="text-sm text-zinc-300">
                A group Admin needs to approve your join request and assign your role before you can view shows.
              </p>
            </div>
          ) : (
            <>
              {/* Group Header & Join Code */}
              {activeGroup && (
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div>
                    <div className="flex items-center gap-2.5">
                      <h2 className="text-xl font-bold text-zinc-100">{activeGroup.name}</h2>
                      {myRole && (
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${
                            ROLE_STYLES[myRole] || ''
                          }`}
                        >
                          {myRole}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-zinc-400 mt-1">
                      {activeMembers.length} active member{activeMembers.length === 1 ? '' : 's'}
                    </p>
                  </div>

                  {activeGroup.joinCode && (
                    <div className="flex items-center gap-2 rounded-xl border border-zinc-800 bg-zinc-950 px-3 py-2">
                      <div>
                        <div className="text-[10px] uppercase tracking-wider text-zinc-500">
                          Invite Code
                        </div>
                        <div className="font-mono text-sm font-semibold tracking-wider text-amber-300">
                          {formatCodeDisplay(activeGroup.formattedJoinCode || activeGroup.joinCode)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyCode(activeGroup.formattedJoinCode || activeGroup.joinCode)
                        }
                        className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
                        title="Copy invite code"
                      >
                        {copiedCode ? (
                          <Check className="h-4 w-4 text-emerald-400" />
                        ) : (
                          <Copy className="h-4 w-4" />
                        )}
                      </button>
                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => rotateCode(activeGroup.id)}
                          className="rounded-lg p-2 text-zinc-400 hover:bg-zinc-800 hover:text-amber-300"
                          title="Rotate join code"
                        >
                          <RefreshCw className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}

              {/* Shows Section */}
              <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-base font-semibold text-zinc-100 flex items-center gap-2">
                    <Calendar className="h-4 w-4 text-amber-400" />
                    Shows
                  </h3>
                </div>

                {isEditorOrAdmin && (
                  <form
                    onSubmit={handleCreateShow}
                    className="flex flex-col sm:flex-row gap-2 rounded-xl border border-zinc-800 bg-zinc-950/60 p-3"
                  >
                    <input
                      type="text"
                      value={showTitle}
                      onChange={(e) => setShowTitle(e.target.value)}
                      placeholder="New show title (e.g. Pune Concert Dec 2026)"
                      className="flex-1 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-500/60 focus:outline-none"
                      required
                    />
                    <select
                      value={showMode}
                      onChange={(e) => setShowMode(e.target.value)}
                      className="rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 text-sm text-zinc-200 focus:border-amber-500/60 focus:outline-none"
                    >
                      <option value="cloud">Cloud Mode</option>
                      <option value="lan">Local Mode (LAN Host)</option>
                    </select>
                    <button
                      type="submit"
                      disabled={creatingShow}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-500 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-400 transition-colors disabled:opacity-50"
                    >
                      <Plus className="h-4 w-4" />
                      New Show
                    </button>
                  </form>
                )}

                {groupShows.length === 0 ? (
                  <p className="text-sm text-zinc-500 py-6 text-center">
                    No shows created yet in this group.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {groupShows.map((show) => (
                      <div
                        key={show.id}
                        className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-zinc-950/60 p-4 hover:border-zinc-700 transition-colors"
                      >
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Link
                              to={`/shows/${show.id}/lobby`}
                              className="text-base font-semibold text-zinc-100 hover:text-amber-300 transition-colors"
                            >
                              {show.title}
                            </Link>
                            <span
                              className={`rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize ${
                                SHOW_STATUS_STYLES[show.status] || SHOW_STATUS_STYLES.draft
                              }`}
                            >
                              {show.status}
                            </span>
                            <span className="inline-flex items-center gap-1 rounded-full border border-zinc-700 bg-zinc-800/80 px-2 py-0.5 text-[11px] text-zinc-300">
                              {show.sessionMode === 'lan' ? (
                                <>
                                  <Wifi className="h-3 w-3 text-amber-400" /> Local LAN
                                </>
                              ) : (
                                <>
                                  <Cloud className="h-3 w-3 text-sky-400" /> Cloud
                                </>
                              )}
                            </span>
                          </div>
                          <div className="text-xs text-zinc-400 mt-1">
                            Published version: v{show.contentVersion || 0}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          {isEditorOrAdmin && show.status !== 'live' && (
                            <Link
                              to={`/shows/${show.id}/editor`}
                              className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-800/80 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-zinc-700"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Edit Lyrics
                            </Link>
                          )}
                          <Link
                            to={`/shows/${show.id}/lobby`}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-800 px-3 py-1.5 text-xs font-medium text-zinc-100 hover:bg-zinc-700"
                          >
                            Show Lobby
                            <ChevronRight className="h-3.5 w-3.5" />
                          </Link>
                          {show.status === 'live' && (
                            <Link
                              to={`/shows/${show.id}/live`}
                              className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
                            >
                              <Radio className="h-3.5 w-3.5" />
                              Enter Live
                            </Link>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Admin Pending Approvals */}
              {isAdmin && pendingMembers.length > 0 && (
                <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 p-5 space-y-3">
                  <h3 className="text-base font-semibold text-amber-300 flex items-center gap-2">
                    <UserPlus className="h-4 w-4" />
                    Pending Join Requests ({pendingMembers.length})
                  </h3>
                  <div className="space-y-2">
                    {pendingMembers.map((member) => {
                      const chosenRole = pendingRoles[member.userId] || 'singer';
                      return (
                        <div
                          key={member.userId}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-500/20 bg-zinc-950/80 p-3"
                        >
                          <div>
                            <div className="text-sm font-medium text-zinc-100">{member.name}</div>
                            <div className="text-xs text-zinc-400">{member.email}</div>
                          </div>
                          <div className="flex items-center gap-2">
                            <select
                              value={chosenRole}
                              onChange={(e) =>
                                setPendingRoles((prev) => ({
                                  ...prev,
                                  [member.userId]: e.target.value,
                                }))
                              }
                              className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200"
                            >
                              <option value="singer">Singer</option>
                              <option value="editor">Editor</option>
                              <option value="admin">Admin</option>
                            </select>
                            <button
                              type="button"
                              onClick={() =>
                                approveMember(activeGroup.id, member.userId, chosenRole)
                              }
                              className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
                            >
                              Approve
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Active Members */}
              {activeGroup && (
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900/70 p-5 space-y-3">
                  <h3 className="text-base font-semibold text-zinc-100 flex items-center gap-2">
                    <Shield className="h-4 w-4 text-zinc-400" />
                    Group Members ({activeMembers.length})
                  </h3>
                  <div className="divide-y divide-zinc-800/80">
                    {activeMembers.map((member) => {
                      const isSelf = member.userId === user?.id;
                      return (
                        <div
                          key={member.userId}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
                        >
                          <div className="flex items-center gap-3">
                            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-zinc-800 text-xs font-semibold text-zinc-200">
                              {(member.name || member.email || 'M').charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <div className="text-sm font-medium text-zinc-100">
                                {member.name}{' '}
                                {isSelf && (
                                  <span className="text-xs text-zinc-500">(you)</span>
                                )}
                              </div>
                              <div className="text-xs text-zinc-400">{member.email}</div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            {isAdmin && !isSelf ? (
                              <>
                                <select
                                  value={member.role}
                                  onChange={(e) =>
                                    updateMemberRole(
                                      activeGroup.id,
                                      member.userId,
                                      e.target.value
                                    )
                                  }
                                  className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-200 capitalize"
                                  aria-label={`Role for ${member.name}`}
                                >
                                  <option value="singer">Singer</option>
                                  <option value="editor">Editor</option>
                                  <option value="admin">Admin</option>
                                </select>
                                <button
                                  type="button"
                                  onClick={() => removeMember(activeGroup.id, member.userId)}
                                  className="rounded-lg p-1.5 text-zinc-400 hover:bg-red-500/15 hover:text-red-300"
                                  title="Remove member & revoke access"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              </>
                            ) : (
                              <span
                                className={`rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${
                                  ROLE_STYLES[member.role] || ''
                                }`}
                              >
                                {member.role}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
