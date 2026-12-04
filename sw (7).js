/* Sports Shop OS service worker: makes the app installable and lets it open offline.
   Change SHELL_VERSION when you want every device to drop its old saved copy. */
const SHELL_VERSION = 'v2';
const SHELL = 'sports-shop-shell-' + SHELL_VERSION;
const OCR = 'sports-shop-ocr-v1'; // offline bill-reading files (the page checks this cache by name)
const SHELL_FILES = ['./', './index.html', './manifest.webmanifest', './icon-192.png', './icon-512.png', './maskable-512.png', './apple-touch-icon.png'];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(SHELL)
      .then(cache => Promise.allSettled(SHELL_FILES.map(file => cache.add(file))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('sports-shop-shell-') && k !== SHELL).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;            // Firebase, Google and other sites go straight to the network
  if (url.pathname.includes('/offline-ocr/')) { event.respondWith(ocrFiles(req)); return; }
  if (req.mode === 'navigate') { event.respondWith(openPage(req)); return; }
  event.respondWith(staleWhileRevalidate(req));
});

// Opening the app: use the newest page from the network, or the saved copy if the network is slow or off.
async function openPage(req) {
  const cache = await caches.open(SHELL);
  const network = fetch(req).then(res => {
    if (res && res.ok && !res.redirected) cache.put('./index.html', res.clone());
    return res;
  });
  network.catch(() => {});
  const saved = async () => (await cache.match('./index.html')) || (await cache.match('./'));
  try {
    return await Promise.race([network, new Promise((_, reject) => setTimeout(reject, 4000))]);
  } catch (e) {
    return (await saved()) || network;
  }
}

// Icons, manifest and other small files: show the saved copy now, refresh it in the background.
async function staleWhileRevalidate(req) {
  const cache = await caches.open(SHELL);
  const hit = await cache.match(req);
  const network = fetch(req).then(res => {
    if (res && res.ok && !res.redirected) cache.put(req, res.clone());
    return res;
  }).catch(() => null);
  return hit || (await network) || Response.error();
}

// Offline bill-reading files: saved the first time they are downloaded, then always served from the device.
async function ocrFiles(req) {
  const cache = await caches.open(OCR);
  const hit = await cache.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res && res.ok) cache.put(req, res.clone());
  return res;
}
