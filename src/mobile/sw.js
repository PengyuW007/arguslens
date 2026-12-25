const prefix = 'arguslens-mobile-' + self.registration.scope
const cacheName = prefix + 'BUILD_ID'
const files = STATIC_FILES.map(file => new URL(file, self.registration.scope).href)
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(files)))
})
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys
    .filter(key => key.startsWith(prefix) && key !== cacheName)
    .map(key => caches.delete(key)))).then(() => self.clients.claim()))
})
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return
  const url = new URL(event.request.url)
  url.search = url.hash = ''
  const key = url.href === self.registration.scope ? files[0] : url.href
  if (files.includes(key)) {
    event.respondWith(caches.open(cacheName).then(async cache => await cache.match(key) || fetch(event.request)))
  }
})
