
const CACHE = 'sports-shop-ocr-v1';

const FILES = {
  '/offline-ocr/tesseract.min.js':
    'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js',

  '/offline-ocr/worker.min.js':
    'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/worker.min.js',

  '/offline-ocr/tesseract-core.wasm.js':
    'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1/tesseract-core.wasm.js',

  '/offline-ocr/tesseract-core.wasm':
    'https://cdn.jsdelivr.net/npm/tesseract.js-core@5.1.1/tesseract-core.wasm',

  '/offline-ocr/eng.traineddata.gz':
    'https://tessdata.projectnaptha.com/4.0.0/eng.traineddata.gz'
};

// Install and cache OCR files
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);

    const scopePath = new URL(
      './',
      self.registration.scope
    ).pathname;

    await Promise.all(
      Object.entries(FILES).map(async ([path, url]) => {
        try {
          const response = await fetch(url, {
            mode: 'cors',
            cache: 'reload'
          });

          if (!response.ok) {
            throw new Error('HTTP ' + response.status);
          }

          const cacheUrl = new URL(
            scopePath + path.replace(/^\//, ''),
            self.location.origin
          ).href;

          await cache.put(
            new Request(cacheUrl),
            response
          );

        } catch (error) {
          console.warn(
            'Could not cache OCR asset:',
            path,
            error
          );
        }
      })
    );

    await self.skipWaiting();
  })());
});

// Activate service worker
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    await self.clients.claim();
  })());
});

// Serve cached OCR files offline
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);

  if (url.origin !== self.location.origin) return;

  const base = new URL(
    './offline-ocr/',
    self.registration.scope
  ).pathname;

  if (url.pathname.startsWith(base)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);

      const cached = await cache.match(
        event.request,
        { ignoreSearch: true }
      );

      if (cached) return cached;

      const file = url.pathname.slice(base.length);

      const remote = Object.entries(FILES).find(
        ([path]) => path.endsWith('/' + file)
      );

      if (remote) {
        try {
          const response = await fetch(remote[1]);

          if (response.ok) {
            await cache.put(
              event.request,
              response.clone()
            );

            return response;
          }
        } catch (error) {
          console.warn('Offline:', error);
        }
      }

      return new Response(
        'OCR file is not cached. Connect once to install it.',
        {
          status: 503,
          headers: {
            'Content-Type': 'text/plain'
          }
        }
      );
    })());
  }
});
