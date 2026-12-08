import {
  clearStoredAuth,
  getApiBaseUrl,
  getDeviceName,
  getLocalDeviceId,
  getPlatform,
  getStoredAuth,
  setStoredAuth,
} from './auth';

export const APP_VERSION = '1.0.0';

export class ApiError extends Error {
  constructor(status, message, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

let refreshPromise = null;

async function refreshAccessToken() {
  if (refreshPromise) return refreshPromise;
  const { refreshToken, deviceId } = getStoredAuth();
  if (!refreshToken) return null;

  refreshPromise = (async () => {
    try {
      const res = await fetch(`${getApiBaseUrl()}/api/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          refreshToken,
          deviceId: deviceId || getLocalDeviceId(),
        }),
      });
      if (!res.ok) {
        clearStoredAuth();
        return null;
      }
      const data = await res.json();
      setStoredAuth({
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
        expiresAt: data.expiresAt,
        user: data.user,
        deviceId: data.deviceId,
      });
      return data.accessToken;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

export async function apiRequest(path, options = {}) {
  const { method = 'GET', body, headers = {}, skipAuth = false, _retried = false } = options;
  const { accessToken } = getStoredAuth();

  const reqHeaders = {
    ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    ...(!skipAuth && accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
    ...headers,
  };

  const url = `${getApiBaseUrl()}${path}`;
  const res = await fetch(url, {
    method,
    headers: reqHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (res.status === 401 && !skipAuth && !_retried) {
    const newToken = await refreshAccessToken();
    if (newToken) {
      return apiRequest(path, { ...options, _retried: true });
    }
  }

  if (res.status === 204) return null;

  const contentType = res.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const data = isJson ? await res.json().catch(() => null) : await res.text().catch(() => null);

  if (!res.ok) {
    const msg =
      (data && (data.error || data.message || data.title || data.detail)) ||
      (typeof data === 'string' && data) ||
      `Request failed with status ${res.status}`;
    throw new ApiError(res.status, msg, data);
  }

  return data;
}

function deviceMeta() {
  return {
    deviceId: getLocalDeviceId(),
    deviceName: getDeviceName(),
    platform: getPlatform(),
    appVersion: APP_VERSION,
  };
}

export const authApi = {
  googleLogin(idToken) {
    return apiRequest('/api/auth/google', {
      method: 'POST',
      skipAuth: true,
      body: { idToken, ...deviceMeta() },
    });
  },
  nameLogin({ name }) {
    return apiRequest('/api/auth/name-login', {
      method: 'POST',
      skipAuth: true,
      body: { name, ...deviceMeta() },
    });
  },
  devAdminLogin() {
    return apiRequest('/api/auth/dev-admin', {
      method: 'POST',
      skipAuth: true,
      body: { ...deviceMeta() },
    });
  },
  devLogin({ email, name, googleSub }) {
    return apiRequest('/api/auth/dev-login', {
      method: 'POST',
      skipAuth: true,
      body: { email, name, googleSub, ...deviceMeta() },
    });
  },
  refresh(refreshToken, deviceId) {
    return apiRequest('/api/auth/refresh', {
      method: 'POST',
      skipAuth: true,
      body: { refreshToken, deviceId },
    });
  },
  logout(refreshToken) {
    return apiRequest('/api/auth/logout', {
      method: 'POST',
      body: { refreshToken },
    });
  },
  getMe() {
    return apiRequest('/api/auth/me');
  },
  deleteMe() {
    return apiRequest('/api/auth/me', { method: 'DELETE' });
  },
};

export const groupsApi = {
  list() {
    return apiRequest('/api/groups');
  },
  create({ name, settings }) {
    return apiRequest('/api/groups', {
      method: 'POST',
      body: { name, settings },
    });
  },
  getDetail(groupId) {
    return apiRequest(`/api/groups/${groupId}`);
  },
  join(joinCode) {
    return apiRequest('/api/groups/join', {
      method: 'POST',
      body: { joinCode },
    });
  },
  approveMember(groupId, userId, role) {
    return apiRequest(`/api/groups/${groupId}/members/${userId}/approve`, {
      method: 'POST',
      body: { role },
    });
  },
  updateMemberRole(groupId, userId, role) {
    return apiRequest(`/api/groups/${groupId}/members/${userId}/role`, {
      method: 'PATCH',
      body: { role },
    });
  },
  rotateCode(groupId) {
    return apiRequest(`/api/groups/${groupId}/rotate-code`, {
      method: 'POST',
    });
  },
  removeMember(groupId, userId) {
    return apiRequest(`/api/groups/${groupId}/members/${userId}`, {
      method: 'DELETE',
    });
  },
};

export const showsApi = {
  listForGroup(groupId) {
    return apiRequest(`/api/groups/${groupId}/shows`);
  },
  create(groupId, { title, sessionMode = 'cloud' }) {
    return apiRequest(`/api/groups/${groupId}/shows`, {
      method: 'POST',
      body: { title, sessionMode },
    });
  },
  get(showId) {
    return apiRequest(`/api/shows/${showId}`);
  },
  update(showId, payload) {
    return apiRequest(`/api/shows/${showId}`, {
      method: 'PATCH',
      body: payload,
    });
  },
  remove(showId) {
    return apiRequest(`/api/shows/${showId}`, {
      method: 'DELETE',
    });
  },
  publish(showId) {
    return apiRequest(`/api/shows/${showId}/publish`, {
      method: 'POST',
    });
  },
  getSnapshot(showId, deviceId) {
    const query = deviceId ? `?deviceId=${encodeURIComponent(deviceId)}` : '';
    return apiRequest(`/api/shows/${showId}/snapshot${query}`);
  },
  getBundle(showId) {
    return apiRequest(`/api/shows/${showId}/bundle`);
  },
  postReadiness(showId, payload) {
    return apiRequest(`/api/shows/${showId}/readiness`, {
      method: 'POST',
      body: payload,
    });
  },
  getReadiness(showId) {
    return apiRequest(`/api/shows/${showId}/readiness`);
  },
  getCues(showId) {
    return apiRequest(`/api/shows/${showId}/cues`);
  },
  getHealth() {
    return apiRequest('/api/health', { skipAuth: true });
  },
  getLocalSession() {
    return apiRequest('/api/local/session', { skipAuth: true });
  },
};

export const songsApi = {
  create(showId, { title, content = [] }) {
    return apiRequest(`/api/shows/${showId}/songs`, {
      method: 'POST',
      body: { title, content },
    });
  },
  reorder(showId, songIds) {
    return apiRequest(`/api/shows/${showId}/songs/reorder`, {
      method: 'PUT',
      body: { songIds },
    });
  },
  update(songId, { title, content }) {
    return apiRequest(`/api/songs/${songId}`, {
      method: 'PATCH',
      body: { title, content },
    });
  },
  remove(songId) {
    return apiRequest(`/api/songs/${songId}`, {
      method: 'DELETE',
    });
  },
  getVersions(songId) {
    return apiRequest(`/api/songs/${songId}/versions`);
  },
  restoreVersion(songId, versionId) {
    return apiRequest(`/api/songs/${songId}/versions/${versionId}/restore`, {
      method: 'POST',
    });
  },
};
