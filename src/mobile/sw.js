const prefix = 'arguslens-mobile-' + self.registration.scope
const cacheName = prefix + 'BUILD_ID'
// Cloudflare Pages redirects index.html to the scope root. Cache the final URL directly.
const home = self.registration.scope
const index = new URL('index.html', home).href
const files = STATIC_FILES.map(file => file === 'index.html' ? home : new URL(file, home).href)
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
  if (url.search || event.request.headers.has('Authorization')) return
  url.hash = ''
  const key = url.href === index ? home : url.href
  if (files.includes(key)) {
    event.respondWith(caches.open(cacheName).then(async cache => await cache.match(key) || fetch(event.request)))
  }
})
