# Sangat Live — Capacitor Mobile Shell (`apps/mobile`)

This directory packages the built React + Vite client (`../web/dist`) inside a thin Capacitor shell for **Android** and **iOS**.  
The WebView renders the exact same React application as browser/PWA clients — there is no separate native lyrics editor or Show Mode UI.

---

## Architecture & Why Origin Stability Matters

- `capacitor.config.ts` sets `webDir: '../web/dist'` with `server.androidScheme: 'https'` and `server.iosScheme: 'capacitor'`.
- Keeping the WebView on its local app origin (`https://localhost` on Android, `capacitor://localhost` on iOS) rather than pointing `server.url` at a LAN IP ensures **Dexie IndexedDB** prepared ShowSnapshots and signed ShowPasses cached before the event remain readable when switching to **Local Host** mode over Wi-Fi.
- `android.allowMixedContent: true` + `usesCleartextTraffic="true"` (Android) and `NSAllowsLocalNetworking` (iOS) allow the bundled app to communicate with `http://<host-laptop-ip>:5055` and `ws://<host-laptop-ip>:5055/hubs/show`.

---

## Included Plugins

| Plugin | Purpose |
|---|---|
| `@capacitor/app` | Deep link handling (`sangatlive://join?...`, `sangatlive://auth?...`) and app lifecycle |
| `@capacitor/browser` | External system-browser OAuth (Chrome Custom Tabs / ASWebAuthenticationSession) |
| `@capacitor-community/keep-awake` | Native screen keep-awake during Show Mode (even when connected to HTTP Local Host) |
| `@codetrix-studio/capacitor-google-auth` | Native Google Sign-In SDK (ID token sent to `POST /api/auth/google`) |
| `@capacitor/status-bar` | Dark stage status bar styling |

---

## Setup Steps

### 1. Build the web app and install mobile dependencies

```bash
# From apps/web
npm install
npm run build

# From apps/mobile
npm install
npx cap add android
npx cap add ios
npx cap sync
```

### 2. Apply Android Manifest & Cleartext LAN Network Config

Copy the template files from `native-templates/android/` into the generated `android/` project:

1. Merge `native-templates/android/AndroidManifest.xml` into `android/app/src/main/AndroidManifest.xml`:
   - `INTERNET`, `ACCESS_NETWORK_STATE`, `ACCESS_WIFI_STATE`, `WAKE_LOCK` permissions
   - `android:usesCleartextTraffic="true"`
   - `android:networkSecurityConfig="@xml/network_security_config"`
   - `<intent-filter>` for custom scheme `sangatlive://`
2. Copy `native-templates/android/res/xml/network_security_config.xml` to `android/app/src/main/res/xml/network_security_config.xml`.

### 3. Apply iOS `Info.plist` Keys

Merge `native-templates/ios/Info.plist.snippet.xml` into `ios/App/App/Info.plist`:

- `NSAppTransportSecurity` -> `NSAllowsLocalNetworking = true` (allows HTTP/WS to LAN Sangat Host on iOS 14+)
- `NSLocalNetworkUsageDescription` (required iOS Local Network permission prompt)
- `CFBundleURLTypes` with `sangatlive` scheme (plus reversed Google Client ID if using native Google Sign-In)
- `GIDClientID` and `GIDServerClientID` (for `@codetrix-studio/capacitor-google-auth`)

---

## Google Sign-In Policy (No Embedded WebView OAuth)

Per `Sangat-Live-Final-MVP.md` Sections 2.6 & 6.1, **Google Sign-In must never run inside an embedded Android WebView or iOS WKWebView** (Google blocks OAuth in embedded WebViews).

`src/nativeBridge.js` supports two compliant paths via `signInWithGoogleMobile()`:

1. **Platform-Native Google Sign-In SDK (`@codetrix-studio/capacitor-google-auth`)** *(Recommended)*:
   - Set `GOOGLE_SERVER_CLIENT_ID` (Web OAuth Client ID matching `Sangat.Api`'s `Google:ClientId`).
   - Add your Android SHA-1 signing fingerprint in Google Cloud Console (Android OAuth Client) and iOS Bundle ID (`com.ritualbox.sangatlive`) in an iOS OAuth Client.
   - `GoogleAuth.signIn()` returns `authentication.idToken`, which `apps/web` posts to `POST /api/auth/google`.
2. **External System Browser OAuth (`@capacitor/browser`)**:
   - Opens Chrome Custom Tabs (Android) or `ASWebAuthenticationSession` (iOS) to your cloud OAuth start endpoint, returning to the app via `sangatlive://auth?...`.

---

## Keep-Awake & Pre-Show Readiness

- In Capacitor, `src/nativeBridge.js` calls `KeepAwake.keepAwake()` when entering Show Mode and `KeepAwake.allowSleep()` on exit.
- Unlike plain HTTP LAN browser tabs (where `navigator.wakeLock` is disabled because the page is not HTTPS), the Capacitor native `KeepAwake` plugin works reliably in **both** Cloud mode and Local Host mode.
- `checkKeepAwakeCapability()` reports accurate runtime capability to the Ready Board (`supported`, `method`, `reason`).

---

## Deep Links & Local Host Join Flow (`sangatlive://`)

When Sangat Host displays its QR code and local address (e.g. `http://192.168.1.20:5055`):

- Opening the URL in a mobile browser loads the web/PWA client directly, with an optional **"Open in Sangat Live app"** button targeting:
  ```text
  sangatlive://join?host=http%3A%2F%2F192.168.1.20%3A5055&showId=<showId>
  ```
- `registerDeepLinkHandler()` in `src/nativeBridge.js` listens for `appUrlOpen` and hands `{ type: 'join-local', hostUrl, showId }` to `apps/web` so the app switches its active Local Host API/SignalR base URL while preserving the prepared ShowSnapshot & ShowPass in IndexedDB.
- If the app is not installed, the user stays in the browser/PWA on `http://<lan-ip>:5055` seamlessly.

---

## Integration Example with `apps/web`

```js
import {
  isNativeCapacitor,
  checkKeepAwakeCapability,
  acquireKeepAwake,
  releaseKeepAwake,
  signInWithGoogleMobile,
  registerDeepLinkHandler,
} from '../../mobile/src/nativeBridge.js';

// On app startup:
const unsub = await registerDeepLinkHandler((event) => {
  if (event.type === 'join-local' && event.hostUrl) {
    // Configure api/signalr base URL to event.hostUrl and navigate to show
  }
});

// In Show Mode:
const wakeResult = await acquireKeepAwake();
// On exit:
await releaseKeepAwake();
```
