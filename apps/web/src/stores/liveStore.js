import { create } from 'zustand';
import { showHub } from '../services/signalr';
import { getLocalDeviceId } from '../services/auth';

let hubWired = false;

export const useLiveStore = create((set, get) => {
  function wireHubOnce() {
    if (hubWired) return;
    hubWired = true;

    showHub.onConnectionStateChange((connectionState) => {
      set((state) => {
        let followState = state.followState;
        if (connectionState === 'disconnected') {
          followState = 'offline';
        } else if (connectionState === 'reconnecting') {
          followState = 'catching_up';
        } else if (connectionState === 'connected') {
          followState = state.isDetached ? 'detached' : 'following';
        }
        return { connectionState, followState };
      });
    });

    showHub.on('StateSnapshot', (snap) => {
      if (!snap) return;
      const state = get();
      const now = Date.now();
      const recentlyInteracted = now - state.lastUserInteractionAt < 2000;
      const isCueValid =
        snap.activeCue && (!snap.activeCue.expiresAt || new Date(snap.activeCue.expiresAt).getTime() > now);

      set({
        showId: snap.showId,
        status: snap.status || 'idle',
        sessionMode: snap.sessionMode || 'cloud',
        contentVersion: snap.contentVersion ?? null,
        songId: snap.songId ?? null,
        blockId: snap.blockId ?? null,
        blockProgress: typeof snap.blockProgress === 'number' ? snap.blockProgress : 0,
        scrollProgress: typeof snap.scrollProgress === 'number' ? snap.scrollProgress : 0,
        senderDeviceId: snap.senderDeviceId ?? null,
        seq: typeof snap.seq === 'number' ? snap.seq : 0,
        controllerUserId: snap.controllerUserId ?? null,
        controllerUserName: snap.controllerUserName ?? null,
        controllerDeviceId: snap.controllerDeviceId ?? null,
        controllerEpoch: typeof snap.controllerEpoch === 'number' ? snap.controllerEpoch : 0,
        activeCue: isCueValid ? snap.activeCue : null,
        presence: Array.isArray(snap.presence) ? snap.presence : [],
        readiness: Array.isArray(snap.readiness) ? snap.readiness : [],
        followState: state.isDetached || recentlyInteracted ? 'detached' : 'following',
      });
    });

    showHub.on('PositionChanged', (evt) => {
      if (!evt) return;
      const state = get();
      // Ignore stale or duplicate sequence numbers
      if (typeof evt.seq === 'number' && evt.seq <= state.seq) {
        return;
      }

      const myUserId = state.currentUserId;
      const isMySharedRequest =
        evt.source === 'shared_request' && myUserId && evt.requestedByUserId === myUserId;

      set({
        songId: evt.songId,
        blockId: evt.blockId,
        blockProgress: typeof evt.blockProgress === 'number' ? evt.blockProgress : 0,
        scrollProgress: typeof evt.scrollProgress === 'number' ? evt.scrollProgress : 0,
        senderDeviceId: evt.senderDeviceId ?? null,
        seq: evt.seq,
        lastPositionAttribution: {
          source: evt.source,
          requestedByUserId: evt.requestedByUserId,
          requestedByName: evt.requestedByName,
          senderDeviceId: evt.senderDeviceId ?? null,
          updatedAt: evt.updatedAt,
        },
        // If this user initiated the shared request, return them to Live-Following
        ...(isMySharedRequest
          ? { isDetached: false, pinnedDetached: false, followState: 'following' }
          : {}),
      });
    });

    showHub.on('ShowStarted', (evt) => {
      if (!evt) return;
      set({
        showId: evt.showId,
        status: 'live',
        songId: evt.songId,
        blockId: evt.blockId,
        seq: typeof evt.seq === 'number' ? evt.seq : 0,
        contentVersion: evt.contentVersion ?? get().contentVersion,
        controllerUserId: evt.controllerUserId ?? get().controllerUserId,
        controllerDeviceId: evt.controllerDeviceId ?? get().controllerDeviceId,
        controllerEpoch: typeof evt.controllerEpoch === 'number' ? evt.controllerEpoch : get().controllerEpoch,
        isDetached: false,
        pinnedDetached: false,
        followState: 'following',
        autoNavigateTarget: `/shows/${evt.showId}/live`,
        endedRedirectTarget: null,
      });
    });

    showHub.on('ShowEnded', (evt) => {
      set({
        status: 'ended',
        activeCue: null,
        endedRedirectTarget: evt?.showId ? `/shows/${evt.showId}/lobby` : null,
      });
    });

    showHub.on('CueFlashed', (cue) => {
      set({ activeCue: cue });
    });

    showHub.on('CueCleared', () => {
      set({ activeCue: null });
    });

    showHub.on('ControllerChanged', (evt) => {
      if (!evt) return;
      set({
        controllerUserId: evt.controllerUserId ?? null,
        controllerUserName: evt.controllerUserName ?? null,
        controllerDeviceId: evt.controllerDeviceId ?? null,
        controllerEpoch: typeof evt.controllerEpoch === 'number' ? evt.controllerEpoch : get().controllerEpoch,
      });
    });

    showHub.on('PresenceChanged', (evt) => {
      if (!evt) return;
      set({ presence: Array.isArray(evt.presence) ? evt.presence : [] });
    });

    showHub.on('DeviceReadinessChanged', (evt) => {
      if (!evt?.readiness) return;
      set((state) => {
        const list = [...state.readiness];
        const idx = list.findIndex((r) => r.deviceId === evt.readiness.deviceId);
        if (idx >= 0) list[idx] = evt.readiness;
        else list.push(evt.readiness);
        return { readiness: list };
      });
    });

    showHub.on('AccessRevoked', (evt) => {
      set({
        accessRevokedReason: evt?.reason || 'Your access to this group/show was revoked.',
      });
      showHub.disconnect().catch(() => {});
    });
  }

  return {
    connectionState: 'disconnected',
    showId: null,
    currentUserId: null,
    status: 'idle', // 'idle' | 'live' | 'ended'
    sessionMode: 'cloud',
    contentVersion: null,
    songId: null,
    blockId: null,
    blockProgress: 0,
    scrollProgress: 0,
    senderDeviceId: null,
    seq: 0,
    controllerUserId: null,
    controllerUserName: null,
    controllerDeviceId: null,
    controllerEpoch: 0,
    activeCue: null,
    lastPositionAttribution: null,
    presence: [],
    readiness: [],
    followState: 'offline', // 'following' | 'detached' | 'offline' | 'catching_up'
    isDetached: false,
    pinnedDetached: false,
    lastUserInteractionAt: 0,
    autoNavigateTarget: null,
    endedRedirectTarget: null,
    accessRevokedReason: null,
    error: null,

    setCurrentUserId: (userId) => set({ currentUserId: userId }),

    connectToShow: async (showId, showPassToken = null) => {
      wireHubOnce();
      set({ showId, error: null, accessRevokedReason: null });
      try {
        await showHub.connect(showId, showPassToken);
        await showHub.requestState(showId).catch(() => {});
      } catch (err) {
        set({ error: err.message || 'Failed to connect to live show', followState: 'offline' });
        throw err;
      }
    },

    disconnectFromShow: async () => {
      await showHub.disconnect();
      set({
        showId: null,
        connectionState: 'disconnected',
        followState: 'offline',
      });
    },

    requestState: () => {
      const { showId } = get();
      if (!showId) return Promise.resolve();
      return showHub.requestState(showId);
    },

    startShow: () => {
      const { showId } = get();
      return showHub.startShow(showId);
    },

    endShow: () => {
      const { showId } = get();
      return showHub.endShow(showId);
    },

    setPosition: (songId, blockId, blockProgress = 0, scrollProgress = 0) => {
      const { showId, controllerEpoch } = get();
      const myDeviceId = getLocalDeviceId();
      return showHub.setPosition({
        showId,
        songId,
        blockId,
        blockProgress,
        scrollProgress,
        senderDeviceId: myDeviceId,
        controllerEpoch: controllerEpoch ?? 0,
      });
    },

    requestSharedPosition: (songId, blockId, blockProgress = 0, scrollProgress = 0) => {
      const { showId } = get();
      const myDeviceId = getLocalDeviceId();
      return showHub.requestSharedPosition({
        showId,
        songId,
        blockId,
        blockProgress,
        scrollProgress,
        senderDeviceId: myDeviceId,
      });
    },

    sendCue: ({ text, icon = null, targetDeviceIds = [], ttlSeconds = 6 }) => {
      const { showId, controllerEpoch } = get();
      return showHub.sendCue({
        showId,
        text,
        icon,
        targetDeviceIds,
        ttlSeconds,
        controllerEpoch,
      });
    },

    clearCue: () => {
      const { showId, controllerEpoch } = get();
      return showHub.clearCue({ showId, controllerEpoch });
    },

    handOffControl: (targetUserId, targetDeviceId) => {
      const { showId, controllerEpoch } = get();
      return showHub.handOffControl({
        showId,
        targetUserId,
        targetDeviceId,
        controllerEpoch,
      });
    },

    assignController: (targetUserId, targetDeviceId) => {
      const { showId } = get();
      return showHub.assignController({ showId, targetUserId, targetDeviceId });
    },

    takeControl: (deviceId) => {
      const { showId } = get();
      return showHub.takeControl({ showId, deviceId });
    },

    setDeviceReadiness: (payload) => {
      const { showId } = get();
      return showHub.setDeviceReadiness({ showId, ...payload });
    },

    markUserInteraction: () => {
      set({ lastUserInteractionAt: Date.now() });
    },

    detachLocally: (pinned = false) => {
      set({
        isDetached: true,
        pinnedDetached: pinned,
        lastUserInteractionAt: Date.now(),
        followState: get().connectionState === 'connected' ? 'detached' : 'offline',
      });
    },

    jumpToLive: () => {
      set({
        isDetached: false,
        pinnedDetached: false,
        followState: get().connectionState === 'connected' ? 'following' : 'offline',
      });
    },

    clearAutoNavigate: () => set({ autoNavigateTarget: null }),
    clearEndedRedirect: () => set({ endedRedirectTarget: null }),
    clearError: () => set({ error: null }),
  };
});
