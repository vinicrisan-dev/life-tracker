// Ironhour service worker: keeps the app's own files on the phone so it opens without a connection.
// It never touches calls to the server (those are POSTs to another address) and holds no member data.
// The build puts its own fingerprint in this name (scripts/postbuild-web.js), so each version keeps
// its own files and the files of older versions are deleted when it takes over.
const CACHE = 'ironhour-shell-937e3731638f';
// What the app needs to open: the page, and (added by the build) its script.
const SHELL = ['./', '_expo/static/js/web/index-937e3731638f4a8e9f9dd1f2a0c03b5f.js'];

/** Stores a good answer under `as` and hands the answer on. */
function keep(as, response) {
  if (response.ok) {
    const copy = response.clone();
    caches.open(CACHE).then((cache) => cache.put(as, copy));
  }
  return response;
}

self.addEventListener('install', (event) => {
  const store = (address) => fetch(address, { cache: 'no-store' }).then((response) => keep(address, response));
  event.waitUntil(Promise.all(SHELL.map(store)).then(() => self.skipWaiting()));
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
  if (request.mode === 'navigate') {
    // The page itself: newest when online, the saved copy when not. The address may carry ?u=..., so match without it.
    // Asked for by address with 'no-store', because going back or forward in history would otherwise
    // be answered from the browser's own store with an older version of the page.
    const fresh = fetch(request.url, { cache: 'no-store', credentials: 'same-origin' }).then((response) => keep('./', response));
    event.respondWith(fresh.catch(() => caches.match('./', { ignoreSearch: true })));
    return;
  }
  // Scripts, fonts and images have a fingerprint in their name, so a saved copy never goes stale.
  event.respondWith(caches.match(request).then((hit) => hit || fetch(request).then((response) => keep(request, response))));
});
