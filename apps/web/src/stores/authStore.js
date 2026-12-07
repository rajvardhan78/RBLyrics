import { create } from 'zustand';
import { authApi } from '../services/api';
import {
  clearStoredAuth,
  getLocalDeviceId,
  getStoredAuth,
  setStoredAuth,
} from '../services/auth';

const initialStored = getStoredAuth();

export const useAuthStore = create((set, get) => ({
  user: initialStored.user,
  accessToken: initialStored.accessToken,
  refreshToken: initialStored.refreshToken,
  expiresAt: initialStored.expiresAt,
  deviceId: initialStored.deviceId || getLocalDeviceId(),
  isAuthenticated: Boolean(initialStored.accessToken && initialStored.user),
  isLoading: false,
  error: null,

  init: async () => {
    const stored = getStoredAuth();
    if (!stored.accessToken) {
      set({ isAuthenticated: false, user: null });
      return;
    }
    set({
      user: stored.user,
      accessToken: stored.accessToken,
      refreshToken: stored.refreshToken,
      expiresAt: stored.expiresAt,
      deviceId: stored.deviceId || getLocalDeviceId(),
      isAuthenticated: true,
    });
    try {
      const me = await authApi.getMe();
      setStoredAuth({ user: me });
      set({ user: me, isAuthenticated: true });
    } catch (err) {
      // If offline, keep cached user so offline Show Mode works
      if (err?.status === 401) {
        clearStoredAuth();
        set({
          user: null,
          accessToken: null,
          refreshToken: null,
          expiresAt: null,
          isAuthenticated: false,
        });
      }
    }
  },

  loginWithGoogle: async (idToken) => {
    set({ isLoading: true, error: null });
    try {
      const data = await authApi.googleLogin(idToken);
      setStoredAuth(data);
      set({
        user: data.user,
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
        expiresAt: data.expiresAt,
        deviceId: data.deviceId || getLocalDeviceId(),
        isAuthenticated: true,
        isLoading: false,
      });
      return data;
    } catch (err) {
      set({ isLoading: false, error: err.message || 'Google sign-in failed' });
      throw err;
    }
  },

  devLogin: async ({ email, name, googleSub }) => {
    set({ isLoading: true, error: null });
    try {
      const data = await authApi.devLogin({ email, name, googleSub });
      setStoredAuth(data);
      set({
        user: data.user,
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
        expiresAt: data.expiresAt,
        deviceId: data.deviceId || getLocalDeviceId(),
        isAuthenticated: true,
        isLoading: false,
      });
      return data;
    } catch (err) {
      set({ isLoading: false, error: err.message || 'Dev login failed' });
      throw err;
    }
  },

  logout: async () => {
    const { refreshToken } = get();
    try {
      if (refreshToken) {
        await authApi.logout(refreshToken);
      }
    } catch {
      // ignore logout errors if offline
    }
    clearStoredAuth();
    set({
      user: null,
      accessToken: null,
      refreshToken: null,
      expiresAt: null,
      isAuthenticated: false,
      error: null,
    });
  },

  deleteAccount: async () => {
    set({ isLoading: true, error: null });
    try {
      await authApi.deleteMe();
      clearStoredAuth();
      set({
        user: null,
        accessToken: null,
        refreshToken: null,
        expiresAt: null,
        isAuthenticated: false,
        isLoading: false,
      });
    } catch (err) {
      set({ isLoading: false, error: err.message || 'Account deletion failed' });
      throw err;
    }
  },

  clearError: () => set({ error: null }),
}));
