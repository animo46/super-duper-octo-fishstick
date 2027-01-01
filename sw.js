// Works offline, such as in a shop with no signal. Bump VERSION whenever a file in SHELL changes, or installed copies
// keep the old ones.
const VERSION = 'v10';
const CACHE = `recipes-${VERSION}`;
// What reads photos is about 5 MB, so it's kept from when it's first used, and past new versions of the app. Change this
// name when anything in vendor/tesseract changes.
const READER = 'reader-7.0.0';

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
  'js/shared/card-lines.js',
  'js/shared/categories.js',
  'js/shared/crop-box.js',
  'js/shared/dom.js',
  'js/shared/find-recipes.js',
  'js/shared/icons.js',
  'js/shared/ingredients.js',
  'js/shared/keep-in-view.js',
  'js/shared/photo.js',
  'js/shared/recipe-text.js',
  'js/shared/settings.js',
  'js/shared/shop-text.js',
  'js/shared/store.js',
  'js/shared/suggest-box.js',
];

self.addEventListener('install', event => {
  // no-cache: past the browser's own copies, so one version's files are never mixed with another's
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL.map(url => new Request(url, { cache: 'no-cache' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(key => /^(recipes|reader)-/.test(key) && key !== CACHE && key !== READER).map(key => caches.delete(key))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== location.origin) return;
  if (event.request.url.includes('/vendor/tesseract/')) {
    event.respondWith(caches.open(READER).then(async cache => {
      const hit = await cache.match(event.request);
      if (hit) return hit;
      const response = await fetch(event.request);
      if (response.ok) event.waitUntil(cache.put(event.request, response.clone()).catch(() => {})); // no space: it's fetched again next time
      return response;
    }));
    return;
  }
  event.respondWith(caches.open(CACHE).then(cache => cache.match(event.request, { ignoreSearch: true })).then(hit => hit ?? fetch(event.request)));
});
