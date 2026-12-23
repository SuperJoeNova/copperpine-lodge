// Safe pieces for profile pages: rich text that can't run code, and video or song
// links turned into players from a short list of well-known sites.

// ---------- rich text ----------

const TAGS = new Set([
  'p', 'div', 'br', 'b', 'strong', 'i', 'em', 'u', 's', 'strike', 'del', 'h1', 'h2', 'h3', 'h4',
  'ul', 'ol', 'li', 'blockquote', 'span', 'a', 'center', 'hr', 'small', 'big', 'sub', 'sup', 'code', 'pre',
  'font', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'marquee', 'mark'
])
// Their contents are dropped too, not just the tag.
const DROP = new Set(['script', 'style', 'template', 'iframe', 'object', 'embed', 'noscript', 'svg', 'math', 'textarea', 'select', 'button', 'input', 'form', 'link', 'meta', 'title', 'head', 'img', 'video', 'audio', 'source', 'canvas'])

const STYLE_PROPS = new Set([
  'color', 'background-color', 'background', 'font-family', 'font-size', 'font-weight', 'font-style', 'text-decoration',
  'text-decoration-line', 'text-decoration-color', 'text-align', 'letter-spacing', 'word-spacing', 'text-shadow', 'line-height',
  'text-transform', 'border', 'border-color', 'border-width', 'border-style', 'border-radius', 'padding', 'margin',
  'display', 'opacity', 'white-space', 'vertical-align', 'width', 'max-width'
])
const FONT_SIZES = {1: 'x-small', 2: 'small', 3: 'medium', 4: 'large', 5: 'x-large', 6: 'xx-large', 7: 'xxx-large'}
const CLASS = /^[a-z][a-z0-9_-]{0,31}$/i

function cleanStyle(raw) {
  const holder = document.createElement('span')
  holder.setAttribute('style', String(raw || '').slice(0, 1000))
  const s = holder.style
  const keep = []
  for (let i = 0; i < s.length; i++) {
    const prop = s[i]
    if (!STYLE_PROPS.has(prop) && !STYLE_PROPS.has(prop.replace(/-(top|right|bottom|left)(-.*)?$/, ''))) continue
    const value = s.getPropertyValue(prop)
    if (/url\(|expression|javascript:|image-set|@import|\\/i.test(value)) continue
    if (prop === 'display' && !/^(inline|block|inline-block|none)$/.test(value)) continue
    keep.push(`${prop}: ${value}`)
  }
  return keep.join('; ')
}

const safeHref = v => {
  const s = String(v || '').trim()
  return /^(https?:\/\/|mailto:)[^\s"'<>]+$/i.test(s) && s.length <= 500 ? s : null
}

function copyClean(from, to, doc) {
  for (const node of [...from.childNodes]) {
    if (node.nodeType === 3) { to.append(doc.createTextNode(node.nodeValue)); continue }
    if (node.nodeType !== 1) continue
    const tag = node.localName
    if (DROP.has(tag)) continue
    if (!TAGS.has(tag)) { copyClean(node, to, doc); continue }
    // Old tags become their modern spelling, so the page code reads plainly.
    let name = tag
    let style = node.getAttribute('style') || ''
    const classes = (node.getAttribute('class') || '').split(/\s+/).filter(c => CLASS.test(c)).slice(0, 4)
    if (tag === 'font') {
      name = 'span'
      if (node.getAttribute('color')) style += `;color:${node.getAttribute('color')}`
      if (node.getAttribute('face')) style += `;font-family:${node.getAttribute('face')}`
      if (FONT_SIZES[node.getAttribute('size')]) style += `;font-size:${FONT_SIZES[node.getAttribute('size')]}`
    }
    if (tag === 'marquee') { name = 'span'; classes.push('fx-scroll') }
    if (tag === 'center') { name = 'div'; style += ';text-align:center' }
    const align = node.getAttribute('align')
    if (align && /^(left|right|center|justify)$/i.test(align)) style += `;text-align:${align.toLowerCase()}`
    const el = doc.createElement(name)
    const css = cleanStyle(style)
    if (css) el.setAttribute('style', css)
    if (classes.length) el.setAttribute('class', [...new Set(classes)].join(' '))
    if (name === 'a') {
      const href = safeHref(node.getAttribute('href'))
      if (href) {
        el.setAttribute('href', href)
        el.setAttribute('target', '_blank')
        el.setAttribute('rel', 'noopener noreferrer nofollow')
        el.setAttribute('title', href)
      }
    }
    if ((name === 'td' || name === 'th') && /^[1-9]$/.test(node.getAttribute('colspan') || '')) el.setAttribute('colspan', node.getAttribute('colspan'))
    copyClean(node, el, doc)
    to.append(el)
  }
}

// Keeps text formatting and links. Anything that could run code, load things from the
// internet or break out of the page is left out.
export function cleanHtml(html, max = 8000) {
  const src = String(html ?? '')
  if (!src.trim()) return ''
  const doc = new DOMParser().parseFromString(`<!doctype html><body>${src.slice(0, max * 2)}</body>`, 'text/html')
  const out = document.implementation.createHTMLDocument('')
  const box = out.createElement('div')
  copyClean(doc.body, box, out)
  let result = box.innerHTML
  if (result.length > max) {
    // Too long: keep the plain words rather than cutting a tag in half.
    result = box.textContent.slice(0, max).replace(/[&<>]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;'})[c])
  }
  return result
}

// ---------- links ----------

export function cleanLink(v) {
  const s = String(v || '').trim().slice(0, 500)
  if (/^(www\.)?[a-z0-9-]+(\.[a-z0-9-]+)+(\/|$)/i.test(s)) return cleanLink(`https://${s}`)
  try {
    const u = new URL(s)
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return ''
    if (u.username || u.password) return ''
    return u.href
  } catch {
    return ''
  }
}

// ---------- videos and songs ----------

const YT_ID = /^[\w-]{11}$/
const seconds = t => {
  if (!t) return 0
  if (/^\d+$/.test(t)) return Number(t)
  const m = String(t).match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/)
  return m ? (Number(m[1] || 0) * 3600 + Number(m[2] || 0) * 60 + Number(m[3] || 0)) : 0
}

// Works out a player for a link. The player address is built here from the parts we
// recognize, never copied from the link, so a link can't point a player anywhere else.
// Returns {site, src, kind: 'video'|'audio', height?} or null.
export function embedFor(link, {autoplay = false, host = location.hostname || 'localhost'} = {}) {
  let u
  try { u = new URL(String(link || '').trim()) } catch { return null }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
  const h = u.hostname.replace(/^(www|m|music)\./, '')
  const path = u.pathname.split('/').filter(Boolean)
  const ap = autoplay ? 1 : 0

  if (h === 'youtube.com' || h === 'youtu.be' || h === 'youtube-nocookie.com') {
    let id = null
    if (h === 'youtu.be') id = path[0]
    else if (path[0] === 'watch') id = u.searchParams.get('v')
    else if (['shorts', 'embed', 'live', 'v'].includes(path[0])) id = path[1]
    const list = u.searchParams.get('list')
    const start = seconds(u.searchParams.get('t') || u.searchParams.get('start'))
    if (id && YT_ID.test(id)) {
      return {site: 'YouTube', kind: 'video', src: `https://www.youtube-nocookie.com/embed/${id}?rel=0&autoplay=${ap}${start ? `&start=${start}` : ''}`}
    }
    if (list && /^[\w-]{10,64}$/.test(list)) return {site: 'YouTube', kind: 'video', src: `https://www.youtube-nocookie.com/embed/videoseries?list=${list}&autoplay=${ap}`}
    return null
  }
  if (h === 'vimeo.com' || h === 'player.vimeo.com') {
    const id = path.find(p => /^\d{3,12}$/.test(p))
    return id ? {site: 'Vimeo', kind: 'video', src: `https://player.vimeo.com/video/${id}?autoplay=${ap}`} : null
  }
  if (h === 'twitch.tv' || h === 'clips.twitch.tv') {
    const parent = encodeURIComponent(host)
    if (h === 'clips.twitch.tv' && /^[\w-]{3,100}$/.test(path[0] || '')) return {site: 'Twitch', kind: 'video', src: `https://clips.twitch.tv/embed?clip=${path[0]}&parent=${parent}&autoplay=${!!ap}`}
    if (path[0] === 'videos' && /^\d{3,14}$/.test(path[1] || '')) return {site: 'Twitch', kind: 'video', src: `https://player.twitch.tv/?video=${path[1]}&parent=${parent}&autoplay=${!!ap}`}
    if (path[1] === 'clip' && /^[\w-]{3,100}$/.test(path[2] || '')) return {site: 'Twitch', kind: 'video', src: `https://clips.twitch.tv/embed?clip=${path[2]}&parent=${parent}&autoplay=${!!ap}`}
    if (path.length === 1 && /^\w{3,25}$/.test(path[0])) return {site: 'Twitch', kind: 'video', src: `https://player.twitch.tv/?channel=${path[0]}&parent=${parent}&autoplay=${!!ap}&muted=${!ap}`}
    return null
  }
  if (h === 'streamable.com') {
    const id = path[0] === 'e' ? path[1] : path[0]
    return id && /^\w{3,12}$/.test(id) ? {site: 'Streamable', kind: 'video', src: `https://streamable.com/e/${id}${ap ? '?autoplay=1' : ''}`} : null
  }
  if (h === 'open.spotify.com') {
    const parts = path[0]?.startsWith('intl-') ? path.slice(1) : path
    const [type, id] = parts[0] === 'embed' ? parts.slice(1) : parts
    if (['track', 'album', 'playlist', 'episode', 'show', 'artist'].includes(type) && /^[A-Za-z0-9]{10,40}$/.test(id || '')) {
      return {site: 'Spotify', kind: 'audio', height: type === 'track' || type === 'episode' ? 152 : 352, src: `https://open.spotify.com/embed/${type}/${id}`}
    }
    return null
  }
  if (h === 'soundcloud.com' || h === 'on.soundcloud.com') {
    if (h === 'soundcloud.com' && path.length >= 2 && path.every(p => /^[\w-]{1,100}$/.test(p))) {
      const page = `https://soundcloud.com/${path.join('/')}`
      return {site: 'SoundCloud', kind: 'audio', height: path[1] === 'sets' ? 300 : 166, src: `https://w.soundcloud.com/player/?url=${encodeURIComponent(page)}&auto_play=${!!ap}&visual=false&show_comments=false`}
    }
    return null
  }
  return null
}

export const EMBED_SITES = {
  video: 'YouTube, Vimeo, Twitch or Streamable',
  song: 'Spotify, SoundCloud or YouTube'
}
