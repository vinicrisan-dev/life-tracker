// Ironhour service worker: keeps the app's own files on the phone so it opens without a connection.
// It never touches calls to the server (those are POSTs to another address) and holds no member data.
// The build puts its own fingerprint in this name (scripts/postbuild-web.js), so each version keeps
// its own files and the files of older versions are deleted when it takes over.
const CACHE = 'ironhour-shell-a43e1b922554';
// What the app needs to open: the page, and (added by the build) its script and typefaces.
const SHELL = ["./","_expo/static/js/web/index-a43e1b92255407423c5f04c4025564e8.js","assets/node_modules/@expo-google-fonts/barlow/400Regular/Barlow_400Regular.9373fb661b5c2954ab84d1b7f42774fe.ttf","assets/node_modules/@expo-google-fonts/barlow/500Medium/Barlow_500Medium.bdffb48240a3383080812d6830ff6f54.ttf","assets/node_modules/@expo-google-fonts/barlow/600SemiBold/Barlow_600SemiBold.29527ab52af2334e2bcb6290c8692f70.ttf","assets/node_modules/@expo-google-fonts/barlow-condensed/600SemiBold/BarlowCondensed_600SemiBold.6917d6f7470c1aedebcfa8c66b5c2a37.ttf","assets/node_modules/@expo-google-fonts/barlow-condensed/700Bold/BarlowCondensed_700Bold.0abc11955dc269acff39ccd5921d6daa.ttf"];
/** How long to wait for the newest page before opening the saved one. */
const PATIENCE_MS = 3000;

/** Stores an answer under `as`. */
const store = (as, response) => caches.open(CACHE).then((cache) => cache.put(as, response));

/** Stores a good answer on the side and hands it on right away. */
function keep(as, response) {
  if (response.ok) store(as, response.clone()).catch(() => {});
  return response;
}

self.addEventListener('install', (event) => {
  // All or nothing: a version whose files did not all arrive must not replace one that opens offline.
  const take = async (address) => {
    const response = await fetch(address, { cache: 'no-store' });
    if (!response.ok) throw new Error(`${address}: ${response.status}`);
    await store(address, response);
  };
  event.waitUntil(Promise.all(SHELL.map(take)).then(() => self.skipWaiting()));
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
    // It is not stored here: only `install` stores the page, together with the script it needs.
    const saved = () => caches.match('./', { ignoreSearch: true });
    const fresh = fetch(request.url, { cache: 'no-store', credentials: 'same-origin' }).catch(async (error) => (await saved()) ?? Promise.reject(error));
    // On a connection too weak to answer, the saved page opens after a few seconds.
    const patience = new Promise((done) => setTimeout(done, PATIENCE_MS)).then(saved).then((page) => page ?? fresh);
    event.respondWith(Promise.race([fresh, patience]));
    return;
  }
  // Scripts, fonts and images have a fingerprint in their name, so a saved copy never goes stale.
  event.respondWith(caches.match(request).then((hit) => hit || fetch(request).then((response) => keep(request, response))));
});
