import { defineConfig, type Plugin } from 'vite';
import basicSsl from '@vitejs/plugin-basic-ssl';

/**
 * Service Worker für den Offline-Betrieb (PWA): kennt alle gebauten Dateien und legt sie beim Installieren in den Cache.
 * Seite: erst Netz (damit Updates ankommen), ohne Netz aus dem Cache. Dateien mit Hash im Namen: direkt aus dem Cache.
 */
const serviceWorker = (): Plugin => ({
  name: 'learn-piano-sw',
  apply: 'build',
  generateBundle(_opts, bundle) {
    const files = Object.keys(bundle).filter((f) => !f.endsWith('.map') && f !== 'index.html');
    const assets = ['./', './index.html', './manifest.webmanifest', './icon.svg', './icon-192.png', './icon-512.png', ...files.map((f) => `./${f}`)];
    const source = `// erzeugt von vite.config.ts
const CACHE = 'learn-piano-${Date.now().toString(36)}';
const ASSETS = ${JSON.stringify(assets)};
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(ASSETS); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('learn-piano-') === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(function (res) {
      var copy = res.clone();
      caches.open(CACHE).then(function (c) { c.put('./index.html', copy); });
      return res;
    }).catch(function () { return caches.match('./index.html', { ignoreVary: true }); }));
    return;
  }
  e.respondWith(caches.match(req, { ignoreVary: true }).then(function (hit) {
    return hit || fetch(req).then(function (res) {
      if (res.ok) { var copy = res.clone(); caches.open(CACHE).then(function (c) { c.put(req, copy); }); }
      return res;
    });
  }));
});
`;
    this.emitFile({ type: 'asset', fileName: 'sw.js', source });
  },
});

// base './' -> läuft unter https://markuzzi.github.io/learn-piano/ und lokal.
// target: ältere Chromium-Versionen (Silk auf älteren Fire-Tablets).
export default defineConfig(({ mode }) => ({
  base: './',
  plugins: [...(mode === 'https' ? [basicSsl()] : []), serviceWorker()],
  build: { target: ['es2019', 'chrome79'], chunkSizeWarningLimit: 2000 },
  server: { host: mode === 'https' },
}));
