const CACHE = 'session-desk-shell-rex-v12';
const SHELL = ['./', 'gold.js', 'gold.css', 'theme.js', 'theme.css', 'desk.js', 'desk.css', 'journey.js', 'journey.css', 'riskguard.js', 'header.css', 'header.jpg', 'bg.js', 'bg-gold.jpg', 'bg-sessions.jpg', 'bg-calendar.jpg', 'bg-macro.jpg', 'bg-fed.jpg', 'bg-community.jpg', 'bg-risk.jpg', 'bg-journal.jpg', 'bg-journey.jpg', 
  'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png']
  .map(file => new URL(file,self.registration.scope).pathname);
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k =>
    k.startsWith('session-desk-shell-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (!SHELL.includes(url.pathname)) return;
  event.respondWith(fetch(event.request).then(response => {
    if (response.ok) {
      const copy = response.clone();
      caches.open(CACHE).then(cache => cache.put(url.pathname, copy));
    }
    return response;
  }).catch(() => caches.match(url.pathname)));
});
