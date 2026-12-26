// CACHE の版と FILES は、ビルド時に vite.config.ts が埋める
const CACHE = 'kifu-app-69652b1558'
const SHARED = 'kifu-shared'
const FILES = ["./","assets/index-Thbuhzez.js","assets/import.worker-6CksDnpm.js","assets/index-DaHR9F1U.css","fonts/koma.ttf","fonts/OFL.txt","icon-192.png","icon-512.png","icon-mask.png","manifest.webmanifest"]

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('kifu-app-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  )
})

const scope = new URL('./', self.location.href)

/** 他のアプリの「共有」で受け取ったものを預かり、画面に渡す */
async function receive(request) {
  const form = await request.formData()
  const cache = await caches.open(SHARED)
  const items = form.getAll('files').filter((f) => typeof f !== 'string' && f.size)
  // ファイルがなければ本文を棋譜とみなす
  if (!items.length) {
    const text = form.get('text') || form.get('url') || form.get('title')
    if (text) items.push(new File([text], '共有された文字.txt'))
  }
  const stamp = Date.now()
  await Promise.all(items.map((f, i) => cache.put(new URL(`shared/${stamp}-${i}`, scope), new Response(f, { headers: { 'x-name': encodeURIComponent(f.name || '') } }))))
  return Response.redirect(new URL('./?shared', scope), 303)
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url)
  if (url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) return
  if (e.request.method === 'POST' && url.pathname === new URL('./share', scope).pathname) {
    e.respondWith(receive(e.request))
    return
  }
  if (e.request.method !== 'GET') return
  const page = e.request.mode === 'navigate'
  e.respondWith(caches.open(CACHE).then((c) => c.match(page ? new URL('./', scope) : e.request)).then((hit) => hit || fetch(e.request)))
})
