/**
 * Sangat Live — Capacitor Native Bridge Helper
 *
 * Safe to import from apps/web (or from inside the Capacitor WebView).
 * Uses dynamic imports / runtime Capacitor global checks so plain browser
 * and PWA builds do not require native Capacitor plugins at runtime.
 */

let webWakeLockSentinel = null;

function getCapacitorGlobal() {
  if (typeof window === 'undefined') return null;
  return window.Capacitor || null;
}

export function isNativeCapacitor() {
  const cap = getCapacitorGlobal();
  if (!cap) return false;
  if (typeof cap.isNativePlatform === 'function') {
    return Boolean(cap.isNativePlatform());
  }
  return Boolean(cap.isNative);
}

export function getPlatform() {
  const cap = getCapacitorGlobal();
  if (cap && typeof cap.getPlatform === 'function') {
    return cap.getPlatform(); // 'android' | 'ios' | 'web'
  }
  return 'web';
}

async function getPlugin(pluginName, moduleSpecifier) {
  const cap = getCapacitorGlobal();
  if (cap?.Plugins?.[pluginName]) {
    return cap.Plugins[pluginName];
  }
  try {
    const mod = await import(/* @vite-ignore */ moduleSpecifier);
    return mod[pluginName] || mod.default || null;
  } catch {
    return null;
  }
}

/**
 * Reports whether keep-awake can genuinely be enforced on the current runtime.
 * Plain HTTP LAN pages (e.g. http://192.168.1.20:5055 in a browser) are NOT
 * secure contexts for navigator.wakeLock and must report supported: false.
 */
export async function checkKeepAwakeCapability() {
  if (isNativeCapacitor()) {
    const KeepAwake = await getPlugin('KeepAwake', '@capacitor-community/keep-awake');
    if (KeepAwake && typeof KeepAwake.isSupported === 'function') {
      try {
        const res = await KeepAwake.isSupported();
        return {
          supported: Boolean(res?.isSupported ?? true),
          method: 'capacitor-native',
          reason: res?.isSupported === false ? 'Device reported keep-awake unsupported' : 'Native KeepAwake plugin available'
        };
      } catch (err) {
        return {
          supported: false,
          method: 'capacitor-native',
          reason: err?.message || 'KeepAwake check failed'
        };
      }
    }
    return {
      supported: false,
      method: 'capacitor-native',
      reason: 'KeepAwake plugin not installed in native shell'
    };
  }

  if (typeof window !== 'undefined' && typeof navigator !== 'undefined') {
    if (!window.isSecureContext) {
      return {
        supported: false,
        method: 'web-wakelock',
        reason: 'Insecure HTTP context (LAN HTTP); enable screen timeout manually'
      };
    }
    if ('wakeLock' in navigator) {
      return {
        supported: true,
        method: 'web-wakelock',
        reason: 'Screen Wake Lock API available'
      };
    }
  }

  return {
    supported: false,
    method: 'none',
    reason: 'Screen Wake Lock API unavailable on this browser'
  };
}

/**
 * Acquires screen keep-awake via native Capacitor plugin when running in the
 * mobile shell, or via Screen Wake Lock API in secure browser/PWA contexts.
 */
export async function acquireKeepAwake() {
  if (isNativeCapacitor()) {
    const KeepAwake = await getPlugin('KeepAwake', '@capacitor-community/keep-awake');
    if (!KeepAwake?.keepAwake) {
      return { active: false, method: 'capacitor-native', reason: 'KeepAwake plugin unavailable' };
    }
    try {
      await KeepAwake.keepAwake();
      return { active: true, method: 'capacitor-native', reason: 'Native screen keep-awake active' };
    } catch (err) {
      return { active: false, method: 'capacitor-native', reason: err?.message || 'Failed to acquire native keep-awake' };
    }
  }

  if (typeof window !== 'undefined' && window.isSecureContext && navigator?.wakeLock?.request) {
    try {
      if (webWakeLockSentinel && !webWakeLockSentinel.released) {
        return { active: true, method: 'web-wakelock', reason: 'Screen Wake Lock already active' };
      }
      webWakeLockSentinel = await navigator.wakeLock.request('screen');
      return { active: true, method: 'web-wakelock', reason: 'Screen Wake Lock active' };
    } catch (err) {
      return { active: false, method: 'web-wakelock', reason: err?.message || 'Wake Lock denied or requires user gesture' };
    }
  }

  return {
    active: false,
    method: 'none',
    reason: 'Keep-awake unavailable (non-HTTPS or unsupported browser); configure device auto-lock manually'
  };
}

export async function releaseKeepAwake() {
  if (isNativeCapacitor()) {
    const KeepAwake = await getPlugin('KeepAwake', '@capacitor-community/keep-awake');
    if (KeepAwake?.allowSleep) {
      try {
        await KeepAwake.allowSleep();
      } catch {
        // Ignore release errors on teardown
      }
    }
    return;
  }

  if (webWakeLockSentinel) {
    try {
      await webWakeLockSentinel.release();
    } catch {
      // Ignore already released sentinel
    } finally {
      webWakeLockSentinel = null;
    }
  }
}

/**
 * Native / System-browser Google Sign-In for Capacitor.
 * Never embeds Google Sign-In inside the Android WebView or iOS WKWebView.
 *
 * Strategy:
 * 1) Try native @codetrix-studio/capacitor-google-auth SDK to obtain a Google ID token.
 * 2) If native SDK is unavailable/unconfigured, open external system browser
 *    (Chrome Custom Tabs / ASWebAuthenticationSession) via @capacitor/browser
 *    to an external OAuth start URL that redirects back to `sangatlive://auth`.
 */
export async function signInWithGoogleMobile({ externalAuthUrl } = {}) {
  if (!isNativeCapacitor()) {
    throw new Error('signInWithGoogleMobile must only be called inside Capacitor native runtime');
  }

  const GoogleAuth = await getPlugin('GoogleAuth', '@codetrix-studio/capacitor-google-auth');
  if (GoogleAuth?.signIn) {
    try {
      if (typeof GoogleAuth.initialize === 'function') {
        await GoogleAuth.initialize();
      }
      const user = await GoogleAuth.signIn();
      const idToken = user?.authentication?.idToken;
      if (idToken) {
        return { mode: 'native-sdk', idToken, user };
      }
    } catch (err) {
      // Fall through to system browser flow if externalAuthUrl is provided
      if (!externalAuthUrl) {
        throw err;
      }
    }
  }

  if (externalAuthUrl) {
    const Browser = await getPlugin('Browser', '@capacitor/browser');
    if (!Browser?.open) {
      throw new Error('Neither GoogleAuth SDK nor @capacitor/browser is available');
    }
    await Browser.open({
      url: externalAuthUrl,
      presentationStyle: 'popover'
    });
    return { mode: 'external-browser-pending' };
  }

  throw new Error('Google native sign-in is not configured. Provide GOOGLE_SERVER_CLIENT_ID or externalAuthUrl.');
}

/**
 * Parses deep links matching `sangatlive://join?...` or `sangatlive://auth?...`.
 */
export function parseSangatDeepLink(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'sangatlive:') return null;

    const action = parsed.hostname || parsed.pathname.replace(/^\/+/, '');
    const params = Object.fromEntries(parsed.searchParams.entries());

    if (action === 'join') {
      return {
        type: 'join-local',
        hostUrl: params.host || '',
        showId: params.showId || ''
      };
    }

    if (action === 'auth') {
      return {
        type: 'auth-callback',
        idToken: params.idToken || '',
        accessToken: params.accessToken || '',
        refreshToken: params.refreshToken || '',
        code: params.code || '',
        error: params.error || ''
      };
    }

    return { type: 'unknown', action, params };
  } catch {
    return null;
  }
}

/**
 * Registers the Capacitor App `appUrlOpen` listener for `sangatlive://` deep links.
 * Returns an unsubscribe function.
 */
export async function registerDeepLinkHandler(onDeepLink) {
  if (!isNativeCapacitor() || typeof onDeepLink !== 'function') {
    return () => {};
  }

  const App = await getPlugin('App', '@capacitor/app');
  if (!App?.addListener) {
    return () => {};
  }

  // Handle cold-start launch URL if app was opened via deep link
  if (typeof App.getLaunchUrl === 'function') {
    try {
      const launch = await App.getLaunchUrl();
      const parsed = parseSangatDeepLink(launch?.url);
      if (parsed) onDeepLink(parsed);
    } catch {
      // Ignore getLaunchUrl failures
    }
  }

  const listenerHandle = await App.addListener('appUrlOpen', async ({ url }) => {
    const parsed = parseSangatDeepLink(url);
    if (!parsed) return;

    // Close external auth browser sheet if open
    if (parsed.type === 'auth-callback') {
      const Browser = await getPlugin('Browser', '@capacitor/browser');
      try {
        await Browser?.close?.();
      } catch {
        // Ignore if not open
      }
    }

    onDeepLink(parsed);
  });

  return () => {
    listenerHandle?.remove?.();
  };
}

/**
 * Builds the `sangatlive://join` deep link used by Sangat Host QR / landing page
 * so mobile users can choose "Open in Sangat Live app" with a browser fallback.
 */
export function buildLocalHostDeepLink(hostUrl, showId = '') {
  const qs = new URLSearchParams();
  if (hostUrl) qs.set('host', hostUrl);
  if (showId) qs.set('showId', showId);
  return `sangatlive://join?${qs.toString()}`;
}
