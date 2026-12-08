const C = 'pw-v1', APP = ['./', 'index.html', 'logic.js', 'config.js'];
self.addEventListener('install', e => e.waitUntil(caches.open(C).then(c => c.addAll(APP))));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.hostname.endsWith('supabase.co') || u.hostname.endsWith('openstreetmap.org')) return;
  e.respondWith(caches.match(e.request).then(hit => {
    const net = fetch(e.request).then(r => { const k = r.clone(); caches.open(C).then(c => c.put(e.request, k)); return r; }).catch(() => hit || caches.match('index.html'));
    return hit || net; }));
});
