import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import os from 'node:os';

function isPrivateIpv4(address) {
  return /^10\./.test(address)
    || /^192\.168\./.test(address)
    || /^172\.(1[6-9]|2\d|3[01])\./.test(address);
}

function getLanAddresses() {
  const candidates = [];
  for (const [interfaceName, entries] of Object.entries(os.networkInterfaces())) {
    for (const entry of entries || []) {
      const address = entry.address;
      if ((entry.family !== 'IPv4' && entry.family !== 4) || entry.internal || !isPrivateIpv4(address)) continue;
      candidates.push({
        address,
        wifi: /wi-?fi|wireless/i.test(interfaceName),
      });
    }
  }

  const seen = new Set();
  return candidates
    .sort((a, b) => Number(b.wifi) - Number(a.wifi))
    .filter(({ address }) => {
      if (seen.has(address)) return false;
      seen.add(address);
      return true;
    })
    .map(({ address }) => address);
}

const lanInfoPlugin = {
  name: 'sangat-lan-network-info',
  configureServer(server) {
    server.middlewares.use((request, response, next) => {
      if (request.url?.split('?')[0] !== '/__sangat/network-info') return next();
      if (request.method !== 'GET') {
        response.statusCode = 405;
        response.setHeader('Allow', 'GET');
        response.end();
        return;
      }

      const port = server.config.server.port || 5173;
      const urls = getLanAddresses().map((address) => `http://${address}:${port}`);
      response.statusCode = 200;
      response.setHeader('Content-Type', 'application/json; charset=utf-8');
      response.setHeader('Cache-Control', 'no-store');
      response.end(JSON.stringify({ urls }));
    });
  },
};

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    lanInfoPlugin,
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'icon-192.svg', 'icon-512.svg'],
      manifest: {
        name: 'Sangat Live — Synced Stage Lyrics',
        short_name: 'Sangat Live',
        description: 'Synchronized stage lyrics for live musical performances',
        theme_color: '#09090b',
        background_color: '#09090b',
        display: 'standalone',
        orientation: 'any',
        start_url: '/',
        icons: [
          {
            src: '/icon-192.svg',
            sizes: '192x192',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
          {
            src: '/icon-512.svg',
            sizes: '512x512',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff,woff2,ttf}'],
        maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
        runtimeCaching: [
          {
            urlPattern: ({ url }) => url.pathname.startsWith('/api/shows/') && url.pathname.endsWith('/snapshot'),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'sangat-snapshots',
              expiration: {
                maxEntries: 20,
                maxAgeSeconds: 60 * 60 * 24 * 7,
              },
            },
          },
        ],
      },
    }),
  ],
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:5000',
        changeOrigin: true,
      },
      '/hubs': {
        target: 'http://127.0.0.1:5000',
        changeOrigin: true,
        ws: true,
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: true,
  },
});
