// Guarda só os arquivos do app; a lista e os vídeos sempre vêm da rede.
const CACHE = 'tv-v1'
const ARQUIVOS = ['./', 'index.html', 'app.js', 'hls.min.js', 'manifest.json']
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS))))
self.addEventListener('fetch', e => {
  if (new URL(e.request.url).origin !== location.origin) return
  e.respondWith(fetch(e.request).catch(() => caches.match(e.request)))
})
