import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useAuthStore } from '../stores/authStore';
import { useGroupStore } from '../stores/groupStore';
import { useLiveStore } from '../stores/liveStore';
import { useSettingsStore } from '../stores/settingsStore';
import { useShowStore } from '../stores/showStore';
import { getLocalDeviceId } from '../services/auth';
import {
  DEFAULT_CUE_PRESETS,
  findNextLinePosition,
  findNextSectionPosition,
  findNextSongPosition,
  getFirstNavigableBlockId,
} from '../components/show/showStyles';
import { useWakeLock } from '../components/show/useWakeLock';
import { WaitingForShow } from '../components/show/WaitingForShow';
import { ShowHeader } from '../components/show/ShowHeader';
import { LyricsReader } from '../components/show/LyricsReader';
import { CueStrip } from '../components/show/CueStrip';
import { SettingsDrawer } from '../components/show/SettingsDrawer';

export function ShowModePage() {
  const { showId } = useParams();
  const navigate = useNavigate();

  const user = useAuthStore((s) => s.user);
  const activeGroup = useGroupStore((s) => s.activeGroup);
  const {
    activeShow,
    preparedShow,
    fetchShow,
    loadPreparedShow,
    prepareDevice,
  } = useShowStore();

  const {
    connectionState,
    status: liveStatus,
    contentVersion: liveContentVersion,
    songId: liveSongId,
    blockId: liveBlockId,
    blockProgress: liveBlockProgress,
    scrollProgress: liveScrollProgress,
    seq: liveSeq,
    senderDeviceId,
    activeCue,
    lastPositionAttribution,
    presence,
    followState,
    connectToShow,
    startShow,
    endShow,
    setPosition,
    sendCue,
    clearCue,
    setCurrentUserId,
  } = useLiveStore();

  const {
    theme,
    lyricFontSize,
    fontFamily,
    setTheme,
    increaseFontSize,
    decreaseFontSize,
    setFontFamily,
  } = useSettingsStore();

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [offlineReaderOpened, setOfflineReaderOpened] = useState(false);
  const [isArmed, setIsArmed] = useState(false);
  const hasBeenLiveRef = useRef(false);

  const myDeviceId = getLocalDeviceId();
  const myUserId = user?.id || null;

  useEffect(() => {
    if (myUserId) {
      setCurrentUserId(myUserId);
    }
  }, [myUserId, setCurrentUserId]);

  useEffect(() => {
    if (liveStatus === 'live') {
      hasBeenLiveRef.current = true;
    } else if (liveStatus === 'ended') {
      hasBeenLiveRef.current = false;
    }
  }, [liveStatus]);

  useEffect(() => {
    if (!showId) return undefined;
    let cancelled = false;

    const boot = async () => {
      const prepared = await loadPreparedShow(showId).catch(() => null);
      if (cancelled) return;

      await fetchShow(showId).catch(() => null);
      if (cancelled) return;

      const passToken = prepared?.showPass?.token || null;
      await connectToShow(showId, passToken).catch(() => {
        // Offline mode continues cleanly from Dexie snapshot
      });
    };

    boot();
    return () => {
      cancelled = true;
    };
  }, [showId, loadPreparedShow, fetchShow, connectToShow]);

  useEffect(() => {
    if (!showId || connectionState !== 'connected' || !liveContentVersion) return;
    const cachedVersion = preparedShow?.snapshot?.contentVersion ?? 0;
    if (cachedVersion !== liveContentVersion) {
      prepareDevice(showId).catch(() => {});
    }
  }, [showId, connectionState, liveContentVersion, preparedShow?.snapshot?.contentVersion, prepareDevice]);

  const songs = useMemo(() => {
    const snapSongs = preparedShow?.snapshot?.songs;
    const activeSongs = activeShow?.songs;
    if (Array.isArray(snapSongs) && snapSongs.length > 0) {
      return [...snapSongs].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    }
    if (Array.isArray(activeSongs) && activeSongs.length > 0) {
      return [...activeSongs].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    }
    return [];
  }, [preparedShow?.snapshot?.songs, activeShow?.songs]);

  const showTitle = preparedShow?.snapshot?.title || activeShow?.title || 'Sangat Live';
  const effectiveVersion =
    liveContentVersion ||
    preparedShow?.snapshot?.contentVersion ||
    activeShow?.contentVersion ||
    null;

  const passRole = preparedShow?.showPass?.raw?.role || preparedShow?.showPass?.role;
  const myRole = useMemo(() => {
    const fromPresence = presence.find(
      (p) => p.deviceId === myDeviceId || (myUserId && p.userId === myUserId)
    )?.role;
    if (fromPresence) return fromPresence;
    if (passRole) return passRole;
    const fromGroup = activeGroup?.members?.find((m) => m.userId === myUserId)?.role;
    return fromGroup || 'singer';
  }, [presence, myDeviceId, myUserId, passRole, activeGroup?.members]);

  const isAdmin = myRole === 'admin';
  const isInReader = liveStatus === 'live' || hasBeenLiveRef.current || offlineReaderOpened;

  const {
    wakeLockStatus,
    isFullscreen,
    acquireWakeLock,
    toggleFullscreen,
    armDevice,
  } = useWakeLock({ active: isInReader });

  const handleArmDevice = async () => {
    await armDevice();
    setIsArmed(true);
  };

  const currentSongIndex = useMemo(() => {
    const idx = songs.findIndex((s) => s.id === liveSongId);
    return idx >= 0 ? idx : 0;
  }, [songs, liveSongId]);

  const currentSong = songs[currentSongIndex] || null;

  const syncToTarget = useCallback(
    async (target) => {
      if (!target || connectionState !== 'connected') return;
      await setPosition(target.songId, target.blockId, 0, 0).catch(() => {});
    },
    [connectionState, setPosition]
  );

  const handleNextLine = useCallback(() => {
    const target =
      findNextLinePosition(songs, liveSongId, liveBlockId, 1) ||
      (songs[0] ? { songId: songs[0].id, blockId: getFirstNavigableBlockId(songs[0]) } : null);
    if (target?.blockId) syncToTarget(target);
  }, [songs, liveSongId, liveBlockId, syncToTarget]);

  const handlePrevLine = useCallback(() => {
    const target = findNextLinePosition(songs, liveSongId, liveBlockId, -1);
    if (target?.blockId) syncToTarget(target);
  }, [songs, liveSongId, liveBlockId, syncToTarget]);

  const handleNextSection = useCallback(() => {
    const target = findNextSectionPosition(songs, liveSongId, liveBlockId, 1);
    if (target?.blockId) syncToTarget(target);
  }, [songs, liveSongId, liveBlockId, syncToTarget]);

  const handlePrevSection = useCallback(() => {
    const target = findNextSectionPosition(songs, liveSongId, liveBlockId, -1);
    if (target?.blockId) syncToTarget(target);
  }, [songs, liveSongId, liveBlockId, syncToTarget]);

  const handleNextSong = useCallback(() => {
    const target = findNextSongPosition(songs, liveSongId, 1);
    if (target?.blockId) syncToTarget(target);
  }, [songs, liveSongId, syncToTarget]);

  const handlePrevSong = useCallback(() => {
    const target = findNextSongPosition(songs, liveSongId, -1);
    if (target?.blockId) syncToTarget(target);
  }, [songs, liveSongId, syncToTarget]);

  // Keyboard shortcuts available to all approved participants in Show Mode
  useEffect(() => {
    if (!isInReader || settingsOpen) return undefined;

    const onKeyDown = (e) => {
      const tag = e.target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target?.isContentEditable) {
        return;
      }

      if (e.ctrlKey && e.key === 'ArrowRight') {
        e.preventDefault();
        handleNextSection();
        return;
      }
      if (e.ctrlKey && e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePrevSection();
        return;
      }
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
        e.preventDefault();
        handleNextLine();
        return;
      }
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        handlePrevLine();
        return;
      }
      if (e.key === 'n' || e.key === 'N') {
        e.preventDefault();
        handleNextSong();
        return;
      }
      if (/^[1-9]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const preset = DEFAULT_CUE_PRESETS.find((p) => p.key === e.key);
        if (preset && connectionState === 'connected') {
          e.preventDefault();
          sendCue({ text: preset.text, targetDeviceIds: [], ttlSeconds: 6 }).catch(() => {});
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    isInReader,
    settingsOpen,
    connectionState,
    handleNextLine,
    handlePrevLine,
    handleNextSection,
    handlePrevSection,
    handleNextSong,
    sendCue,
  ]);

  if (!isInReader) {
    return (
      <WaitingForShow
        showTitle={showTitle}
        contentVersion={effectiveVersion}
        songCount={songs.length}
        connectionState={connectionState}
        followState={followState}
        liveStatus={liveStatus}
        presence={presence}
        canControlShow={isAdmin}
        isArmed={isArmed}
        isFullscreen={isFullscreen}
        wakeLockStatus={wakeLockStatus}
        hasCachedSnapshot={songs.length > 0}
        theme={theme}
        onArmDevice={handleArmDevice}
        onStartShow={startShow}
        onOpenOfflineReader={() => setOfflineReaderOpened(true)}
        onBackToLobby={() => navigate(`/shows/${showId}/lobby`)}
      />
    );
  }

  return (
    <div
      className={`h-screen w-screen overflow-hidden flex flex-col select-none ${
        theme === 'light' ? 'bg-slate-50 text-slate-900' : 'bg-zinc-950 text-zinc-100'
      }`}
    >
      <ShowHeader
        songTitle={currentSong?.title || showTitle}
        songIndex={currentSongIndex}
        songCount={songs.length}
        contentVersion={effectiveVersion}
        connectionState={connectionState}
        followState={followState}
        lastPositionAttribution={lastPositionAttribution}
        presence={presence}
        activeCue={activeCue}
        theme={theme}
        onPrevSong={handlePrevSong}
        onNextSong={handleNextSong}
        onSendCue={sendCue}
        onClearCue={clearCue}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <LyricsReader
        songs={songs}
        liveSongId={liveSongId || songs[0]?.id || null}
        liveBlockId={liveBlockId || getFirstNavigableBlockId(songs[0])}
        liveBlockProgress={liveBlockProgress}
        liveScrollProgress={liveScrollProgress}
        liveSeq={liveSeq}
        senderDeviceId={senderDeviceId}
        myDeviceId={myDeviceId}
        connectionState={connectionState}
        theme={theme}
        lyricFontSize={lyricFontSize}
        fontFamily={fontFamily}
        onSyncScroll={setPosition}
      />

      <CueStrip activeCue={activeCue} theme={theme} />

      <SettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        theme={theme}
        lyricFontSize={lyricFontSize}
        fontFamily={fontFamily}
        wakeLockStatus={wakeLockStatus}
        isFullscreen={isFullscreen}
        isAdmin={isAdmin}
        connectionState={connectionState}
        activeCue={activeCue}
        onSetTheme={setTheme}
        onIncreaseFont={increaseFontSize}
        onDecreaseFont={decreaseFontSize}
        onSetFontFamily={setFontFamily}
        onAcquireWakeLock={acquireWakeLock}
        onToggleFullscreen={toggleFullscreen}
        onSendCue={sendCue}
        onClearCue={clearCue}
        onEndShow={endShow}
        onExitShowMode={() => {
          setSettingsOpen(false);
          navigate(`/shows/${showId}/lobby`);
        }}
      />
    </div>
  );
}

export default ShowModePage;
