// Keeps the platform on the device, so that it opens without the internet. Files that a person works on never pass through here.
// The address may be shared with other sites of the same owner, so only stores with this name are ever touched.
const STORE = 'robinho-office-files'
const here = path => new URL(path, self.registration.scope).href

self.addEventListener('install', e => e.waitUntil((async () => { const c = await caches.open(STORE); await c.add(new Request(here('./'), { cache: 'reload' })); await self.skipWaiting() })()))
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()))

/** Names that no longer belong to the platform are taken out once a single window is open, so that nobody loses a part they still use. */
async function tidy(list) {
  if ((await self.clients.matchAll({ type: 'window' })).length > 1) return
  const c = await caches.open(STORE), known = new Set(list.map(f => here(f.name)))
  for (const r of await c.keys()) if (r.url.includes('/assets/') && !known.has(r.url)) await c.delete(r)
}
/** With these words a browser lets the platform use several processors at once, which the reading voice needs. The host of the site cannot send them itself. */
const alone = r => {
  if (!r || !r.status || r.type === 'opaque' || r.type === 'opaqueredirect') return r
  const h = new Headers(r.headers); h.set('Cross-Origin-Opener-Policy', 'same-origin'); h.set('Cross-Origin-Embedder-Policy', 'require-corp'); h.set('Cross-Origin-Resource-Policy', 'same-origin')
  return new Response([204, 205, 304].includes(r.status) ? null : r.body, { status: r.status, statusText: r.statusText, headers: h })
}
const answer = async (req, name = req) => {
  const c = await caches.open(STORE), hit = await c.match(name, { ignoreSearch: true }); if (hit) return hit
  const r = await fetch(req); if (r.ok && r.status === 200) await c.put(name, r.clone()); return r
}
/** The page itself comes from the internet when it answers at once, and otherwise from this device. When a newer one comes in after that, the open page is told. */
const page = async (req, e) => {
  const c = await caches.open(STORE), kept = await c.match(here('./')), old = kept && await kept.clone().text(); let late = false
  // The browser would otherwise give back its own copy for ten minutes.
  const fresh = fetch(req.url, { cache: 'no-cache' }).then(async r => {
    if (!r.ok) return r; const now = await r.clone().text(); await c.put(here('./'), r.clone())
    // The page needs a moment before it can listen.
    if (late && now !== old) { await new Promise(ok => setTimeout(ok, 2500)); for (const w of await self.clients.matchAll({ type: 'window' })) w.postMessage({ update: true }) } return r
  })
  if (!kept) return fresh
  e.waitUntil(fresh.catch(() => {}))
  return Promise.race([fresh.then(r => (r.ok ? r : kept.clone()), () => kept.clone()), new Promise(ok => setTimeout(() => { late = true; ok(kept.clone()) }, 900))])
}
/** Files that another program shares wait here, on this device, until the page takes them. The same name stands in src/ui/arrive.tsx. */
const INBOX = 'robinho-office-inbox'
async function receive(req) {
  try {
    const files = (await req.formData()).getAll('files').filter(f => f instanceof File && f.size), c = await caches.open(INBOX), at = Date.now()
    for (const [i, f] of files.entries()) await c.put(here(`shared/${at}-${i}`), new Response(f, { headers: { 'content-type': f.type || 'application/octet-stream', 'x-name': encodeURIComponent(f.name), 'x-at': String(at + i) } }))
  } catch (x) { console.warn('shared files', x) }
  return Response.redirect(here('./'), 303)
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method === 'POST' && u.href === here('share')) return e.respondWith(receive(e.request))
  if (e.request.method !== 'GET' || !u.href.startsWith(self.registration.scope)) return
  // The invitation is a page of its own. It must never be kept in the place of the platform.
  if (u.href.startsWith(here('invite/'))) return
  if (e.request.mode === 'navigate') return e.respondWith(page(e.request, e).then(alone))
  if (u.pathname.includes('/assets/')) return e.respondWith(answer(e.request).then(alone))
  if (/\.png$/.test(u.pathname)) e.respondWith(answer(e.request))
  // What the installed program can do is written here, so a newer one always wins.
  if (u.pathname.endsWith('.webmanifest')) e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(async r => { if (r.ok) await (await caches.open(STORE)).put(e.request, r.clone()); return r }).catch(() => answer(e.request)))
})

/** Fetches what is not here yet: every file up to the size `most`, in bytes, and the ones that the page has used. */
async function gather(most, used, port) {
  const list = await (await fetch(here('files.json'), { cache: 'no-store' })).json(), c = await caches.open(STORE), wanted = list.filter(f => f.size <= most || used.includes(here(f.name))), all = wanted.reduce((n, f) => n + f.size, 0); let done = 0
  for (const f of wanted) { const url = here(f.name); if (!(await c.match(url))) { const r = await fetch(url); if (!r.ok) throw new Error(`${f.name} ${r.status}`); await c.put(url, r) } done += f.size; port?.postMessage({ part: all ? done / all : 1 }) }
  await tidy(list); port?.postMessage({ done: true })
}
self.addEventListener('message', e => { if (e.data?.gather) e.waitUntil(gather(e.data.gather, e.data.used ?? [], e.ports[0]).catch(x => e.ports[0]?.postMessage({ failed: String(x?.message ?? x) }))) })
