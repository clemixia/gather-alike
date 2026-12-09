import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

const root = dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf-8')) as {
  version: string;
};
const sourceCommit = process.env.VERCEL_GIT_COMMIT_SHA || process.env.GITHUB_SHA;
const release = {
  version: pkg.version,
  buildId: process.env.VERCEL_DEPLOYMENT_ID || randomUUID(),
  commit: sourceCommit && /^[0-9a-f]{40}$/.test(sourceCommit) ? sourceCommit : null,
};

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(release.version),
    __APP_BUILD_ID__: JSON.stringify(release.buildId),
    __APP_COMMIT__: JSON.stringify(release.commit),
  },
  plugins: [
    react(),
    {
      name: 'app-version',
      apply: 'build',
      generateBundle() {
        this.emitFile({
          type: 'asset',
          fileName: 'version.json',
          source: JSON.stringify(release),
        });
      },
    },
    VitePWA({
      registerType: 'prompt',
      includeAssets: ['assets/logo/logo.png', 'apple-touch-icon.png'],
      manifest: {
        name: 'Our Tiny Home',
        short_name: 'Our Home',
        description: 'A private cozy 2D home for two people.',
        theme_color: '#ff8fab',
        background_color: '#fff7f8',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        icons: [
          {
            src: 'pwa-192.png',
            sizes: '192x192',
            type: 'image/png',
          },
          {
            src: 'pwa-512.png',
            sizes: '512x512',
            type: 'image/png',
          },
          {
            src: 'pwa-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
        navigateFallback: '/index.html',
        navigateFallbackDenylist: [/^\/api\//, /^\/version\.json$/],
        cleanupOutdatedCaches: true,
      },
    }),
  ],
  build: {
    rolldownOptions: {
      output: {
        // Keep both the game engine and app bundle within Workbox's precache limit.
        codeSplitting: {
          groups: [{ name: 'phaser', test: /[/\\]node_modules[/\\]phaser[/\\]/ }],
        },
      },
    },
  },
  server: {
    port: 5173,
  },
});
