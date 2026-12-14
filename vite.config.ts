import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { ServerResponse } from 'node:http';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { handleAdminSupportPurge } from './api/admin-support-purge.js';
import { handleAdminTestAccount } from './api/admin-test-account.js';
import { handleSupportSubmission } from './api/support-submissions.js';
import { APP_PAGE_PATHS, HELP_PATH, RELEASE_NOTES_PATH } from './src/app/paths.ts';

const root = dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf-8')) as { version: string };
const changelog = readFileSync(resolve(root, 'CHANGELOG.md'), 'utf-8').replace(/<!--[\s\S]*?-->/g, '');
const versionPaths = [...changelog.matchAll(/^## \[(\d+\.\d+\.\d+)\]/gm)]
  .map(([, version]) => RELEASE_NOTES_PATH + '/' + version);
const pagePaths = new Set([...APP_PAGE_PATHS, ...versionPaths]);
const siteUrl = 'https://gather-alike.vercel.app';
const publicPaths = ['/', HELP_PATH, RELEASE_NOTES_PATH, ...versionPaths];
const sitemap = '<?xml version="1.0" encoding="UTF-8"?>\n' +
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  publicPaths.map((path) => '  <url><loc>' + siteUrl + path + '</loc></url>').join('\n') + '\n</urlset>\n';
const release = { version: pkg.version, buildId: randomUUID() };
const appNavigation = new RegExp(
  '^(?:/|(?:' + [...pagePaths].filter((path) => path !== '/').map((path) => path.replace(/\./g, '\\.')).join('|') +
  ')/?)(?:\\?.*)?$',
);

function isPageRequest(pathname: string) {
  return pathname.startsWith(RELEASE_NOTES_PATH + '/') ||
    (!pathname.includes('.') && !/^\/(?:api|assets)(?:\/|$)/.test(pathname));
}

function sendNotFound(response: ServerResponse) {
  response.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
  response.end(readFileSync(resolve(root, 'public/404.html')));
}

function localApi(): Plugin {
  const routes = new Map([
    ['/api/admin-support-purge', handleAdminSupportPurge],
    ['/api/admin-test-account', handleAdminTestAccount],
    ['/api/support-submissions', handleSupportSubmission],
  ]);
  return {
    name: 'local-api',
    configureServer(server) {
      const env = loadEnv(server.config.mode, server.config.envDir, [
        'VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY',
        'SUPPORT_RESEND_API_KEY', 'SUPPORT_EMAIL_FROM', 'SUPPORT_EMAIL_TO',
      ]);
      server.middlewares.use((request, response, next) => {
        const handler = routes.get(request.url?.split('?')[0] ?? '');
        if (!handler) return next();
        void handler(request, response, env);
      });
    },
  };
}

function sitePages(): Plugin {
  return {
    name: 'site-pages',
    configureServer(server) {
      // Keep unknown URLs and file requests out of Vite's SPA fallback.
      server.middlewares.use((request, response, next) => {
        const pathname = request.url?.split('?')[0].replace(/\/$/, '') || '/';
        if (pathname === '/sitemap.xml') {
          response.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8' });
          response.end(sitemap);
          return;
        }
        if (!request.headers.accept?.includes('text/html')) return next();
        if (pagePaths.has(pathname)) {
          request.url = '/index.html';
        } else if (isPageRequest(pathname)) {
          sendNotFound(response);
          return;
        }
        next();
      });
    },
    configurePreviewServer(server) {
      return () => {
        server.middlewares.use((request, response, next) => {
          const pathname = request.url?.split('?')[0] || '/';
          if (request.headers.accept?.includes('text/html') && isPageRequest(pathname)) sendNotFound(response);
          else next();
        });
      };
    },
    generateBundle: {
      order: 'post',
      handler(_, bundle) {
        const index = bundle['index.html'];
        if (index?.type !== 'asset' || typeof index.source !== 'string') {
          this.error('The app shell is missing from the build.');
        }

        // Vercel clean URLs serve each generated page without a catch-all rewrite.
        for (const path of pagePaths) {
          if (path === '/') continue;
          const canonical = siteUrl + path;
          const source = index.source
            .replaceAll(siteUrl + '/"', canonical + '"')
            .replace('</head>', publicPaths.includes(path) ? '</head>' : '  <meta name="robots" content="noindex" />\n  </head>');
          this.emitFile({ type: 'asset', fileName: path.slice(1) + '.html', source });
        }

        this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: sitemap });
        this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify(release) });
      },
    },
  };
}

export default defineConfig({
  appType: 'mpa',
  define: {
    __APP_VERSION__: JSON.stringify(release.version),
    __APP_BUILD_ID__: JSON.stringify(release.buildId),
  },
  plugins: [
    react(),
    localApi(),
    sitePages(),
    VitePWA({
      registerType: 'autoUpdate',
      includeManifestIcons: false,
      manifest: {
        id: '/',
        name: 'Our Tiny Home',
        short_name: 'Our Home',
        description: 'A private cozy 2D home for two people.',
        lang: 'en',
        categories: ['games', 'social'],
        theme_color: '#f7f1e4',
        background_color: '#f7f1e4',
        display: 'standalone',
        start_url: '/',
        scope: '/',
        icons: [
          { src: 'pwa-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'pwa-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        screenshots: [
          { src: 'screenshots/home-wide.jpg', sizes: '1280x720', type: 'image/jpeg', form_factor: 'wide', label: 'Our Tiny Home landing page on desktop' },
          { src: 'screenshots/home-narrow.jpg', sizes: '390x844', type: 'image/jpeg', form_factor: 'narrow', label: 'Our Tiny Home landing page on a phone' },
        ],
        shortcuts: [
          { name: 'Enter our home', url: '/home' },
          { name: 'Release notes', url: RELEASE_NOTES_PATH },
        ],
      },
      workbox: {
        globPatterns: ['index.html', 'assets/*.{js,css}', 'assets/logo/logo.png'],
        globIgnores: ['**/HomePage-*', '**/phaser-*'],
        navigateFallback: '/index.html',
        navigateFallbackAllowlist: [appNavigation],
        cleanupOutdatedCaches: true,
        runtimeCaching: [{
          urlPattern: ({ sameOrigin, url }) => sameOrigin && url.pathname.startsWith('/assets/'),
          handler: 'StaleWhileRevalidate',
          options: {
            cacheName: 'tiny-home-assets',
            cacheableResponse: { statuses: [200] },
            expiration: { maxEntries: 200, maxAgeSeconds: 30 * 24 * 60 * 60 },
          },
        }],
      },
    }),
  ],
  build: {
    target: ['chrome107', 'edge107', 'firefox104', 'safari15.4'],
    cssTarget: 'safari15.4',
    rolldownOptions: {
      output: {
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
