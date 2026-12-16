// Bộ nhớ đệm để ứng dụng mở được cả khi mất mạng. Đổi VERSION mỗi lần cập nhật.
const VERSION = 'knc-1.9.4';
const FILES = ['./', './index.html', './style.css', './congno.js', './app.js', './sync.js', './config.js', './manifest.json', './lib/cpexcel.js', './lib/xlsx-style.min.js', './mau/Mau_giao_khoan.xlsx', './icons/icon.svg', './icons/icon-192.png', './icons/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
// Ưu tiên mạng (để luôn có bản mới), mất mạng thì dùng bản đã lưu
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.location.origin) || e.request.url.includes('version.json')) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => { const cp = r.clone(); caches.open(VERSION).then(c => c.put(e.request, cp)); return r; })
    .catch(() => caches.match(e.request, { ignoreSearch: true }).then(r => r || caches.match('./index.html'))));
});
