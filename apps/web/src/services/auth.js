const STORAGE_KEYS = {
  ACCESS_TOKEN: 'sangat_access_token',
  REFRESH_TOKEN: 'sangat_refresh_token',
  EXPIRES_AT: 'sangat_expires_at',
  USER: 'sangat_user',
  DEVICE_ID: 'sangat_device_id',
  DEVICE_NAME: 'sangat_device_name',
  HOST_URL: 'sangat_host_url',
};
const DEVICE_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function getStoredAuth() {
  try {
    const accessToken = localStorage.getItem(STORAGE_KEYS.ACCESS_TOKEN);
    const refreshToken = localStorage.getItem(STORAGE_KEYS.REFRESH_TOKEN);
    const expiresAt = localStorage.getItem(STORAGE_KEYS.EXPIRES_AT);
    const userRaw = localStorage.getItem(STORAGE_KEYS.USER);
    const user = userRaw ? JSON.parse(userRaw) : null;
    const deviceId = localStorage.getItem(STORAGE_KEYS.DEVICE_ID);
    return { accessToken, refreshToken, expiresAt, user, deviceId };
  } catch {
    return { accessToken: null, refreshToken: null, expiresAt: null, user: null, deviceId: null };
  }
}

export function setStoredAuth({ accessToken, refreshToken, expiresAt, user, deviceId }) {
  if (accessToken !== undefined) {
    if (accessToken) localStorage.setItem(STORAGE_KEYS.ACCESS_TOKEN, accessToken);
    else localStorage.removeItem(STORAGE_KEYS.ACCESS_TOKEN);
  }
  if (refreshToken !== undefined) {
    if (refreshToken) localStorage.setItem(STORAGE_KEYS.REFRESH_TOKEN, refreshToken);
    else localStorage.removeItem(STORAGE_KEYS.REFRESH_TOKEN);
  }
  if (expiresAt !== undefined) {
    if (expiresAt) localStorage.setItem(STORAGE_KEYS.EXPIRES_AT, expiresAt);
    else localStorage.removeItem(STORAGE_KEYS.EXPIRES_AT);
  }
  if (user !== undefined) {
    if (user) localStorage.setItem(STORAGE_KEYS.USER, JSON.stringify(user));
    else localStorage.removeItem(STORAGE_KEYS.USER);
  }
  if (deviceId) {
    localStorage.setItem(STORAGE_KEYS.DEVICE_ID, deviceId);
  }
}

export function clearStoredAuth() {
  localStorage.removeItem(STORAGE_KEYS.ACCESS_TOKEN);
  localStorage.removeItem(STORAGE_KEYS.REFRESH_TOKEN);
  localStorage.removeItem(STORAGE_KEYS.EXPIRES_AT);
  localStorage.removeItem(STORAGE_KEYS.USER);
}

function createDeviceId() {
  const bytes = new Uint8Array(16);

  // crypto.randomUUID() is unavailable on plain HTTP LAN origins. getRandomValues()
  // remains available there, and formatting the bytes as a UUID keeps the API's
  // Guid deviceId contract valid on every device.
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = Math.floor(Math.random() * 256);
    }
  }

  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;

  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function getLocalDeviceId() {
  let id = localStorage.getItem(STORAGE_KEYS.DEVICE_ID);
  if (!DEVICE_ID_PATTERN.test(id || '')) {
    id = createDeviceId();
    localStorage.setItem(STORAGE_KEYS.DEVICE_ID, id);
  }
  return id;
}

export function getDeviceName() {
  const saved = localStorage.getItem(STORAGE_KEYS.DEVICE_NAME);
  if (saved) return saved;
  if (typeof navigator === 'undefined') return 'Web Browser';
  const ua = navigator.userAgent || '';
  if (/iPad/i.test(ua)) return 'iPad';
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/Android/i.test(ua)) return 'Android Tablet/Phone';
  if (/Windows/i.test(ua)) return 'Windows Browser';
  if (/Macintosh/i.test(ua)) return 'Mac Browser';
  return 'Web Browser';
}

export function setDeviceName(name) {
  if (name && name.trim()) {
    localStorage.setItem(STORAGE_KEYS.DEVICE_NAME, name.trim());
  }
}

export function getPlatform() {
  if (typeof window !== 'undefined' && window.Capacitor?.isNativePlatform?.()) {
    return window.Capacitor.getPlatform?.() || 'capacitor';
  }
  if (typeof window !== 'undefined' && window.matchMedia?.('(display-mode: standalone)').matches) {
    return 'pwa';
  }
  return 'web';
}

export function getApiBaseUrl() {
  const custom = localStorage.getItem(STORAGE_KEYS.HOST_URL);
  if (custom && custom.trim()) return custom.replace(/\/+$/, '');
  return (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');
}

export function setCustomHostUrl(url) {
  if (url && url.trim()) {
    localStorage.setItem(STORAGE_KEYS.HOST_URL, url.trim().replace(/\/+$/, ''));
  } else {
    localStorage.removeItem(STORAGE_KEYS.HOST_URL);
  }
}

export function getGoogleClientId() {
  return import.meta.env.VITE_GOOGLE_CLIENT_ID || '';
}

export function loadGoogleGsiScript() {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined') return reject(new Error('No window'));
    if (window.google?.accounts?.id) return resolve(window.google);
    const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if (existing) {
      existing.addEventListener('load', () => resolve(window.google));
      existing.addEventListener('error', reject);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(window.google);
    script.onerror = () => reject(new Error('Failed to load Google Sign-In script'));
    document.head.appendChild(script);
  });
}

export function normalizeNfc(text) {
  if (typeof text !== 'string') return text;
  // Normalize to Unicode NFC while preserving ZWJ (U+200D) and ZWNJ (U+200C)
  return text.normalize('NFC');
}
