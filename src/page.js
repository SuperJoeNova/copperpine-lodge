// A person's profile page: their banner, then their sections, dressed in their own look
// and their own page style code. Opened from their name, or from the profile editor.
import {
  FONTS, LIMITS, normalizeProfile, lookVars, varsCss, bannerBackground, cursorUrl, sanitizeCss, pageColors
} from './profile.js'
import {embedFor} from './html.js'

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c])
const q = s => String(s).replace(/"/g, "'")

// The style for one page. Everything in their page code only reaches inside `scope`.
export function pageStyle(raw, url = () => null, scope) {
  const p = normalizeProfile(raw)
  const L = p.look
  const C = pageColors(p, url)
  const cur = cursorUrl(L, url)
  const css = [
    `${scope}{${varsCss(lookVars(L))};--pp-box:${C.box};--pp-head:${C.head};--pp-head-text:${C.headText};--pp-text:${C.text};--pp-link:${C.link};--pp-name:${C.name};--pp-border:${C.border};background:${C.bg};color:${C.text};font-family:var(--font);font-size:var(--size)}`,
    `${scope} .pp-banner{height:${p.banner.height}px}`,
    `${scope} .pp-banner::before{background:${bannerBackground(p.banner, L, url)};opacity:${C.banner}}`,
    cur ? `${scope}, ${scope} a, ${scope} button{cursor:url("${cur.u}") ${cur.hx} ${cur.hy}, auto}` : ''
  ]
  const safe = sanitizeCss(p.page.css, {scope, max: LIMITS.pageCss, self: ['.pp']})
  return {css: css.join('\n') + (safe.css ? `\n${safe.css}` : ''), removed: safe.removed}
}

function frame(e, title) {
  const h = e.kind === 'audio' ? `height:${e.height}px` : ''
  return `<div class="pp-frame ${e.kind}" style="${h}"><iframe src="${esc(e.src)}" title="${esc(title || e.site)}" loading="lazy"
    allow="autoplay; encrypted-media; picture-in-picture; fullscreen; clipboard-write" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"
    sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation"></iframe></div>`
}

function sectionBody(s, i, o, state) {
  switch (s.type) {
    case 'text': return s.html ? `<div class="pp-text">${s.html}</div>` : ''
    case 'video':
    case 'song': {
      if (!s.url) return ''
      const auto = s.type === 'song' && s.autoplay && o.autoplay && !state.played
      const e = embedFor(s.url, {autoplay: auto})
      const what = s.type === 'song' ? 'song' : 'video'
      if (!e) return `<p class="pp-muted">This ${what} link can't be played here.</p>`
      if (auto) state.played = true
      if (o.mode === 'preview') return `<div class="pp-placeholder">▶ ${esc(e.site)} ${what}</div>`
      if (o.mode === 'click') return `<button type="button" class="pp-load" data-src="${esc(e.src)}" data-kind="${e.kind}" data-h="${e.height || ''}">▶ Play the ${what} from ${esc(e.site)}</button>`
      return frame(e, s.title)
    }
    case 'pictures': {
      if (!s.images.length) return ''
      return `<div class="pp-pics">${s.images.map(ref => {
        const u = o.url(ref)
        return `<button type="button" class="pp-pic${u ? '' : ' loading'}" data-ref="${esc(ref)}">${u ? `<img src="${u}" alt="">` : ''}</button>`
      }).join('')}</div>`
    }
    case 'links': {
      const items = s.items.filter(l => l.url)
      if (!items.length) return ''
      return `<ul class="pp-links">${items.map(l => {
        let host = ''
        try { host = new URL(l.url).hostname.replace(/^www\./, '') } catch {}
        return `<li><a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer nofollow" title="${esc(l.url)}">${esc(l.label || host)}${l.label ? ` <small>${esc(host)}</small>` : ''}</a></li>`
      }).join('')}</ul>`
    }
    case 'details': {
      const rows = s.rows.filter(r => r.value.trim())
      if (!rows.length) return ''
      return `<table class="pp-details">${rows.map(r => `<tr><th>${esc(r.label)}</th><td>${esc(r.value)}</td></tr>`).join('')}</table>`
    }
  }
  return ''
}

// o: {url(ref), mode: 'on' | 'click' | 'preview', autoplay, id, loading}
export function pageHtml(raw, name, o) {
  const p = normalizeProfile(raw)
  const L = p.look
  const face = p.avatar
    ? `<img class="pp-avatar" src="${p.avatar}" alt="">`
    : `<span class="pp-avatar">${esc((String(name || '?').trim()[0] || '?').toUpperCase())}</span>`
  const head = `<div class="pp-head">${face}<div class="pp-who"><div class="pp-name" style="${p.chat.nameColor ? `color:${p.chat.nameColor}` : ''}">${esc(name)}</div>
    ${p.status ? `<div class="pp-status">${esc(p.status)}</div>` : ''}</div></div>`
  const state = {played: false}
  const section = (s, i) => {
    const body = sectionBody(s, i, o, state)
    if (!body && !s.title) return ''
    return `<section class="pp-section pp-${s.type} pp-s${i + 1}">${s.title ? `<h3 class="pp-title">${esc(s.title)}</h3>` : ''}${body || '<p class="pp-muted">Nothing here yet.</p>'}</section>`
  }
  const secs = p.page.sections.map((s, i) => ({s, i, html: section(s, i)})).filter(x => x.html)
  let cols
  if (o.loading) cols = '<p class="pp-muted pp-loading">Loading their page…</p>'
  else if (!secs.length) cols = '<p class="pp-muted">Nothing on this page yet.</p>'
  else if (p.page.layout === 'one') cols = `<div class="pp-cols one"><div class="pp-main">${secs.map(x => x.html).join('')}</div></div>`
  else {
    const left = secs.filter(x => x.s.side === 'left').map(x => x.html).join('')
    const right = secs.filter(x => x.s.side !== 'left').map(x => x.html).join('')
    cols = `<div class="pp-cols two"><div class="pp-left">${left}</div><div class="pp-right">${right}</div></div>`
  }
  return `<div class="pp" id="${esc(o.id)}">
    <header class="pp-banner">${p.banner.showName ? head : ''}</header>
    ${p.banner.showName ? '' : head}
    ${p.about ? `<p class="pp-intro">${esc(p.about)}</p>` : ''}
    ${cols}
  </div>`
}

// ---------- the page window ----------

let current = null // {profile, name, opts}
const dlg = () => document.getElementById('pageDialog')

function styleEl(id) {
  let el = document.getElementById(id)
  if (!el) {
    el = document.createElement('style')
    el.id = id
    document.head.append(el)
  }
  return el
}

const scopeFor = pid => `pp-${/^[0-9a-f]{16}$/.test(pid || '') ? pid : 'me'}`

function draw() {
  const {profile, name, opts} = current
  const id = scopeFor(profile.pid)
  styleEl('pageStyle').textContent = pageStyle(profile, opts.url, `#${id}`).css
  const host = document.getElementById('ppHost')
  host.innerHTML = pageHtml(profile, name, {...opts, id})
  host.scrollTop = 0
}

// opts: {url(ref), mode: 'on' | 'click', autoplay, loading}
export function showPage(profile, name, opts) {
  const d = dlg()
  current = {profile, name, opts}
  draw()
  if (!d.open) d.showModal()
}
export const pageShownFor = () => (dlg()?.open ? current?.profile?.pid || null : null)

// Pictures that arrived later are filled in without reloading any video or song.
export function refreshPagePictures() {
  if (!current || !dlg().open) return
  const {profile, opts} = current
  styleEl('pageStyle').textContent = pageStyle(profile, opts.url, `#${scopeFor(profile.pid)}`).css
  document.querySelectorAll('#ppHost .pp-pic.loading').forEach(b => {
    const u = opts.url(b.dataset.ref)
    if (u) { b.classList.remove('loading'); b.innerHTML = `<img src="${u}" alt="">` }
  })
}

export function setupPageDialog() {
  const d = dlg()
  if (!d || d.dataset.ready) return
  d.dataset.ready = '1'
  const host = document.getElementById('ppHost')
  document.getElementById('ppClose').onclick = () => d.close()
  d.addEventListener('close', () => {
    current = null
    host.innerHTML = '' // stops any video or song
    styleEl('pageStyle').textContent = ''
  })
  d.addEventListener('click', e => {
    if (e.target === d) return d.close()
    const load = e.target.closest('.pp-load')
    if (load) {
      const e2 = {src: load.dataset.src, kind: load.dataset.kind, height: Number(load.dataset.h) || 166, site: ''}
      // Only players built by embedFor end up here, but check the address anyway.
      if (!/^https:\/\/(www\.youtube-nocookie\.com|player\.vimeo\.com|player\.twitch\.tv|clips\.twitch\.tv|streamable\.com|open\.spotify\.com|w\.soundcloud\.com)\//.test(e2.src)) return
      load.outerHTML = frame(e2, 'Player')
      return
    }
    const pic = e.target.closest('.pp-pic')
    if (pic && !pic.classList.contains('loading') && current) {
      const u = current.opts.url(pic.dataset.ref)
      if (!u) return
      const box = document.createElement('div')
      box.className = 'pp-lightbox'
      box.innerHTML = `<img src="${u}" alt="">`
      box.onclick = () => box.remove()
      d.append(box)
      return
    }
  })
}
