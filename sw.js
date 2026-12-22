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
const answer = async (req, name = req) => {
  const c = await caches.open(STORE), hit = await c.match(name, { ignoreSearch: true }); if (hit) return hit
  const r = await fetch(req); if (r.ok && r.status === 200) await c.put(name, r.clone()); return r
}
/** The page itself comes from the internet when it answers in time, and otherwise from this device. */
const page = async req => {
  const c = await caches.open(STORE), kept = await c.match(here('./')), fresh = fetch(req).then(async r => { if (r.ok) await c.put(here('./'), r.clone()); return r })
  if (!kept) return fresh
  return Promise.race([fresh.catch(() => kept.clone()), new Promise(ok => setTimeout(() => ok(kept.clone()), 3500))])
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || !u.href.startsWith(self.registration.scope)) return
  if (e.request.mode === 'navigate') return e.respondWith(page(e.request))
  if (u.pathname.includes('/assets/')) return e.respondWith(answer(e.request))
  if (/\.(png|webmanifest)$/.test(u.pathname)) e.respondWith(answer(e.request))
})

/** Fetches what is not here yet: every file up to the size `most`, in bytes, and the ones that the page has used. */
async function gather(most, used, port) {
  const list = await (await fetch(here('files.json'), { cache: 'no-store' })).json(), c = await caches.open(STORE), wanted = list.filter(f => f.size <= most || used.includes(here(f.name))), all = wanted.reduce((n, f) => n + f.size, 0); let done = 0
  for (const f of wanted) { const url = here(f.name); if (!(await c.match(url))) { const r = await fetch(url); if (!r.ok) throw new Error(`${f.name} ${r.status}`); await c.put(url, r) } done += f.size; port?.postMessage({ part: all ? done / all : 1 }) }
  await tidy(list); port?.postMessage({ done: true })
}
self.addEventListener('message', e => { if (e.data?.gather) e.waitUntil(gather(e.data.gather, e.data.used ?? [], e.ports[0]).catch(x => e.ports[0]?.postMessage({ failed: String(x?.message ?? x) }))) })
