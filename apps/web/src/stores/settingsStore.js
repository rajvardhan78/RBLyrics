import { create } from 'zustand';
import {
  getDeviceName,
  setDeviceName as persistDeviceName,
  setCustomHostUrl as persistHostUrl,
} from '../services/auth';

const SETTINGS_KEY = 'sangat_device_settings';

function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveSettings(partial) {
  try {
    const current = loadSettings();
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ ...current, ...partial }));
  } catch {
    // ignore storage errors
  }
}

const initial = loadSettings();

export const useSettingsStore = create((set, get) => ({
  theme: initial.theme || 'dark', // 'dark' | 'light'
  lyricFontSize: typeof initial.lyricFontSize === 'number' ? initial.lyricFontSize : 30, // min 28px default
  fontFamily: initial.fontFamily || 'noto', // 'noto' | 'mukta'
  autoCatchUpDelaySec:
    typeof initial.autoCatchUpDelaySec === 'number' ? initial.autoCatchUpDelaySec : 10,
  artistSyncScroll: Boolean(initial.artistSyncScroll),
  deviceName: getDeviceName(),
  customHostUrl: localStorage.getItem('sangat_host_url') || '',

  setTheme: (theme) => {
    saveSettings({ theme });
    if (typeof document !== 'undefined') {
      document.documentElement.classList.toggle('dark', theme === 'dark');
    }
    set({ theme });
  },

  toggleTheme: () => {
    const next = get().theme === 'dark' ? 'light' : 'dark';
    get().setTheme(next);
  },

  setLyricFontSize: (size) => {
    const clamped = Math.max(20, Math.min(64, size));
    saveSettings({ lyricFontSize: clamped });
    set({ lyricFontSize: clamped });
  },

  increaseFontSize: () => {
    get().setLyricFontSize(get().lyricFontSize + 2);
  },

  decreaseFontSize: () => {
    get().setLyricFontSize(get().lyricFontSize - 2);
  },

  setFontFamily: (fontFamily) => {
    saveSettings({ fontFamily });
    set({ fontFamily });
  },

  setAutoCatchUpDelaySec: (sec) => {
    const clamped = Math.max(0, Math.min(60, sec));
    saveSettings({ autoCatchUpDelaySec: clamped });
    set({ autoCatchUpDelaySec: clamped });
  },

  setArtistSyncScroll: (artistSyncScroll) => {
    saveSettings({ artistSyncScroll: Boolean(artistSyncScroll) });
    set({ artistSyncScroll: Boolean(artistSyncScroll) });
  },

  setDeviceName: (name) => {
    persistDeviceName(name);
    set({ deviceName: getDeviceName() });
  },

  setCustomHostUrl: (url) => {
    persistHostUrl(url);
    set({ customHostUrl: url ? url.trim().replace(/\/+$/, '') : '' });
  },
}));
