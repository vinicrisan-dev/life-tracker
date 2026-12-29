// Ironhour service worker: keeps the app's own files on the phone so it opens without a connection.
// It never touches calls to the server (those are POSTs to another address) and holds no member data.
const CACHE = 'ironhour-shell-v1';

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.add('./')).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) => Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name)))).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  // The app asks this file whether a newer version is online, so it must always come from the network.
  if (url.pathname.endsWith('/version.json')) return;
  const keep = (response) => {
    if (response.ok) {
      const copy = response.clone();
      caches.open(CACHE).then((cache) => cache.put(request, copy));
    }
    return response;
  };
  if (request.mode === 'navigate') {
    // The page itself: newest when online, the saved copy when not. The address may carry ?u=..., so match without it.
    // Asked for by address with 'no-store', because going back or forward in history would otherwise
    // be answered from the browser's own store with an older version of the page.
    const fresh = fetch(request.url, { cache: 'no-store', credentials: 'same-origin' }).then((response) => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put('./', copy));
      }
      return response;
    });
    event.respondWith(fresh.catch(() => caches.match('./', { ignoreSearch: true })));
    return;
  }
  // Scripts, fonts and images have a fingerprint in their name, so a saved copy never goes stale.
  event.respondWith(caches.match(request).then((hit) => hit || fetch(request).then(keep)));
});
