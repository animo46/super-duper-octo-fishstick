// Works offline, such as in a shop with no signal. Bump VERSION whenever a file in SHELL changes, or installed copies
// keep the old ones.
const VERSION = 'v2';
const CACHE = `recipes-${VERSION}`;

const SHELL = [
  './',
  'index.html',
  'manifest.webmanifest',
  'css/base.css',
  'css/app.css',
  'fonts/figtree-latin.woff2',
  'images/icon.svg',
  'images/icon-192.png',
  'images/icon-512.png',
  'images/apple-touch-icon.png',
  'js/app.js',
  'js/shared/aisles.js',
  'js/shared/apply-settings.js',
  'js/shared/backup.js',
  'js/shared/dom.js',
  'js/shared/icons.js',
  'js/shared/ingredients.js',
  'js/shared/recipe-text.js',
  'js/shared/settings.js',
  'js/shared/store.js',
];

self.addEventListener('install', event => {
  // no-cache: past the browser's own copies, so one version's files are never mixed with another's
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL.map(url => new Request(url, { cache: 'no-cache' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => key.startsWith('recipes-') && key !== CACHE).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== location.origin) return;
  event.respondWith(caches.open(CACHE).then(cache => cache.match(event.request, { ignoreSearch: true })).then(hit => hit ?? fetch(event.request)));
});
