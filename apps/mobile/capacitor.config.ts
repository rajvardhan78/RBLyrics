import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.ritualbox.sangatlive',
  appName: 'Sangat Live',
  webDir: '../web/dist',
  server: {
    // Keep a consistent HTTPS localhost origin so IndexedDB (Dexie) prepared show
    // snapshots and ShowPasses remain accessible in both Cloud and Local Host modes.
    androidScheme: 'https',
    iosScheme: 'capacitor',
    cleartext: true,
    allowNavigation: [
      'localhost',
      '127.0.0.1',
      '192.168.*',
      '10.*',
      '172.16.*'
    ]
  },
  android: {
    // Required so the https://localhost WebView can call http://<lan-ip>:5055 and ws://<lan-ip>:5055
    // when connecting to Sangat Host on a local Wi-Fi network without internet.
    allowMixedContent: true,
    captureInput: true,
    webContentsDebuggingEnabled: false
  },
  ios: {
    contentInset: 'automatic',
    allowsLinkPreview: false,
    limitsNavigationsToAppBoundDomains: false
  },
  plugins: {
    App: {
      // Deep-link scheme handled via AndroidManifest.xml and iOS Info.plist:
      // sangatlive://join?host=http://192.168.1.20:5055&showId=<guid>
      // sangatlive://auth?token=<...>
    },
    GoogleAuth: {
      scopes: ['profile', 'email'],
      // Replace with your Google Cloud OAuth 2.0 Web Client ID (used to issue ID tokens
      // validated by POST /api/auth/google on Sangat.Api).
      serverClientId: process.env.GOOGLE_SERVER_CLIENT_ID || '',
      forceCodeForRefreshToken: true
    },
    StatusBar: {
      overlaysWebView: false,
      style: 'DARK',
      backgroundColor: '#09090b'
    }
  }
};

export default config;
