// Copyright 2026 PengyuW007
// https://github.com/PengyuW007/arguslens
// SPDX-License-Identifier: MPL-2.0

const prefix = 'arguslens-mobile-' + self.registration.scope
const release = 'BUILD_ID'
const cacheName = prefix + release
// Cloudflare Pages redirects index.html to the scope root. Cache the final URL directly.
const home = self.registration.scope
const index = new URL('index.html', home).href
const assets = Object.entries(STATIC_FILES).map(([file, integrity]) =>
  new Request(file === 'index.html' ? home : new URL(file, home).href,
    {integrity, cache:'reload', credentials:'omit', redirect:'error'}))
const files = assets.map(asset => asset.url)
self.addEventListener('message', event => {
  if (event.data === 'version') event.ports[0]?.postMessage(release)
  if (event.data?.activate === release) event.waitUntil(self.skipWaiting())
})
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(assets)))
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
