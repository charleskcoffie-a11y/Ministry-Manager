import path from 'path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    return {
      base: '/Ministry-Manager/', // Ensures correct asset loading from subdirectory
      define: {
        __APP_VERSION__: JSON.stringify(process.env.npm_package_version || '1.0.0'),
      },
      server: {
        port: 3000,
        host: '0.0.0.0',
      },
      preview: {
        port: 5050,
        host: '0.0.0.0',
      },
      plugins: [
        react(),
        VitePWA({
          registerType: "autoUpdate",
          workbox: {
            importScripts: ['notification-click.js'],
            clientsClaim: true,
            skipWaiting: true,
            cleanupOutdatedCaches: true,
            runtimeCaching: [
              {
                urlPattern: /^https:\/\/fonts\.googleapis\.com\//,
                handler: 'StaleWhileRevalidate',
                options: { cacheName: 'font-styles' },
              },
              {
                urlPattern: /^https:\/\/fonts\.gstatic\.com\//,
                handler: 'CacheFirst',
                options: {
                  cacheName: 'font-files',
                  expiration: { maxEntries: 20 },
                  cacheableResponse: { statuses: [0, 200] },
                },
              },
            ],
          },
          includeAssets: ["apple-touch-icon.png"],
          manifest: {
            name: "Ministry Manager",
            short_name: "MinistryMgr",
            description: "Pastoral ministry tools in one place.",
            start_url: ".",
            scope: ".",
            display: "standalone",
            theme_color: "#1e1b4b",
            background_color: "#0f172a",
            icons: [
              { src: "pwa-192x192.png", sizes: "192x192", type: "image/png" },
              { src: "pwa-512x512.png", sizes: "512x512", type: "image/png" },
              { src: "apple-touch-icon.png", sizes: "180x180", type: "image/png" }
            ]
          }
        }),
      ],
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});
