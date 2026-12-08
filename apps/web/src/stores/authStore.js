import { create } from 'zustand';
import { authApi } from '../services/api';
import {
  clearStoredAuth,
  getLocalDeviceId,
  getStoredAuth,
  setStoredAuth,
} from '../services/auth';

const initialStored = getStoredAuth();

async function performAuth(set, requestFn, fallbackError) {
  set({ isLoading: true, error: null });
  try {
    const data = await requestFn();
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
    set({ isLoading: false, error: err.message || fallbackError });
    throw err;
  }
}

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

  loginWithGoogle: (idToken) =>
    performAuth(set, () => authApi.googleLogin(idToken), 'Google sign-in failed'),

  nameLogin: (name) =>
    performAuth(set, () => authApi.nameLogin({ name }), 'Name sign-in failed'),

  devAdminLogin: (password) =>
    performAuth(set, () => authApi.devAdminLogin(password), 'Dev Admin sign-in failed'),

  devLogin: ({ email, name, googleSub }) =>
    performAuth(set, () => authApi.devLogin({ email, name, googleSub }), 'Dev login failed'),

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
