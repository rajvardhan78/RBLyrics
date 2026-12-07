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
import { ControllerBar } from '../components/show/ControllerBar';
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
    controllerUserId,
    controllerUserName,
    controllerDeviceId,
    activeCue,
    lastPositionAttribution,
    presence,
    followState,
    isDetached,
    pinnedDetached,
    lastUserInteractionAt,
    connectToShow,
    startShow,
    endShow,
    setPosition,
    requestSharedPosition,
    sendCue,
    clearCue,
    handOffControl,
    assignController,
    takeControl,
    markUserInteraction,
    detachLocally,
    jumpToLive,
    setCurrentUserId,
  } = useLiveStore();

  const {
    theme,
    lyricFontSize,
    fontFamily,
    autoCatchUpDelaySec,
    artistSyncScroll,
    setTheme,
    increaseFontSize,
    decreaseFontSize,
    setFontFamily,
    setAutoCatchUpDelaySec,
    setArtistSyncScroll,
  } = useSettingsStore();

  const [settingsOpen, setSettingsOpen] = useState(false);
  const [headerVisible, setHeaderVisible] = useState(true);
  const [offlineReaderOpened, setOfflineReaderOpened] = useState(false);
  const [isArmed, setIsArmed] = useState(false);
  const hasBeenLiveRef = useRef(false);
  const headerHideTimerRef = useRef(null);

  const myDeviceId = getLocalDeviceId();
  const myUserId = user?.id || null;

  useEffect(() => {
    if (myUserId) {
      setCurrentUserId(myUserId);
    }
  }, [myUserId, setCurrentUserId]);

  // Track if session has entered live mode so a network drop never returns to Waiting screen
  useEffect(() => {
    if (liveStatus === 'live') {
      hasBeenLiveRef.current = true;
    } else if (liveStatus === 'ended') {
      hasBeenLiveRef.current = false;
    }
  }, [liveStatus]);

  // Load Dexie cached snapshot first (works 100% offline), then fetch & connect SignalR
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

  // If online and server's published contentVersion is newer than our cached Dexie snapshot, refresh it
  useEffect(() => {
    if (!showId || connectionState !== 'connected' || !liveContentVersion) return;
    const cachedVersion = preparedShow?.snapshot?.contentVersion ?? 0;
    if (cachedVersion !== liveContentVersion) {
      prepareDevice(showId).catch(() => {});
    }
  }, [showId, connectionState, liveContentVersion, preparedShow?.snapshot?.contentVersion, prepareDevice]);

  // Resolve authoritative songs list: prefer prepared snapshot matching liveContentVersion, fallback to activeShow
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
  const effectiveVersion = liveContentVersion || preparedShow?.snapshot?.contentVersion || activeShow?.contentVersion || null;

  // Determine role and controller authority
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
  const isActiveController = Boolean(
    controllerUserId &&
      controllerDeviceId &&
      myUserId &&
      controllerUserId === myUserId &&
      controllerDeviceId === myDeviceId
  );
  const canControlShow = isAdmin || isActiveController;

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

  // Header auto-hide during live performance
  const revealHeader = useCallback(() => {
    setHeaderVisible(true);
    clearTimeout(headerHideTimerRef.current);
    headerHideTimerRef.current = setTimeout(() => {
      setHeaderVisible(false);
    }, 4000);
  }, []);

  useEffect(() => {
    if (!isInReader) return undefined;
    revealHeader();
    return () => clearTimeout(headerHideTimerRef.current);
  }, [isInReader, revealHeader]);

  // Auto-catch-up timer when detached (default 10s, minimum 2s after last user interaction)
  useEffect(() => {
    if (
      !isInReader ||
      !isDetached ||
      pinnedDetached ||
      connectionState !== 'connected' ||
      autoCatchUpDelaySec <= 0
    ) {
      return undefined;
    }

    const delayMs = Math.max(2000, autoCatchUpDelaySec * 1000);
    const elapsedSinceTouch = Date.now() - lastUserInteractionAt;
    const waitMs = Math.max(2000 - elapsedSinceTouch, delayMs - elapsedSinceTouch, 200);

    const timer = setTimeout(() => {
      // Double check user did not interact in the last 2s
      if (Date.now() - useLiveStore.getState().lastUserInteractionAt >= 2000) {
        jumpToLive();
      }
    }, waitMs);

    return () => clearTimeout(timer);
  }, [
    isInReader,
    isDetached,
    pinnedDetached,
    connectionState,
    autoCatchUpDelaySec,
    lastUserInteractionAt,
    jumpToLive,
  ]);

  const currentSongIndex = useMemo(() => {
    const idx = songs.findIndex((s) => s.id === liveSongId);
    return idx >= 0 ? idx : 0;
  }, [songs, liveSongId]);

  const currentSong = songs[currentSongIndex] || null;

  const moveControllerPosition = useCallback(
    async (target) => {
      if (!target || connectionState !== 'connected') return;
      await setPosition(target.songId, target.blockId).catch(() => {});
    },
    [connectionState, setPosition]
  );

  const handleNextLine = useCallback(() => {
    const target =
      findNextLinePosition(songs, liveSongId, liveBlockId, 1) ||
      (songs[0] ? { songId: songs[0].id, blockId: getFirstNavigableBlockId(songs[0]) } : null);
    if (target?.blockId) moveControllerPosition(target);
  }, [songs, liveSongId, liveBlockId, moveControllerPosition]);

  const handlePrevLine = useCallback(() => {
    const target = findNextLinePosition(songs, liveSongId, liveBlockId, -1);
    if (target?.blockId) moveControllerPosition(target);
  }, [songs, liveSongId, liveBlockId, moveControllerPosition]);

  const handleNextSection = useCallback(() => {
    const target = findNextSectionPosition(songs, liveSongId, liveBlockId, 1);
    if (target?.blockId) moveControllerPosition(target);
  }, [songs, liveSongId, liveBlockId, moveControllerPosition]);

  const handlePrevSection = useCallback(() => {
    const target = findNextSectionPosition(songs, liveSongId, liveBlockId, -1);
    if (target?.blockId) moveControllerPosition(target);
  }, [songs, liveSongId, liveBlockId, moveControllerPosition]);

  const handleNextSong = useCallback(() => {
    const target = findNextSongPosition(songs, liveSongId, 1);
    if (target?.blockId) moveControllerPosition(target);
  }, [songs, liveSongId, moveControllerPosition]);

  // Keyboard shortcuts for Controller / Admin (plus foot-pedal support)
  useEffect(() => {
    if (!isInReader || !canControlShow || settingsOpen) return undefined;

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
    canControlShow,
    settingsOpen,
    connectionState,
    handleNextLine,
    handlePrevLine,
    handleNextSection,
    handlePrevSection,
    handleNextSong,
    sendCue,
  ]);

  const handleArtistStep = async (direction) => {
    if (connectionState !== 'connected') return;
    const target = findNextLinePosition(songs, liveSongId, liveBlockId, direction);
    if (target?.blockId) {
      await requestSharedPosition(target.songId, target.blockId).catch(() => {});
    }
  };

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
        canControlShow={canControlShow}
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
      onMouseMove={revealHeader}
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
        controllerUserName={controllerUserName}
        isActiveController={isActiveController}
        isAdmin={isAdmin}
        lastPositionAttribution={lastPositionAttribution}
        artistSyncScroll={artistSyncScroll}
        isVisible={headerVisible}
        theme={theme}
        onOpenSettings={() => setSettingsOpen(true)}
        onReveal={revealHeader}
      />

      <LyricsReader
        songs={songs}
        liveSongId={liveSongId || songs[0]?.id || null}
        liveBlockId={liveBlockId || getFirstNavigableBlockId(songs[0])}
        connectionState={connectionState}
        followState={followState}
        isDetached={isDetached}
        lastUserInteractionAt={lastUserInteractionAt}
        canControlShow={canControlShow}
        artistSyncScroll={artistSyncScroll}
        theme={theme}
        lyricFontSize={lyricFontSize}
        fontFamily={fontFamily}
        onUserInteraction={markUserInteraction}
        onDetachLocally={detachLocally}
        onJumpToLive={jumpToLive}
        onControllerSelectBlock={setPosition}
        onRequestSharedPosition={requestSharedPosition}
        onRevealHeader={revealHeader}
      />

      <ControllerBar
        canControlShow={canControlShow}
        artistSyncScroll={artistSyncScroll}
        connectionState={connectionState}
        presence={presence}
        activeCue={activeCue}
        theme={theme}
        onPrevSection={handlePrevSection}
        onPrevLine={handlePrevLine}
        onNextLine={handleNextLine}
        onNextSection={handleNextSection}
        onNextSong={handleNextSong}
        onSendCue={sendCue}
        onClearCue={clearCue}
        onToggleArtistSyncScroll={setArtistSyncScroll}
        onArtistPrevLine={() => handleArtistStep(-1)}
        onArtistNextLine={() => handleArtistStep(1)}
      />

      <CueStrip activeCue={activeCue} theme={theme} />

      <SettingsDrawer
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        theme={theme}
        lyricFontSize={lyricFontSize}
        fontFamily={fontFamily}
        autoCatchUpDelaySec={autoCatchUpDelaySec}
        artistSyncScroll={artistSyncScroll}
        wakeLockStatus={wakeLockStatus}
        isFullscreen={isFullscreen}
        isAdmin={isAdmin}
        isActiveController={isActiveController}
        canControlShow={canControlShow}
        controllerUserName={controllerUserName}
        controllerDeviceId={controllerDeviceId}
        presence={presence}
        connectionState={connectionState}
        onSetTheme={setTheme}
        onIncreaseFont={increaseFontSize}
        onDecreaseFont={decreaseFontSize}
        onSetFontFamily={setFontFamily}
        onSetAutoCatchUpDelay={setAutoCatchUpDelaySec}
        onSetArtistSyncScroll={setArtistSyncScroll}
        onAcquireWakeLock={acquireWakeLock}
        onToggleFullscreen={toggleFullscreen}
        onTakeControl={takeControl}
        onAssignController={assignController}
        onHandOffControl={handOffControl}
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
