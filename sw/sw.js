// Offline cache for Cell Runoff. The build fills in VERSION and the list of built files
// (see vite.config.ts), so the first visit caches everything needed to open offline,
// and every deploy installs a fresh cache.
const VERSION = '__VERSION__'
const CACHE = `cell-runoff-${VERSION}`
const BUILT_FILES = [/*__PRECACHE__*/]
const PRECACHE = ['./', './index.html', './favicon.svg', './manifest.webmanifest', ...BUILT_FILES]
const ROOT = new URL('./', self.location).pathname

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('cell-runoff-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

const cacheable = (res) => res.ok && res.type === 'basic'

self.addEventListener('fetch', (event) => {
  const req = event.request
  const url = new URL(req.url)
  if (req.method !== 'GET' || url.origin !== self.location.origin) return

  // Pages: network first so a new deploy shows up when online; offline falls back to the app shell.
  // Only a good response for the app itself replaces the cached shell, never an error page or another path.
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          const isApp = url.pathname === ROOT || url.pathname === `${ROOT}index.html`
          if (isApp && cacheable(res)) {
            const copy = res.clone()
            caches.open(CACHE).then((c) => c.put('./index.html', copy))
          }
          return res
        })
        .catch(() => caches.match('./index.html')),
    )
    return
  }

  // Built files have content hashes in their names, so a cached copy is always the right one.
  event.respondWith(
    caches.match(req).then(
      (hit) =>
        hit ||
        fetch(req).then((res) => {
          if (cacheable(res)) {
            const copy = res.clone()
            caches.open(CACHE).then((c) => c.put(req, copy))
          }
          return res
        }),
    ),
  )
})
