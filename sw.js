// CACHE の版と FILES は、ビルド時に vite.config.ts が埋める
const CACHE = 'kifu-app-1e722b053f'
const SHARED = 'kifu-shared'
const FILES = ["./","assets/index-DxH1kFlZ.js","assets/import.worker-CGYJSPiY.js","assets/index-DWmVPkRT.css","fonts/koma.ttf","fonts/OFL.txt","icon-192.png","icon-512.png","icon-mask.png","manifest.webmanifest"]

/**
 * 新しい版をそろえて保存する。GitHub Pages は10分間のキャッシュを許すので、必ずサーバーから取り直す。
 * 入口のページが別の版を指していたら保存せず、今の版を使い続ける(次に開いたときにやり直す)
 */
async function install() {
  const files = await Promise.all(FILES.map(async (f) => {
    const r = await fetch(new Request(f, { cache: 'reload' }))
    if (!r.ok) throw new Error(`${f} ${r.status}`)
    return [f, r]
  }))
  const html = await files.find(([f]) => f === './')[1].clone().text()
  if (!FILES.filter((f) => f.startsWith('assets/index-')).every((f) => html.includes(f))) throw new Error('入口のページが古い')
  const c = await caches.open(CACHE)
  await Promise.all(files.map(([f, r]) => c.put(f, r)))
}

self.addEventListener('install', (e) => {
  e.waitUntil(install().then(() => self.skipWaiting()))
})
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      // 開いたままの画面が困らないよう、1つ前の版は残す
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('kifu-app-') && k !== CACHE).slice(0, -1).map((k) => caches.delete(k))))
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
  // 動画の題名は件名に入ることがある
  const title = encodeURIComponent(form.get('title') || '')
  const stamp = Date.now()
  await Promise.all(items.map((f, i) => cache.put(new URL(`shared/${stamp}-${i}`, scope), new Response(f, { headers: { 'x-name': encodeURIComponent(f.name || ''), 'x-title': title } }))))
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
  e.respondWith((async () => {
    const c = await caches.open(CACHE)
    return (await c.match(page ? new URL('./', scope) : e.request)) || (!page && (await caches.match(e.request))) || fetch(e.request)
  })())
})
