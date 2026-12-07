import { create } from 'zustand';
import { showsApi, songsApi, APP_VERSION } from '../services/api';
import { getDeviceName, getLocalDeviceId, getPlatform, normalizeNfc } from '../services/auth';
import {
  getChecklist,
  getPreparedShow,
  saveChecklist,
  savePreparedShow,
} from '../services/db';

export const DEFAULT_CHECKLIST = {
  dnd: false,
  wifiOrAirplane: false,
  screenTimeout: false,
  batteryOver50: false,
  pwaOrApp: false,
  orientationLock: false,
  screenPinning: false,
};

export function isChecklistComplete(items) {
  if (!items) return false;
  return Object.keys(DEFAULT_CHECKLIST).every((k) => Boolean(items[k]));
}

function normalizeBlocksNfc(blocks) {
  if (!Array.isArray(blocks)) return [];
  return blocks.map((b) => ({
    ...b,
    text: typeof b.text === 'string' ? normalizeNfc(b.text) : '',
    html: typeof b.html === 'string' ? normalizeNfc(b.html) : b.html ?? null,
  }));
}

export const useShowStore = create((set, get) => ({
  showsByGroup: {},
  activeShow: null,
  preparedShow: null, // { snapshot, showPass }
  checklist: { ...DEFAULT_CHECKLIST },
  readinessList: [],
  loading: false,
  saveStatus: 'idle', // 'idle' | 'saving' | 'saved' | 'error'
  error: null,

  fetchGroupShows: async (groupId) => {
    set({ loading: true, error: null });
    try {
      const shows = await showsApi.listForGroup(groupId);
      set((state) => ({
        showsByGroup: { ...state.showsByGroup, [groupId]: shows || [] },
        loading: false,
      }));
      return shows;
    } catch (err) {
      set({ loading: false, error: err.message || 'Failed to load shows' });
      throw err;
    }
  },

  createShow: async (groupId, { title, sessionMode = 'cloud' }) => {
    const created = await showsApi.create(groupId, {
      title: normalizeNfc(title),
      sessionMode,
    });
    set((state) => {
      const existing = state.showsByGroup[groupId] || [];
      return {
        showsByGroup: { ...state.showsByGroup, [groupId]: [created, ...existing] },
      };
    });
    return created;
  },

  fetchShow: async (showId) => {
    set({ loading: true, error: null });
    try {
      const show = await showsApi.get(showId);
      set({ activeShow: show, loading: false });
      return show;
    } catch (err) {
      // Fallback to Dexie cached prepared show when offline
      const cached = await getPreparedShow(showId).catch(() => null);
      if (cached?.snapshot) {
        const offlineShow = {
          id: cached.snapshot.showId,
          groupId: cached.snapshot.groupId,
          title: cached.snapshot.title,
          status: 'ready',
          contentVersion: cached.snapshot.contentVersion,
          sessionMode: cached.snapshot.sessionMode || 'cloud',
          publishedAt: cached.snapshot.publishedAt,
          songs: (cached.snapshot.songs || []).map((s) => ({
            ...s,
            content: s.blocks || s.content || [],
          })),
          isOfflineCached: true,
        };
        set({ activeShow: offlineShow, preparedShow: cached, loading: false });
        return offlineShow;
      }
      set({ loading: false, error: err.message || 'Failed to load show' });
      throw err;
    }
  },

  updateShow: async (showId, payload) => {
    const updated = await showsApi.update(showId, {
      ...payload,
      ...(payload.title !== undefined ? { title: normalizeNfc(payload.title) } : {}),
    });
    set((state) => ({
      activeShow: state.activeShow?.id === showId ? { ...state.activeShow, ...updated } : state.activeShow,
    }));
    return updated;
  },

  deleteShow: async (showId, groupId) => {
    await showsApi.remove(showId);
    set((state) => ({
      activeShow: state.activeShow?.id === showId ? null : state.activeShow,
      showsByGroup: groupId
        ? {
            ...state.showsByGroup,
            [groupId]: (state.showsByGroup[groupId] || []).filter((s) => s.id !== showId),
          }
        : state.showsByGroup,
    }));
  },

  createSong: async (showId, { title, content = [] }) => {
    const song = await songsApi.create(showId, {
      title: normalizeNfc(title),
      content: normalizeBlocksNfc(content),
    });
    set((state) => {
      if (!state.activeShow || state.activeShow.id !== showId) return state;
      const songs = [...(state.activeShow.songs || []), song];
      return { activeShow: { ...state.activeShow, songs } };
    });
    return song;
  },

  reorderSongs: async (showId, songIds) => {
    const reordered = await songsApi.reorder(showId, songIds);
    set((state) => {
      if (!state.activeShow || state.activeShow.id !== showId) return state;
      return { activeShow: { ...state.activeShow, songs: reordered } };
    });
    return reordered;
  },

  updateSong: async (songId, { title, content }) => {
    set({ saveStatus: 'saving', error: null });
    try {
      const updated = await songsApi.update(songId, {
        ...(title !== undefined ? { title: normalizeNfc(title) } : {}),
        ...(content !== undefined ? { content: normalizeBlocksNfc(content) } : {}),
      });
      set((state) => {
        if (!state.activeShow) return { saveStatus: 'saved' };
        const songs = (state.activeShow.songs || []).map((s) =>
          s.id === songId ? { ...s, ...updated } : s
        );
        return {
          activeShow: { ...state.activeShow, songs },
          saveStatus: 'saved',
        };
      });
      return updated;
    } catch (err) {
      set({ saveStatus: 'error', error: err.message || 'Failed to save song' });
      throw err;
    }
  },

  deleteSong: async (songId) => {
    await songsApi.remove(songId);
    set((state) => {
      if (!state.activeShow) return state;
      return {
        activeShow: {
          ...state.activeShow,
          songs: (state.activeShow.songs || []).filter((s) => s.id !== songId),
        },
      };
    });
  },

  fetchSongVersions: async (songId) => {
    return songsApi.getVersions(songId);
  },

  restoreSongVersion: async (songId, versionId) => {
    const restored = await songsApi.restoreVersion(songId, versionId);
    set((state) => {
      if (!state.activeShow) return state;
      return {
        activeShow: {
          ...state.activeShow,
          songs: (state.activeShow.songs || []).map((s) =>
            s.id === songId ? { ...s, ...restored } : s
          ),
        },
      };
    });
    return restored;
  },

  publishShow: async (showId) => {
    const result = await showsApi.publish(showId);
    await get().fetchShow(showId);
    return result;
  },

  prepareDevice: async (showId) => {
    const deviceId = getLocalDeviceId();
    const res = await showsApi.getSnapshot(showId, deviceId);
    await savePreparedShow(showId, res.snapshot, res.showPass);
    const prepared = await getPreparedShow(showId);
    set({ preparedShow: prepared });
    return prepared;
  },

  loadPreparedShow: async (showId) => {
    const prepared = await getPreparedShow(showId);
    set({ preparedShow: prepared });
    return prepared;
  },

  loadChecklist: async (showId) => {
    const saved = await getChecklist(showId);
    const merged = { ...DEFAULT_CHECKLIST, ...(saved || {}) };
    set({ checklist: merged });
    return merged;
  },

  toggleChecklistItem: async (showId, key) => {
    const next = { ...get().checklist, [key]: !get().checklist[key] };
    set({ checklist: next });
    await saveChecklist(showId, next);
    return next;
  },

  fetchReadiness: async (showId) => {
    const list = await showsApi.getReadiness(showId);
    set({ readinessList: Array.isArray(list) ? list : [] });
    return list;
  },

  reportReadiness: async (showId, { keepAwakeStatus = 'unknown', contentVersion, showPassStatus } = {}) => {
    const prepared = get().preparedShow || (await getPreparedShow(showId));
    const checklistDone = isChecklistComplete(get().checklist);
    const resolvedVersion = contentVersion ?? prepared?.snapshot?.contentVersion ?? 0;
    const resolvedPassStatus =
      showPassStatus ?? (prepared?.showPass?.token ? 'valid' : 'missing');

    const dto = await showsApi.postReadiness(showId, {
      deviceId: getLocalDeviceId(),
      deviceName: getDeviceName(),
      platform: getPlatform(),
      appVersion: APP_VERSION,
      contentVersion: resolvedVersion,
      showPassStatus: resolvedPassStatus,
      checklistDone,
      keepAwakeStatus,
    });
    await get().fetchReadiness(showId).catch(() => {});
    return dto;
  },

  fetchBundle: async (showId) => {
    return showsApi.getBundle(showId);
  },

  clearError: () => set({ error: null }),
}));
