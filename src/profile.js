// Profiles and looks: everything a person can customize, kept on their own computer
// and shared with the people in a space. Anything that comes from another person is
// checked here before it touches the page, so a bad profile can't break the app.

// ---------- building blocks ----------

const BUNDLED = [
  ['Lodge Pixel', 'press-start-2p'], ['Lodge Comic', 'comic-neue'], ['Lodge Comic', 'comic-neue-700', 700],
  ['Lodge Script', 'pacifico'], ['Lodge Terminal', 'vt323'], ['Lodge Rounded', 'nunito'], ['Lodge Poster', 'bebas-neue']
]
let fontsAdded = false
export function addFonts() {
  if (fontsAdded) return
  fontsAdded = true
  const css = BUNDLED.map(([family, file, weight = 400]) =>
    `@font-face{font-family:'${family}';src:url('${new URL(`fonts/${file}.woff2`, document.baseURI)}') format('woff2');font-weight:${weight};font-display:swap}`).join('')
  const el = document.createElement('style')
  el.id = 'lodgeFonts'
  el.textContent = css
  document.head.prepend(el)
}

export const FONTS = {
  grotesk: {label: 'Grotesk (default)', stack: "'Space Grotesk', system-ui, sans-serif"},
  system: {label: 'System', stack: 'system-ui, sans-serif'},
  rounded: {label: 'Rounded', stack: "'Lodge Rounded', ui-rounded, sans-serif"},
  serif: {label: 'Serif', stack: "Georgia, 'Times New Roman', serif"},
  typewriter: {label: 'Typewriter', stack: "'Courier New', ui-monospace, monospace"},
  terminal: {label: 'Terminal', stack: "'Lodge Terminal', ui-monospace, monospace", scale: 1.25},
  comic: {label: 'Comic', stack: "'Lodge Comic', 'Comic Sans MS', cursive"},
  script: {label: 'Script', stack: "'Lodge Script', cursive"},
  poster: {label: 'Poster', stack: "'Lodge Poster', Impact, sans-serif", scale: 1.15},
  pixel: {label: 'Pixel', stack: "'Lodge Pixel', monospace", scale: 0.72}
}

export const PATTERNS = {
  none: 'None', dots: 'Dots', stripes: 'Stripes', checker: 'Checkerboard', grid: 'Grid', stars: 'Stars', hearts: 'Hearts', waves: 'Waves'
}

export const TRAILS = {none: 'None', sparkles: 'Sparkles', stars: 'Stars', hearts: 'Hearts', bubbles: 'Bubbles'}

const cursorSvg = (body, hx = 2, hy = 2) => ({body, hx, hy})
// Each cursor is drawn with the accent color (A) and an outline color (O).
export const CURSORS = {
  normal: {label: 'Normal'},
  arrow: {label: 'Arrow', ...cursorSvg('<path d="M3 2l20 11-9 2-4 9z" fill="A" stroke="O" stroke-width="2" stroke-linejoin="round"/>', 3, 2)},
  pixel: {label: 'Pixel arrow', ...cursorSvg('<path d="M3 2h3v3h3v3h3v3h3v3h3v3h-6v3h3v3h-3v3h-3v-3H9v-3H6v3H3z" fill="A" stroke="O" stroke-width="1.5"/>', 3, 2)},
  star: {label: 'Star', ...cursorSvg('<path d="M16 2l4 9 10 1-7.5 6.5L25 29l-9-5.2L7 29l2.5-10.5L2 12l10-1z" fill="A" stroke="O" stroke-width="2" stroke-linejoin="round"/>', 16, 16)},
  heart: {label: 'Heart', ...cursorSvg('<path d="M16 28S3 20 3 11a6.5 6.5 0 0 1 13-2 6.5 6.5 0 0 1 13 2c0 9-13 17-13 17z" fill="A" stroke="O" stroke-width="2"/>', 16, 16)},
  cross: {label: 'Crosshair', ...cursorSvg('<circle cx="16" cy="16" r="9" fill="none" stroke="O" stroke-width="4"/><circle cx="16" cy="16" r="9" fill="none" stroke="A" stroke-width="2"/><path d="M16 1v9M16 22v9M1 16h9M22 16h9" stroke="O" stroke-width="4"/><path d="M16 1v9M16 22v9M1 16h9M22 16h9" stroke="A" stroke-width="2"/>', 16, 16)},
  pine: {label: 'Pine tree', ...cursorSvg('<path d="M16 2l7 9h-4l6 8h-5l6 8H6l6-8H7l6-8H9z" fill="A" stroke="O" stroke-width="1.5" stroke-linejoin="round"/><rect x="14" y="27" width="4" height="4" fill="O"/>', 16, 2)},
  custom: {label: 'Your own picture'}
}

const DEFAULT_LOOK = {
  preset: 'copperpine',
  accent: '#d08a4a', bg: '#021c08', panel: '#062a10', head: '#0d3f1c', text: '#f3ede2', other: '#8fd6a3',
  font: 'grotesk', size: 14, radius: 3, see: 100, headSee: 100,
  pattern: 'none', patternColor: '#0d3f1c',
  bgImage: null, bgMode: 'cover', bgDim: 30,
  chatBg: '#062a10', chatSee: 100, chatImage: null,
  cursor: 'normal', cursorImage: null, trail: 'none'
}

export const PRESETS = {
  copperpine: {label: 'CopperPine'},
  midnight: {label: 'Midnight', accent: '#8b9bff', bg: '#090b14', panel: '#121626', head: '#1b2138', text: '#e6e9f5', other: '#9ad7ff', patternColor: '#1b2138', chatBg: '#0e1220', font: 'system'},
  glitter: {label: 'Glitter 2006', accent: '#ff4fd8', bg: '#16001f', panel: '#2a0a3b', head: '#4a0e6b', text: '#ffe6fb', other: '#7df9ff', font: 'comic', size: 15, radius: 10, see: 88, headSee: 94, pattern: 'stars', patternColor: '#ff9df0', chatBg: '#1f0630', chatSee: 85, cursor: 'star', trail: 'sparkles'},
  terminal: {label: 'Terminal', accent: '#33ff66', bg: '#000000', panel: '#030b03', head: '#071a07', text: '#33ff66', other: '#b6ff7a', font: 'terminal', size: 15, radius: 0, pattern: 'grid', patternColor: '#0a2a0a', chatBg: '#000000', cursor: 'cross'},
  paper: {label: 'Paper', accent: '#a0522d', bg: '#e9e1cf', panel: '#fbf7ee', head: '#e0d3b6', text: '#2b2418', other: '#2f6f4f', font: 'serif', size: 15, radius: 2, pattern: 'dots', patternColor: '#d6cbb2', chatBg: '#fffdf8'},
  ocean: {label: 'Ocean', accent: '#3ec6e0', bg: '#021a30', panel: '#06304f', head: '#0a4168', text: '#e3f4ff', other: '#ffd27a', font: 'rounded', radius: 8, pattern: 'waves', patternColor: '#0a4168', chatBg: '#052842', trail: 'bubbles'},
  arcade: {label: 'Arcade', accent: '#ffcd75', bg: '#1d2b53', panel: '#29366f', head: '#3b5dc9', text: '#f4f4f4', other: '#73eff7', font: 'pixel', size: 14, radius: 0, pattern: 'checker', patternColor: '#243266', chatBg: '#1a1c2c', cursor: 'pixel'}
}

const DEFAULT_CHAT = {font: 'inherit', color: '', size: 100, bold: false, italic: false, glow: false, nameColor: ''}

export const LIMITS = {
  status: 80, about: 600, css: 8000, avatar: 24000, bgImage: 460000, chatImage: 300000, cursorImage: 24000,
  banner: 320000, picture: 220000, pageCss: 12000, text: 8000, sections: 24, pageJson: 200000
}

import {cleanHtml, cleanLink} from './html.js'

// ---------- checking values ----------

const HEX = /^#[0-9a-f]{6}$/
const color = (v, fallback) => (typeof v === 'string' && HEX.test(v.toLowerCase()) ? v.toLowerCase() : fallback)
const pick = (v, table, fallback) => (typeof v === 'string' && Object.hasOwn(table, v) ? v : fallback)
const num = (v, lo, hi, fallback) => (Number.isFinite(Number(v)) ? Math.min(hi, Math.max(lo, Math.round(Number(v)))) : fallback)
const text = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, '').slice(0, max)
const ASSET = /^a:[0-9a-f]{16}$/
const assetRef = v => (typeof v === 'string' && ASSET.test(v) ? v : null)
export const IMAGE_DATA = /^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/
export const imageData = (v, max) => (typeof v === 'string' && v.length <= max && IMAGE_DATA.test(v) ? v : null)

export function normalizeLook(raw) {
  const r = raw && typeof raw === 'object' ? raw : {}
  const d = DEFAULT_LOOK
  return {
    preset: typeof r.preset === 'string' ? text(r.preset, 24) : '',
    accent: color(r.accent, d.accent), bg: color(r.bg, d.bg), panel: color(r.panel, d.panel),
    head: color(r.head, d.head), text: color(r.text, d.text), other: color(r.other, d.other),
    font: pick(r.font, FONTS, d.font), size: num(r.size, 11, 20, d.size), radius: num(r.radius, 0, 18, d.radius),
    see: num(r.see, 0, 100, d.see),
    headSee: num(r.headSee, 0, 100, Math.min(100, num(r.see, 0, 100, d.see) + 8)),
    pattern: pick(r.pattern, PATTERNS, d.pattern), patternColor: color(r.patternColor, d.patternColor),
    bgImage: assetRef(r.bgImage), bgMode: r.bgMode === 'tile' ? 'tile' : 'cover', bgDim: num(r.bgDim, 0, 90, d.bgDim),
    chatBg: color(r.chatBg, d.chatBg), chatSee: num(r.chatSee, 0, 100, d.chatSee), chatImage: assetRef(r.chatImage),
    cursor: pick(r.cursor, CURSORS, d.cursor), cursorImage: assetRef(r.cursorImage), trail: pick(r.trail, TRAILS, d.trail)
  }
}

export function normalizeChat(raw) {
  const r = raw && typeof raw === 'object' ? raw : {}
  return {
    font: r.font === 'inherit' ? 'inherit' : pick(r.font, FONTS, 'inherit'),
    color: color(r.color, ''), size: num(r.size, 80, 150, 100),
    bold: r.bold === true, italic: r.italic === true, glow: r.glow === true, nameColor: color(r.nameColor, '')
  }
}

// The strip across the top of your card and your page.
export const DEFAULT_BANNER = {image: null, color: '', color2: '', height: 150, pos: 'center', mode: 'cover', showName: true, see: 0}
export function normalizeBanner(raw) {
  const r = raw && typeof raw === 'object' ? raw : {}
  const d = DEFAULT_BANNER
  return {
    image: assetRef(r.image), color: color(r.color, ''), color2: color(r.color2, ''),
    height: num(r.height, 60, 320, d.height), pos: pick(r.pos, {top: 1, center: 1, bottom: 1}, d.pos),
    mode: r.mode === 'tile' ? 'tile' : 'cover', showName: r.showName !== false, see: num(r.see, 0, 100, d.see)
  }
}

// Your profile page: a banner, then sections in one or two columns.
export const SECTION_TYPES = {
  text: 'Text', video: 'Video', song: 'Song', pictures: 'Pictures', links: 'Links', details: 'Details'
}
const LEFT_BY_DEFAULT = new Set(['pictures', 'links', 'details', 'song'])
function normalizeSection(raw) {
  const r = raw && typeof raw === 'object' ? raw : {}
  const type = pick(r.type, SECTION_TYPES, null)
  if (!type) return null
  const s = {type, title: text(r.title, 60).replace(/\n/g, ' '), side: r.side === 'left' || r.side === 'right' ? r.side : (LEFT_BY_DEFAULT.has(type) ? 'left' : 'right')}
  if (type === 'text') s.html = cleanHtml(r.html, LIMITS.text)
  if (type === 'video' || type === 'song') s.url = cleanLink(r.url)
  if (type === 'song') s.autoplay = r.autoplay === true
  if (type === 'pictures') s.images = (Array.isArray(r.images) ? r.images : []).map(assetRef).filter(Boolean).slice(0, 9)
  if (type === 'links') s.items = (Array.isArray(r.items) ? r.items : []).slice(0, 16).map(i => ({label: text(i?.label, 60).replace(/\n/g, ' '), url: cleanLink(i?.url)}))
  if (type === 'details') s.rows = (Array.isArray(r.rows) ? r.rows : []).slice(0, 20).map(i => ({label: text(i?.label, 40).replace(/\n/g, ' '), value: text(i?.value, 200)}))
  return s
}
export function normalizePage(raw) {
  const r = raw && typeof raw === 'object' ? raw : {}
  return {
    layout: r.layout === 'one' ? 'one' : 'two',
    sections: (Array.isArray(r.sections) ? r.sections : []).slice(0, LIMITS.sections).map(normalizeSection).filter(Boolean),
    css: text(r.css, LIMITS.pageCss),
    style: normalizePageStyle(r.style)
  }
}

// Colors of your card and page. An empty color means "use the one from your look".
// The *See values are how see-through a part is: 0 is solid, 100 is invisible.
export function normalizePageStyle(raw) {
  const r = raw && typeof raw === 'object' ? raw : {}
  return {
    bgColor: color(r.bgColor, ''), bgSee: num(r.bgSee, 0, 100, 0),
    box: color(r.box, ''), boxSee: num(r.boxSee, 0, 100, 0),
    head: color(r.head, ''), headSee: num(r.headSee, 0, 100, 0), headText: color(r.headText, ''),
    text: color(r.text, ''), link: color(r.link, ''), name: color(r.name, ''),
    borders: r.borders !== false
  }
}

// The colors a card and page end up with, after "use my look" is filled in.
export function pageColors(raw, url = () => null) {
  const p = normalizeProfile(raw)
  const L = p.look
  const S = p.page.style
  const light = c => mix(c, lum(c) > 0.5 ? '#000000' : '#ffffff', 0.22)
  const head = S.head || L.accent
  const text = S.text || L.text
  return {
    box: alpha(S.box || L.panel, 1 - S.boxSee / 100),
    head: alpha(head, 1 - S.headSee / 100),
    headText: S.headText || readableOn(head),
    text, link: S.link || light(L.accent), name: S.name || light(L.accent),
    border: S.borders ? alpha(text, 0.24) : 'transparent',
    bg: S.bgColor ? alpha(S.bgColor, 1 - S.bgSee / 100) : backgroundLayers(L, url),
    banner: 1 - p.banner.see / 100
  }
}
export const newSection = type => normalizeSection({
  type,
  title: {text: 'About me', video: 'Watch this', song: 'My song', pictures: 'Pictures', links: 'Find me on', details: 'Interests'}[type],
  html: '', items: [{label: '', url: ''}],
  rows: ['General', 'Music', 'Games', 'Movies', 'Heroes'].map(label => ({label, value: ''}))
})
export const pageIsEmpty = pg => !pg || (!pg.sections.length && !pg.css.trim())

export function normalizeProfile(raw) {
  const r = raw && typeof raw === 'object' ? raw : {}
  return {
    pid: typeof r.pid === 'string' && /^[0-9a-f]{16}$/.test(r.pid) ? r.pid : '',
    status: text(r.status, LIMITS.status).replace(/\n/g, ' '),
    about: text(r.about, LIMITS.about),
    avatar: imageData(r.avatar, LIMITS.avatar),
    chat: normalizeChat(r.chat),
    look: normalizeLook(r.look),
    css: text(r.css, LIMITS.css),
    banner: normalizeBanner(r.banner),
    page: normalizePage(r.page),
    pageRef: typeof r.pageRef === 'string' && /^p:[0-9a-f]{16}$/.test(r.pageRef) ? r.pageRef : null
  }
}

export const presetLook = key => normalizeLook({...DEFAULT_LOOK, ...(PRESETS[key] || {}), preset: key})

// ---------- this computer's own profile and pictures ----------

const randomHex = n => [...crypto.getRandomValues(new Uint8Array(n))].map(b => b.toString(16).padStart(2, '0')).join('')

export function loadProfile() {
  let saved = {}
  try { saved = JSON.parse(localStorage.getItem('lodge.profile') || '{}') } catch {}
  const p = normalizeProfile(saved)
  if (!saved.look) p.look = presetLook('copperpine')
  if (!saved.page) {
    const first = newSection('text')
    first.html = cleanHtml(p.about.replace(/[&<>]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;'})[c]).replace(/\n/g, '<br>'))
    p.page = normalizePage({sections: [first]})
  }
  if (!p.pid) {
    p.pid = randomHex(8)
    saveProfile(p)
  }
  return p
}

export function saveProfile(p) {
  try {
    localStorage.setItem('lodge.profile', JSON.stringify(p))
  } catch {
    return false
  }
  pruneAssets(p)
  return true
}

const assetKey = ref => `lodge.asset.${ref.slice(2)}`
const memory = new Map() // ref -> data URL, for pictures that came from other people

export async function refFor(dataUrl) {
  const bytes = new TextEncoder().encode(dataUrl)
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return 'a:' + [...new Uint8Array(hash)].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('')
}

export async function storeAsset(dataUrl) {
  const ref = await refFor(dataUrl)
  memory.set(ref, dataUrl)
  try { localStorage.setItem(assetKey(ref), dataUrl) } catch {}
  return ref
}

export function localAsset(ref) {
  if (!assetRef(ref)) return null
  return memory.get(ref) || localStorage.getItem(assetKey(ref)) || null
}

// Keep a picture that someone else sent, after checking it is what it says it is.
export async function acceptAsset(ref, dataUrl) {
  if (!assetRef(ref) || !imageData(dataUrl, LIMITS.bgImage)) return null
  if (await refFor(dataUrl) !== ref) return null
  memory.set(ref, dataUrl)
  return dataUrl
}

// A profile page travels as text, checked against its fingerprint like a picture.
const pages = new Map() // ref -> page
export async function pageRefFor(json) { return 'p:' + (await refFor(json)).slice(2) }
export async function acceptPage(ref, json) {
  if (typeof ref !== 'string' || !/^p:[0-9a-f]{16}$/.test(ref)) return null
  if (typeof json !== 'string' || json.length > LIMITS.pageJson) return null
  if (await pageRefFor(json) !== ref) return null
  let page
  try { page = normalizePage(JSON.parse(json)) } catch { return null }
  pages.set(ref, page)
  return page
}
export const cachedPage = ref => pages.get(ref) || null

function pruneAssets(p) {
  const keep = new Set(profileAssets(p).map(assetKey))
  for (let i = localStorage.length - 1; i >= 0; i--) {
    const k = localStorage.key(i)
    if (k?.startsWith('lodge.asset.') && !keep.has(k) && !(pruneAssets.draft || new Set()).has(k)) localStorage.removeItem(k)
  }
}
// Every picture a profile uses, so they're kept, shared and saved to a file together.
export function profileAssets(p) {
  const pics = (p.page?.sections || []).flatMap(s => s.images || [])
  return [p.look?.bgImage, p.look?.chatImage, p.look?.cursorImage, p.banner?.image, ...pics].filter(Boolean)
}
// While the editor is open, pictures it is trying out must not be cleaned up.
export function holdAssets(refs) { pruneAssets.draft = new Set(refs.filter(Boolean).map(assetKey)) }

// ---------- pictures from files ----------

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader()
    r.onload = () => resolve(String(r.result))
    r.onerror = () => reject(r.error)
    r.readAsDataURL(file)
  })
}

// Turns a picture file into a small data URL. Small GIFs are kept as they are, so they still move.
export async function pictureFrom(file, {maxW, maxH, maxBytes, square = false, png = false}) {
  if (!file || !/^image\/(png|jpeg|webp|gif)$/.test(file.type)) throw new Error('Pick a PNG, JPG, WebP or GIF picture.')
  if (file.type === 'image/gif' && file.size * 1.37 < maxBytes) {
    const raw = await readAsDataUrl(file)
    if (imageData(raw, maxBytes)) return raw
  }
  const bmp = await createImageBitmap(file)
  let sx = 0, sy = 0, sw = bmp.width, sh = bmp.height
  if (square) {
    const s = Math.min(sw, sh)
    sx = (sw - s) / 2; sy = (sh - s) / 2; sw = sh = s
  }
  let scale = Math.min(1, maxW / sw, maxH / sh)
  for (let attempt = 0; attempt < 8; attempt++) {
    const c = document.createElement('canvas')
    c.width = Math.max(1, Math.round(sw * scale))
    c.height = Math.max(1, Math.round(sh * scale))
    c.getContext('2d').drawImage(bmp, sx, sy, sw, sh, 0, 0, c.width, c.height)
    const out = png ? c.toDataURL('image/png') : c.toDataURL('image/webp', attempt < 3 ? 0.85 - attempt * 0.12 : 0.6)
    if (out.length <= maxBytes && IMAGE_DATA.test(out)) return out
    if (attempt >= 2 || png) scale *= 0.8
  }
  throw new Error('That picture is too big even after shrinking it.')
}

// ---------- turning a look into CSS ----------

const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
const toHex = a => '#' + a.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')
const mix = (a, b, t) => toHex(rgb(a).map((v, i) => v + (rgb(b)[i] - v) * t))
export const alpha = (h, a) => `rgba(${rgb(h).join(',')},${a})`
const lum = h => {
  const [r, g, b] = rgb(h).map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export const readableOn = h => (lum(h) > 0.4 ? '#16120c' : '#fdfaf4')

function patternCss(kind, c) {
  const p = {
    dots: `radial-gradient(${c} 1.6px, transparent 2px) 0 0/18px 18px`,
    stripes: `repeating-linear-gradient(45deg, ${c} 0 10px, transparent 10px 22px)`,
    checker: `conic-gradient(${c} 25%, transparent 0 50%, ${c} 0 75%, transparent 0) 0 0/40px 40px`,
    grid: `linear-gradient(${c} 1px, transparent 1px) 0 0/24px 24px, linear-gradient(90deg, ${c} 1px, transparent 1px) 0 0/24px 24px`,
    stars: `radial-gradient(${c} 1.2px, transparent 1.6px) 0 0/37px 41px, radial-gradient(${c} 1px, transparent 1.4px) 13px 19px/53px 47px, radial-gradient(${c} 2px, transparent 2.6px) 29px 7px/89px 83px`,
    hearts: `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='40' height='40'><path d='M20 30s-9-5.6-9-11.5A4.6 4.6 0 0 1 20 16a4.6 4.6 0 0 1 9 2.5C29 24.4 20 30 20 30z' fill='${c}'/></svg>`)}") 0 0/40px 40px`,
    waves: `radial-gradient(circle at 50% 0, transparent 14px, ${c} 15px, ${c} 17px, transparent 18px) 0 0/36px 18px`
  }
  return p[kind] || ''
}

export function cursorUrl(look, url) {
  if (look.cursor === 'custom') return url(look.cursorImage) ? {u: url(look.cursorImage), hx: 2, hy: 2} : null
  const c = CURSORS[look.cursor]
  if (!c?.body) return null
  const outline = lum(look.accent) > 0.35 ? '#111111' : '#ffffff'
  const body = c.body.replaceAll('"A"', `"${look.accent}"`).replaceAll('"O"', `"${outline}"`)
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">${body}</svg>`
  return {u: `data:image/svg+xml,${encodeURIComponent(svg)}`, hx: c.hx, hy: c.hy}
}

// The color and text settings of a look, as CSS variables.
export function lookVars(look) {
  const L = normalizeLook(look)
  const see = L.see / 100
  const font = FONTS[L.font]
  const size = Math.round(L.size * (font.scale || 1) * 10) / 10
  const vars = {
    '--bg': L.bg, '--panel': alpha(L.panel, see), '--panel-solid': L.panel, '--panel-2': alpha(mix(L.panel, L.text, 0.08), Math.min(1, see + 0.1)),
    '--head': alpha(L.head, L.headSee / 100), '--line': alpha(L.text, 0.14), '--line-2': alpha(L.text, 0.24),
    '--cream': L.text, '--dim': alpha(L.text, 0.6), '--copper': L.accent, '--copper-light': mix(L.accent, lum(L.accent) > 0.5 ? '#000000' : '#ffffff', 0.22),
    '--on-accent': readableOn(L.accent), '--hover': alpha(L.text, 0.06), '--sel': alpha(L.accent, 0.22), '--sel-line': alpha(L.accent, 0.5),
    '--who': L.other, '--font': font.stack, '--radius': `${L.radius}px`, '--size': `${size}px`
  }
  return vars
}
export const varsCss = vars => Object.entries(vars).map(([k, v]) => `${k}:${v}`).join(';')

// The background layers of a look: darkened picture, pattern, then the color.
export function backgroundLayers(look, url = () => null) {
  const L = normalizeLook(look)
  const layers = []
  if (L.bgImage && url(L.bgImage)) {
    const dim = L.bgDim / 100
    layers.push(`linear-gradient(rgba(0,0,0,${dim}), rgba(0,0,0,${dim}))`)
    layers.push(L.bgMode === 'tile' ? `url("${url(L.bgImage)}") 0 0 repeat` : `url("${url(L.bgImage)}") center/cover no-repeat`)
  }
  if (L.pattern !== 'none') layers.push(patternCss(L.pattern, L.patternColor))
  return [...layers, L.bg].join(', ')
}

// Builds the CSS for a look. `url(ref)` turns a picture reference into a data URL, or null.
export function lookCss(look, url = () => null) {
  const L = normalizeLook(look)
  const vars = lookVars(L)
  const chatLayers = []
  if (L.chatImage && url(L.chatImage)) chatLayers.push(`url("${url(L.chatImage)}") center/cover no-repeat`)
  const cur = cursorUrl(L, url)
  return [
    `:root{${varsCss(vars)}}`,
    `body{background:${backgroundLayers(L, url)};background-attachment:fixed}`,
    `.log{background:${[...chatLayers, alpha(L.chatBg, L.chatSee / 100)].join(', ')}}`,
    cur ? `body, body button, body a, body .node, body label, body select{cursor:url("${cur.u}") ${cur.hx} ${cur.hy}, auto}` : ''
  ].join('\n')
}

// ---------- your own CSS, made safe ----------

// Only rules inside the app window are kept, pictures must be data: images, and nothing
// is loaded from the internet. The toolbar and Settings always stay usable.
export function sanitizeCss(source, {scope = '#app', max = LIMITS.css, self = []} = {}) {
  const removed = []
  const src = text(source, max)
  if (!src.trim()) return {css: '', removed}
  let sheet
  try {
    sheet = new CSSStyleSheet()
    sheet.replaceSync(src)
  } catch {
    return {css: '', removed: ['The style code could not be read.']}
  }
  if (/@import/i.test(src)) removed.push('@import (nothing is loaded from the internet)')
  const top = new RegExp(`^(:root|html|body${self.map(x => '|' + x.replace(/[.#]/g, '\\$&')).join('')})(?![\\w-])`, 'i')
  const scoped = sel => sel.split(',').map(s => {
    s = s.trim()
    if (!s) return ''
    if (s.startsWith(scope) && !/[\w-]/.test(s[scope.length] || '')) return s
    if (top.test(s)) return s.replace(top, scope)
    return `${scope} ${s}`
  }).filter(Boolean).join(', ')
  const style = (rule, where) => {
    const keep = []
    for (let i = 0; i < rule.style.length; i++) {
      const prop = rule.style[i]
      const value = rule.style.getPropertyValue(prop)
      const urls = value.match(/url\([^)]*\)/gi) || []
      if (urls.some(u => !/^url\(\s*["']?data:image\/(png|jpeg|webp|gif|svg\+xml)[;,]/i.test(u))) {
        removed.push(`${prop} in ${where} (only pasted-in data: pictures are allowed)`)
        continue
      }
      if (/expression|javascript:/i.test(value) || /^-moz-binding|^behavior$/i.test(prop)) { removed.push(`${prop} in ${where}`); continue }
      keep.push(`${prop}:${value}${rule.style.getPropertyPriority(prop) ? ' !important' : ''}`)
    }
    return keep.join(';')
  }
  const walk = rules => {
    const out = []
    for (const rule of rules) {
      if (rule instanceof CSSStyleRule) {
        if (rule.cssRules?.length) { removed.push(`nested rules in ${rule.selectorText}`); }
        const sel = scoped(rule.selectorText)
        if (sel) out.push(`${sel}{${style(rule, rule.selectorText)}}`)
      } else if (rule instanceof CSSMediaRule) {
        out.push(`@media ${rule.conditionText}{${walk(rule.cssRules).join('')}}`)
      } else if (rule instanceof CSSSupportsRule) {
        out.push(`@supports ${rule.conditionText}{${walk(rule.cssRules).join('')}}`)
      } else if (rule instanceof CSSKeyframesRule) {
        if (/url\(/i.test(rule.cssText)) removed.push(`@keyframes ${rule.name} (pictures in animations)`)
        else out.push(rule.cssText)
      } else {
        removed.push((rule.cssText || '').split('{')[0].trim().slice(0, 40) || 'an unknown rule')
      }
    }
    return out
  }
  return {css: walk(sheet.cssRules).join('\n'), removed}
}

// Always added after anyone's own CSS, so the controls can't be hidden or covered.
export const SAFETY_CSS = `
#app#app#app > .toolbar{display:flex!important;visibility:visible!important;opacity:1!important;pointer-events:auto!important;position:relative!important;z-index:2147483646!important;transform:none!important;filter:none!important;clip-path:none!important;min-height:44px!important;inset:auto!important}
#app#app#app #settingsBtn,#app#app#app #profileBtn{display:flex!important;visibility:visible!important;opacity:1!important;pointer-events:auto!important;transform:none!important;filter:none!important;width:auto!important;height:auto!important;position:static!important}
#app#app#app #settingsBtn *,#app#app#app #profileBtn *{visibility:visible!important;opacity:1!important}
`

// ---------- putting a look on the page ----------

let trail = null
export function applyLook({look, css = '', url}) {
  addFonts()
  const sheet = (id) => {
    let el = document.getElementById(id)
    if (!el) {
      el = document.createElement('style')
      el.id = id
      document.head.append(el)
    }
    return el
  }
  sheet('lookStyle').textContent = lookCss(look, url)
  const safe = sanitizeCss(css)
  sheet('customStyle').textContent = safe.css ? `${safe.css}\n${SAFETY_CSS}` : ''
  setTrail(normalizeLook(look).trail, normalizeLook(look).accent)
  return safe
}

// ---------- cursor trails ----------

const TRAIL_CHARS = {sparkles: ['✦', '✧', '·', '✶'], stars: ['★', '☆'], hearts: ['♥', '♡'], bubbles: ['○', '◦', '°']}
function setTrail(kind, accent) {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  if (trail && (trail.kind !== kind || reduce)) { trail.stop(); trail = null }
  if (kind === 'none' || reduce) return
  if (trail) { trail.color = accent; return }
  const layer = document.createElement('div')
  layer.className = 'trail-layer'
  document.body.append(layer)
  let last = 0
  const onMove = e => {
    const now = performance.now()
    if (now - last < 28 || layer.childElementCount > 40) return
    last = now
    const s = document.createElement('span')
    const chars = TRAIL_CHARS[kind]
    s.textContent = chars[Math.floor(Math.random() * chars.length)]
    s.style.cssText = `left:${e.clientX + (Math.random() * 12 - 6)}px;top:${e.clientY + (Math.random() * 12 - 6)}px;color:${t.color};font-size:${10 + Math.random() * 10}px`
    if (kind === 'bubbles') s.classList.add('up')
    layer.append(s)
    setTimeout(() => s.remove(), 900)
  }
  addEventListener('pointermove', onMove, {passive: true})
  const t = {kind, color: accent, stop: () => { removeEventListener('pointermove', onMove); layer.remove() }}
  trail = t
}

// What a person's chat lines look like, as an inline style. Only checked values get in.
export function chatStyle(raw) {
  const c = normalizeChat(raw)
  const parts = []
  if (c.font !== 'inherit') parts.push(`font-family:${FONTS[c.font].stack}`)
  if (c.color) parts.push(`color:${c.color}`)
  const scale = c.font !== 'inherit' ? (FONTS[c.font].scale || 1) : 1
  if (c.size !== 100 || scale !== 1) parts.push(`font-size:${Math.round(c.size * scale)}%`)
  if (c.bold) parts.push('font-weight:700')
  if (c.italic) parts.push('font-style:italic')
  // Without a color of their own, the glow is white: a dark glow just looks smudged.
  if (c.glow) parts.push(`text-shadow:0 0 6px ${c.color || '#ffffff'}, 0 0 12px ${c.color || '#ffffff'}`)
  return parts.join(';').replace(/"/g, "'")
}
export const nameStyle = raw => {
  const c = normalizeChat(raw)
  return c.nameColor ? `color:${c.nameColor}` : ''
}

// The banner's background: their picture, or a blend of two colors.
export function bannerBackground(raw, look, url = () => null) {
  const b = normalizeBanner(raw)
  const L = normalizeLook(look)
  const c1 = b.color || L.head
  const c2 = b.color2 || L.accent
  const pic = b.image && url(b.image)
  const pos = {top: 'top', center: 'center', bottom: 'bottom'}[b.pos]
  if (pic) return b.mode === 'tile' ? `url("${pic}") 0 0 repeat, ${c1}` : `url("${pic}") center ${pos}/cover no-repeat, ${c1}`
  return `linear-gradient(120deg, ${c1}, ${c2})`
}

// A person's profile card, in their own colors. `esc` makes text safe for HTML.
export function cardHtml(raw, name, esc, url = () => null) {
  const p = normalizeProfile(raw)
  const L = p.look
  const C = pageColors(p, url)
  const nameColor = C.name
  const face = p.avatar
    ? `<img class="avatar" src="${p.avatar}" alt="" style="border-color:${L.accent}">`
    : `<span class="avatar" style="border-color:${L.accent};color:${L.accent};background:${L.panel}">${esc((String(name || '?').trim()[0] || '?').toUpperCase())}</span>`
  return `<div class="card" style="background:${C.box};color:${C.text};border-color:${alpha(L.accent, 0.6)};font-family:${FONTS[L.font].stack.replace(/"/g, "'")}">
    <div class="card-banner" style="background:${bannerBackground(p.banner, L, url).replace(/"/g, "'")};opacity:${C.banner}"></div>
    <div class="card-top">${face}<div><div class="card-name" style="color:${nameColor}">${esc(name)}</div>${p.status ? `<div class="card-status">${esc(p.status)}</div>` : ''}</div></div>
    ${p.about ? `<div class="card-about">${esc(p.about)}</div>` : ''}
  </div>`
}
