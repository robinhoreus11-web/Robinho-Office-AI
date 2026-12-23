// The invitation page. It chooses the steps of this device, and offers one press where the browser allows it.
const BASE = '/Robinho-Office-AI/', LINK = `https://robinhoreus11-web.github.io${BASE}invite/`
// A device that still has the service worker from before this page may keep the page in the place of the platform. Then it is taken out and the platform is fetched again.
if (!location.pathname.startsWith(`${BASE}invite/`) && navigator.onLine) void caches.open('robinho-office-files').then(c => c.delete(new URL(BASE, location.href).href)).then(() => location.reload())

const $ = id => document.getElementById(id), KINDS = ['droid', 'ios', 'pc'], ua = navigator.userAgent
const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), droid = /Android/.test(ua)
function show(kind, focus) {
  for (const k of KINDS) { const on = k === kind, tab = $(`t-${k}`); tab.setAttribute('aria-selected', on); tab.tabIndex = on ? 0 : -1; $(`p-${k}`).hidden = !on; if (on && focus) tab.focus() }
}
KINDS.forEach((k, i) => {
  $(`t-${k}`).addEventListener('click', () => show(k))
  $(`t-${k}`).addEventListener('keydown', e => { const step = { ArrowLeft: 1, ArrowRight: 2 }[e.key]; if (step) { e.preventDefault(); show(KINDS[(i + step) % 3], true) } })
})
show(ios ? 'ios' : droid ? 'droid' : 'pc')

const say = text => { $('toast').textContent = text; setTimeout(() => { $('toast').textContent = '' }, 5000) }
// Pages inside other programs cannot install anything.
if (/FBAN|FBAV|Instagram|Snapchat|musical_ly|TikTok|; wv\)/.test(ua) || (ios && !/Safari\//.test(ua))) { $('inside').hidden = false; $('where').textContent = ios ? 'Safari' : 'Chrome' }
$('copy').addEventListener('click', async () => { try { await navigator.clipboard.writeText(LINK); say('نُسخ الرابط.') } catch { say(LINK) } })

let offer = null
const asks = [...document.querySelectorAll('[data-ask]')], offered = e => { offer = e; for (const b of asks) b.hidden = !e }
addEventListener('beforeinstallprompt', e => { e.preventDefault(); offered(e) })
addEventListener('appinstalled', () => { offered(null); say('تم التثبيت. ستجد الأيقونة بين تطبيقاتك.') })
/** Must run in the press itself, because the browser opens its window only then. */
const ask = async e => { if (!offer) return; e.preventDefault(); const o = offer; offered(null); await o.prompt() }
for (const b of [...asks, $('go')]) b.addEventListener('click', ask)
