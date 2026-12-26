import {openRoom, newRoomCode, cleanCode, appUrl} from './room.js'
import {loadProfile, saveProfile, normalizeProfile, normalizeChat, applyLook, localAsset, acceptAsset, chatStyle, nameStyle, cardHtml,
  pageRefFor, acceptPage, cachedPage, pageIsEmpty} from './profile.js'
import {openEditor} from './editor.js'
import {openCamera} from './camera.js'
import {showPage, pageShownFor, refreshPagePictures, setupPageDialog} from './page.js'

const $ = id => document.getElementById(id)
const VOICE_CAP = 6
const HISTORY_CAP = 300

// ---------- settings (kept on this computer) ----------

const settings = Object.assign({
  name: '', mic: '', speaker: '', mode: 'vad', pttKey: 'Backquote', threshold: 0.02,
  noise: true, sounds: true, volumes: {}, recent: [], ownerStyle: true, owned: [], embeds: true, autoplay: true,
  shareVolumes: {}, videoView: 'focus', screenMode: 'smooth'
}, JSON.parse(localStorage.getItem('lodge.settings') || '{}'))
// Camera look: which camera, picture size, background blur, brightness, and whether your own preview is mirrored.
settings.cam = {device: '', quality: '720', bg: 'off', bright: 100, mirror: true, ...settings.cam}
const saveSettings = () => localStorage.setItem('lodge.settings', JSON.stringify(settings))

// ---------- icons ----------

const svg = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`
const MIC = '<path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'
const HEAD = '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect x="3" y="14" width="4" height="6" rx="1"/><rect x="17" y="14" width="4" height="6" rx="1"/>'
const SLASH = '<path d="M4 4l16 16"/>'
const I = {
  mic: svg(MIC), micOff: svg(MIC + SLASH), head: svg(HEAD), headOff: svg(HEAD + SLASH),
  cam: svg('<rect x="3" y="7" width="12" height="10" rx="2"/><path d="M15 11l6-3v8l-6-3z"/>'),
  screen: svg('<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>'),
  leave: svg('<path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9"/>'),
  add: svg('<path d="M4 5h16v11H9l-5 4z"/><path d="M12 8v5M9.5 10.5h5"/>'),
  link: svg('<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'),
  obs: svg('<circle cx="12" cy="12" r="2"/><path d="M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7M5.6 5.6a9 9 0 0 0 0 12.8M18.4 5.6a9 9 0 0 1 0 12.8"/>'),
  gear: svg('<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>'),
  server: svg('<rect x="4" y="4" width="16" height="7" rx="1.5"/><rect x="4" y="13" width="16" height="7" rx="1.5"/><path d="M8 7.5h.01M8 16.5h.01"/>'),
  chan: svg('<path d="M4 5h16v11H9l-5 4z"/>'),
  idle: svg('<circle cx="12" cy="8" r="3.5"/><path d="M5 20a7 7 0 0 1 14 0"/>'),
  profile: svg('<circle cx="10" cy="8" r="3.5"/><path d="M3 20a7 7 0 0 1 11-5.7"/><path d="M18 13l1.2 2.5 2.8.4-2 1.9.5 2.7-2.5-1.3-2.5 1.3.5-2.7-2-1.9 2.8-.4z"/>')
}
const tool = (id, icon, label) => { $(id).innerHTML = `${icon}<span class="tl">${label}</span>` }

// ---------- state ----------

let room = null
let code = ''
let me = ''
let member = null // per-user state: {role, name, voice, muted, deaf, speaking, cam, screen}
let layout = null // shared state: {voice: [room names]}
const act = {}
let tab = 'space' // which chat tab is open: 'space' or 'room:<name>'
let selected = 'space' // what the info pane shows: 'space', 'room:<name>' or 'person:<id>'
const messages = new Map() // chat key -> [{id, ch, from, name, text, ts}]
const events = [] // local "Sam joined Lounge" lines for the space tab
const unread = new Set()
let historyAsked = false

// ---------- profiles and looks ----------

let profile = loadProfile() // this computer's own profile, see profile.js
let profileState = null // everyone's public profile in the space
let theme = null // shared: the space owner's look {ownerPid, ownerName, look, css}
let previewing = null // the editor's draft while it's open
let plainNow = false // Ctrl+Shift+L: show your own look in someone else's space for a while

// Your page goes out as text on request, checked against this fingerprint.
let myPage = {json: '', ref: null}
async function refreshPageRef() {
  if (pageIsEmpty(profile.page)) { myPage = {json: '', ref: null}; return }
  const json = JSON.stringify(profile.page)
  myPage = {json, ref: await pageRefFor(json)}
}
const publicProfile = () => {
  const {pid, status, about, avatar, chat, look, banner} = profile
  return {pid, status, about, avatar, chat, look, banner, pageRef: myPage.ref}
}
const profileOf = id => (id === me ? publicProfile() : normalizeProfile(profileState?.get(id)))
const ownerUserId = () => {
  const pid = theme?.get()?.ownerPid
  if (!pid) return null
  if (pid === profile.pid) return me
  return Object.entries(profileState?.getAll() || {}).find(([, p]) => p?.pid === pid)?.[0] || null
}
const spaceTheme = () => {
  const t = theme?.get()
  if (!t || typeof t !== 'object' || !t.ownerPid) return null
  const n = normalizeProfile({look: t.look, css: t.css})
  return {ownerPid: String(t.ownerPid).slice(0, 16), ownerName: cleanName(t.ownerName), look: n.look, css: n.css}
}

function currentLook() {
  if (previewing) return {look: previewing.look, css: previewing.css, from: me}
  const t = spaceTheme()
  if (room && t && settings.ownerStyle && !plainNow) return {look: t.look, css: t.css, from: ownerUserId()}
  return {look: profile.look, css: profile.css, from: me}
}
function refreshLook() {
  const c = currentLook()
  applyLook({look: c.look, css: c.css, url: ref => localAsset(ref) || (askAsset(ref, c.from), null)})
}

// Pictures (backgrounds, cursors) are fetched from the person who has them, once.
const askedAssets = new Map() // ref -> time asked
async function askAsset(ref, prefer) {
  if (!room || !act.asset || !ref) return
  if (Date.now() - (askedAssets.get(ref) || 0) < 60_000) return
  askedAssets.set(ref, Date.now())
  const others = Object.keys(member?.getAll() || {}).filter(id => id !== me && id !== prefer)
  const order = [prefer, ...others].filter(id => id && id !== me)
  for (const target of order) {
    try {
      const data = await act.asset.request(ref, {target, timeoutMs: 20000})
      if (typeof data === 'string' && await acceptAsset(ref, data)) {
        refreshLook()
        refreshPagePictures()
        renderInfo()
        return
      }
    } catch {}
  }
}

async function publishTheme() {
  if (!theme || !settings.owned.includes(code)) return
  try { await theme.set({ownerPid: profile.pid, ownerName: settings.name, look: profile.look, css: profile.css}) } catch (err) { toast(`Couldn't share your look: ${err.message}`) }
}

// A picture for someone's card or page: from this computer, or asked for from them.
const pictureFrom = owner => ref => localAsset(ref) || (askAsset(ref, owner), null)

// Opens a person's profile page. Their page text is fetched from them the first time.
async function openPage(id) {
  const m = members()[id]
  const name = id === me ? settings.name : m?.name || 'Someone'
  const view = {url: pictureFrom(id), mode: settings.embeds ? 'on' : 'click', autoplay: settings.autoplay && settings.embeds}
  if (id === me) return showPage({...profile}, name, view)
  const p = profileOf(id)
  if (!p.pageRef) return showPage(p, name, view)
  const have = cachedPage(p.pageRef)
  if (have) return showPage({...p, page: have}, name, view)
  showPage(p, name, {...view, loading: true})
  try {
    const json = await act.asset.request(p.pageRef, {target: id, timeoutMs: 20000})
    const page = await acceptPage(p.pageRef, json)
    if (pageShownFor() !== p.pid) return
    showPage({...p, page: page || undefined}, name, view)
    if (!page) toast("Couldn't load their page.")
  } catch {
    if (pageShownFor() === p.pid) { showPage(p, name, view); toast("Couldn't load their page. They may have just left.") }
  }
}

function editProfile() {
  openEditor({
    profile,
    openPage: draft => showPage(draft, room ? settings.name : cleanName($('nameInput').value || settings.name), {url: ref => localAsset(ref), mode: settings.embeds ? 'on' : 'click', autoplay: false}),
    name: room ? settings.name : cleanName($('nameInput').value || settings.name),
    onPreview: draft => { previewing = draft; refreshLook() },
    onClose: () => { previewing = null; refreshLook() },
    onSave: async p => {
      previewing = null
      profile = {...p, pid: profile.pid}
      if (!saveProfile(profile)) toast("Your pictures are too big to keep on this computer. Try smaller ones.")
      await refreshPageRef()
      refreshLook()
      if (room) {
        await profileState?.set(publicProfile()).catch(err => toast(`Couldn't share your profile: ${err.message}`))
        await publishTheme()
        render()
      }
    }
  })
}

const voice = {
  channel: null,
  mic: null, // raw mic stream from the device
  send: null, // what peers get: the mic track, gated by mute / PTT / voice activity
  cam: null, // your camera (from camera.js), when on
  screen: null, // the screen you share, when on (with its sound, if you ticked Share audio)
  sentVoice: new Set(),
  sentCam: new Set(),
  sentScreen: new Set(),
  analyser: null,
  level: 0,
  gateOpen: false,
  pttDown: false,
  muted: false,
  deaf: false,
  lastLoud: 0
}
const remoteAudio = new Map() // userId -> <audio>
const remoteVideo = new Map() // `${userId}|cam` or `${userId}|screen` -> {userId, type, stream, since}
const shareAudio = new Map() // userId -> <audio> playing the sound of their screen share

// ---------- helpers ----------

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c])
const cleanName = s => String(s || '').trim().slice(0, 32) || 'Guest'
const cleanRoomName = s => String(s || '').trim().replace(/[<>]/g, '').slice(0, 24)
const cleanKey = s => {
  s = String(s || '')
  if (s.startsWith('room:')) return 'room:' + cleanRoomName(s.slice(5))
  return 'space'
}
const initial = n => (cleanName(n)[0] || '?').toUpperCase()
const clock = ts => new Date(ts).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'})

function toast(text) {
  const t = $('toast')
  t.textContent = text
  t.hidden = false
  clearTimeout(toast.timer)
  toast.timer = setTimeout(() => { t.hidden = true }, 2200)
}

let audioCtx = null
function ctx() {
  audioCtx = audioCtx || new AudioContext()
  if (audioCtx.state === 'suspended') audioCtx.resume()
  return audioCtx
}
function chime(up = true) {
  if (!settings.sounds) return
  try {
    const c = ctx()
    const o = c.createOscillator()
    const g = c.createGain()
    o.frequency.setValueAtTime(up ? 520 : 780, c.currentTime)
    o.frequency.linearRampToValueAtTime(up ? 780 : 520, c.currentTime + 0.12)
    g.gain.setValueAtTime(0.08, c.currentTime)
    g.gain.exponentialRampToValueAtTime(0.001, c.currentTime + 0.25)
    o.connect(g).connect(c.destination)
    o.start()
    o.stop(c.currentTime + 0.25)
  } catch {}
}

function members() {
  const out = {}
  for (const [id, m] of Object.entries(member?.getAll() || {})) if (m && m.role === 'member') out[id] = m
  const self = member?.get(me)
  if (self) out[me] = {...self, speaking: voice.gateOpen && !voice.muted}
  return out
}
const nameOf = id => (id === me ? settings.name : member?.get(id)?.name) || 'Someone'

function logEvent(text) {
  events.push({ts: Date.now(), text})
  if (events.length > 200) events.shift()
  if (tab === 'space') renderMessages()
}

// ---------- connect window ----------

function renderRecent() {
  const list = settings.recent.filter(Boolean)
  $('recentWrap').hidden = !list.length
  $('recentList').innerHTML = list.map(c => `<button type="button" class="recent-btn" data-code="${esc(c)}">${I.server}${esc(c)}</button>`).join('')
  $('recentList').querySelectorAll('button').forEach(b => { b.onclick = () => enterSpace(b.dataset.code) })
}

function lobbyError(msg) {
  $('lobbyError').textContent = msg
  $('lobbyError').hidden = false
}

async function enterSpace(rawCode, {own = false} = {}) {
  code = cleanCode(rawCode)
  if (!code) return lobbyError('Type a space code, or press New space.')
  if (own) settings.owned = [code, ...settings.owned.filter(c => c !== code)].slice(0, 30)
  settings.name = cleanName($('nameInput').value || settings.name)
  settings.recent = [code, ...settings.recent.filter(c => c !== code)].slice(0, 6)
  saveSettings()
  $('createBtn').disabled = $('joinBtn').disabled = true
  try {
    room = await openRoom(code)
  } catch (err) {
    $('createBtn').disabled = $('joinBtn').disabled = false
    return lobbyError(`Couldn't open the space: ${err.message}`)
  }
  me = (await room.getSelf()).userId
  history.replaceState(null, '', `#space=${code}`)
  $('lobby').hidden = true
  $('app').hidden = false

  loadLocalHistory()

  member = room.makeUserState('member', null)
  layout = room.makeState('layout', {voice: ['Lounge', 'Gaming', 'AFK']})
  act.msg = room.makeAction('msg')
  act.history = room.makeAction('history', {kind: 'request'})
  act.asset = room.makeAction('asset', {kind: 'request'})
  act.asset.onRequest(ref => {
    if (typeof ref !== 'string') return null
    if (ref === myPage.ref) return myPage.json
    return localAsset(ref) || null
  })
  profileState = room.makeUserState('profile', null, {maxBytes: 40000})
  theme = room.makeState('theme', null, {
    maxBytes: 24000,
    // Once a space has an owner, only that owner's profile can restyle it.
    validate: (next, {prev}) => !prev?.ownerPid || next?.ownerPid === prev.ownerPid
  })

  await member.set({role: 'member', name: settings.name, voice: null, muted: false, deaf: false, speaking: false, cam: false, screen: false})
  await refreshPageRef()
  await profileState.set(publicProfile()).catch(() => {})
  profileState.onChange((value, c) => {
    if (!c.self && value?.pid && value.pid === theme.get()?.ownerPid) refreshLook()
    render()
  }, {replay: true})
  theme.onChange(() => { refreshLook(); render() }, {replay: true})
  publishTheme()
  logEvent(`You connected to ${code}`)

  member.onChange((value, c) => {
    if (c.self) return
    const prev = c.prev
    if (value?.role === 'member' || prev?.role === 'member') {
      const who = value?.name || prev?.name || 'Someone'
      if (!prev && value) logEvent(`${who} connected`)
      else if (prev && !value) logEvent(`${who} disconnected`)
      else if (prev?.voice !== value?.voice) logEvent(value?.voice ? `${who} joined ${value.voice}` : `${who} left ${prev.voice}`)
    }
    if (voice.channel && prev?.voice !== value?.voice && value?.role === 'member') {
      if (value?.voice === voice.channel) chime(true)
      else if (prev?.voice === voice.channel) chime(false)
    }
    if (value?.role === 'member') askHistory(c.userId)
    if (!value || value.voice !== voice.channel) dropRemote(c.userId)
    if (value && !value.cam) dropVideo(c.userId, 'cam')
    if (value && !value.screen) dropVideo(c.userId, 'screen')
    syncSends()
    render()
  }, {replay: true})

  room.onUserLeave(({userId}) => {
    voice.sentVoice.delete(userId)
    voice.sentCam.delete(userId)
    voice.sentScreen.delete(userId)
    dropRemote(userId)
    if (selected === `person:${userId}`) selected = 'space'
    render()
  })

  layout.onChange(() => render(), {replay: true})

  room.onPeerStream((stream, {userId, metadata}) => {
    if (metadata?.kind === 'video') return showVideo(userId, stream, metadata.type === 'screen' ? 'screen' : 'cam')
    attachAudio(userId, stream)
  }, {replay: true})

  act.msg.onMessage((m, {userId}) => addMessage({...m, from: userId, name: nameOf(userId)}))
  act.history.onRequest(() => exportHistory())
  room.onError(err => toast(`Connection problem: ${err.message || err.code}`))

  openTab('space')
  render()
}

// ---------- chat ----------

// Catch up on messages sent while we were away, from the first person we meet.
async function askHistory(userId) {
  if (historyAsked) return
  historyAsked = true
  try {
    const list = await act.history.request(null, {target: userId, timeoutMs: 8000})
    if (Array.isArray(list)) list.forEach(m => addMessage(m, {quiet: true, noSave: true}))
    saveLocalHistory()
    renderMessages()
    renderTabs()
  } catch { historyAsked = false }
}

function storageKey() { return `lodge.history.${code}` }

function loadLocalHistory() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey()) || '[]')
    saved.forEach(m => addMessage(m, {quiet: true, noSave: true}))
  } catch {}
}

function saveLocalHistory() {
  localStorage.setItem(storageKey(), JSON.stringify(exportHistory()))
}

function exportHistory() {
  const all = []
  for (const list of messages.values()) all.push(...list.slice(-HISTORY_CAP))
  return all
}

function addMessage(m, {quiet = false, noSave = false} = {}) {
  if (!m || typeof m.text !== 'string' || !m.id) return
  const ch = cleanKey(m.ch)
  const list = messages.get(ch) || []
  if (list.some(x => x.id === m.id)) return
  list.push({id: String(m.id).slice(0, 64), ch, from: String(m.from || ''), name: cleanName(m.name), text: m.text.slice(0, 2000), ts: Number(m.ts) || Date.now(), style: normalizeChat(m.style)})
  list.sort((a, b) => a.ts - b.ts)
  if (list.length > HISTORY_CAP) list.splice(0, list.length - HISTORY_CAP)
  messages.set(ch, list)
  if (!noSave) saveLocalHistory()
  if (quiet) return
  if (ch === tab) renderMessages()
  else {
    unread.add(ch)
    renderTabs()
  }
}

function openTab(key) {
  tab = key
  unread.delete(key)
  $('msgInput').placeholder = key === 'space' ? `Message everyone in ${code}` : `Message ${key.slice(5)}`
  renderTabs()
  renderMessages()
}

function renderTabs() {
  const tabs = [['space', code || 'Space', I.server]]
  if (voice.channel) tabs.push([`room:${voice.channel}`, voice.channel, I.chan])
  if (!tabs.some(([k]) => k === tab)) tab = 'space'
  $('tabs').innerHTML = tabs.map(([k, label, icon]) =>
    `<button type="button" class="tab ${k === tab ? 'active' : ''} ${unread.has(k) ? 'unread' : ''}" data-tab="${esc(k)}">${icon}${esc(label)}</button>`).join('')
  $('tabs').querySelectorAll('[data-tab]').forEach(b => { b.onclick = () => openTab(b.dataset.tab) })
}

function renderMessages() {
  const box = $('messages')
  const list = (messages.get(tab) || []).map(m => ({...m, kind: 'msg'}))
  if (tab === 'space') list.push(...events.map(e => ({...e, kind: 'event'})))
  list.sort((a, b) => a.ts - b.ts)
  box.innerHTML = list.map(m => {
    const time = `<span class="ts">[${esc(clock(m.ts))}]</span>`
    if (m.kind === 'event') return `<div class="line event">${time} ${esc(m.text)}</div>`
    const body = esc(m.text).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>')
    return `<div class="line">${time} <b class="who ${m.from === me ? 'mine' : ''}" style="${nameStyle(m.style)}">&lt;${esc(m.name)}&gt;</b> <span class="text" style="${chatStyle(m.style)}">${body}</span></div>`
  }).join('') || `<div class="line event">Nothing here yet.</div>`
  box.scrollTop = box.scrollHeight
}

$('composer').onsubmit = e => {
  e.preventDefault()
  const text = $('msgInput').value.trim().slice(0, 2000)
  if (!text || !room) return
  const m = {id: crypto.randomUUID(), ch: tab, text, ts: Date.now(), name: settings.name, style: normalizeChat(profile.chat)}
  act.msg.send(m)
  addMessage({...m, from: me})
  $('msgInput').value = ''
}

// ---------- the channel tree ----------

function render() {
  renderTree()
  renderInfo()
  renderToolbar()
  renderTabs()
  renderVideoGrid()
}

function personRow(id, m) {
  const state = m.deaf ? 'deaf' : m.muted ? 'muted' : m.speaking ? 'speaking' : ''
  const icon = m.deaf ? I.headOff : m.muted ? I.micOff : `<span class="led-dot"></span>`
  const tags = `${m.cam ? `<span class="tag" title="Camera on">${I.cam}</span>` : ''}${m.screen ? `<span class="tag" title="Sharing a screen">${I.screen}</span>` : ''}`
  const p = profileOf(id)
  const face = p.avatar ? `<img class="mini-avatar" src="${p.avatar}" alt="">` : ''
  const color = state === '' ? nameStyle(p.chat) : ''
  return `<div class="node person ${state} ${selected === `person:${id}` ? 'sel' : ''}" data-person="${esc(id)}" data-select="person:${esc(id)}" title="${esc(m.name)}${p.status ? ` · ${esc(p.status)}` : ''}${m.muted ? ' (mic muted)' : ''}${m.deaf ? ' (speakers muted)' : ''}"><span class="st">${icon}</span>${face}<span class="pname" style="${color}">${esc(m.name)}</span>${id === me ? '<span class="you">you</span>' : ''}${tags}</div>`
}

function renderTree() {
  if (!layout) return
  const lay = layout.get() || {voice: []}
  const all = members()
  const people = Object.entries(all).sort((a, b) => a[1].name.localeCompare(b[1].name))
  let html = `<div class="node root ${selected === 'space' ? 'sel' : ''}" data-select="space"><span class="ic">${I.server}</span><b id="spaceName">${esc(code)}</b><span class="count">${people.length} online</span></div>`
  for (const vc of lay.voice) {
    const inside = people.filter(([, m]) => m.voice === vc)
    const full = inside.length >= VOICE_CAP
    html += `<div class="branch"><div class="node chan ${vc === voice.channel ? 'here' : ''} ${selected === `room:${vc}` ? 'sel' : ''} ${full ? 'full' : ''}" data-voice="${esc(vc)}" data-select="room:${esc(vc)}" title="Double-click to join"><span class="ic">${I.chan}</span><span class="cname">${esc(vc)}</span><span class="count">${inside.length ? `${inside.length}/${VOICE_CAP}` : ''}</span></div>`
    html += inside.map(([id, m]) => personRow(id, m)).join('') + '</div>'
  }
  const idle = people.filter(([, m]) => !m.voice)
  if (idle.length) {
    html += `<div class="branch"><div class="node chan idle"><span class="ic">${I.idle}</span><span class="cname">Not in a room</span></div>${idle.map(([id, m]) => personRow(id, m)).join('')}</div>`
  }
  $('tree').innerHTML = html
}
// One handler on the whole tree, so clicks still land while the list redraws.
$('tree').addEventListener('click', e => {
  const n = e.target.closest('[data-select]')
  if (!n) return
  // On a phone there's no room for the info panel, so a tap on a room joins it.
  if (n.dataset.voice && matchMedia('(max-width: 720px)').matches) return joinVoice(n.dataset.voice)
  if (n.dataset.select !== selected) { selected = n.dataset.select; renderTree(); renderInfo() }
})
$('tree').addEventListener('dblclick', e => {
  const n = e.target.closest('[data-voice]')
  if (n) return joinVoice(n.dataset.voice)
  const who = e.target.closest('[data-person]')
  if (who) openPage(who.dataset.person)
})

let draggingVol = false
$('info').addEventListener('pointerdown', e => { if (e.target.matches('.vol')) draggingVol = true })
window.addEventListener('pointerup', () => { if (draggingVol) { draggingVol = false; renderInfo() } })

function styledBy() {
  const t = spaceTheme()
  if (!t) return ''
  if (t.ownerPid === profile.pid) return '<p class="muted small styled-by">This is your space, so it wears your look. Change it with Profile in the toolbar.</p>'
  const showing = settings.ownerStyle && !plainNow
  return `<p class="muted small styled-by">Styled by ${esc(t.ownerName)}. <a href="#" id="infoOwnLook">${showing ? 'Show my own look instead' : `Show ${esc(t.ownerName)}'s look`}</a></p>`
}

function toggleOwnLook(e) {
  e?.preventDefault?.()
  if (!settings.ownerStyle) { settings.ownerStyle = true; saveSettings(); plainNow = false }
  else plainNow = !plainNow
  refreshLook()
  renderInfo()
}

function renderInfo() {
  if (!layout) return
  const box = $('info')
  if (draggingVol) return // don't redraw under a slider that's being dragged
  const all = members()
  let html = ''
  if (selected.startsWith('room:')) {
    const vc = selected.slice(5)
    if (!(layout.get()?.voice || []).includes(vc)) { selected = 'space'; return renderInfo() }
    const inside = Object.entries(all).filter(([, m]) => m.voice === vc)
    const here = vc === voice.channel
    html = `<div class="info-head">${I.chan}<b>${esc(vc)}</b></div>
      <dl><dt>People</dt><dd>${inside.length} of ${VOICE_CAP}</dd>
      <dt>In the room</dt><dd>${inside.map(([, m]) => esc(m.name)).join(', ') || 'Nobody yet'}</dd></dl>
      <div class="row">${here
        ? '<button type="button" id="infoLeave">Leave room</button>'
        : `<button type="button" class="primary" id="infoJoin" ${inside.length >= VOICE_CAP ? 'disabled' : ''}>Join room</button>`}</div>
      <p class="muted small">${here ? 'Room chat is in the tab below.' : 'Double-click a room in the list to join it.'}</p>`
  } else if (selected.startsWith('person:')) {
    const id = selected.slice(7)
    const m = all[id]
    if (!m) { selected = 'space'; return renderInfo() }
    const status = m.deaf ? 'Speakers muted' : m.muted ? 'Mic muted' : m.speaking ? 'Talking' : m.voice ? 'Listening' : 'Not in a room'
    const vol = Math.round((settings.volumes[id] ?? 1) * 100)
    html = `${cardHtml(profileOf(id), m.name, esc, pictureFrom(id))}
      <div class="row"><button type="button" class="primary" id="infoOpenPage">${id === me ? 'Open your page' : 'Open their page'}</button>${id === me ? '<button type="button" id="infoEditProfile">Edit your profile</button>' : ''}</div>
      <dl><dt>Room</dt><dd>${esc(m.voice || 'None')}</dd><dt>Status</dt><dd>${status}</dd>
      ${m.cam || m.screen ? `<dt>Sharing</dt><dd>${[m.cam && 'Camera', m.screen && 'Screen'].filter(Boolean).join(' and ')}</dd>` : ''}</dl>
      ${id !== me ? `<label>Volume for ${esc(m.name)} <span class="vol-row"><input type="range" class="vol" min="0" max="100" value="${vol}" data-vol="${esc(id)}"><span class="muted small" id="volVal">${vol}%</span></span></label>` : ''}
      ${id !== me && m.screen ? `<label>Sound from ${esc(m.name)}'s screen <span class="vol-row"><input type="range" class="vol" min="0" max="100" value="${Math.round((settings.shareVolumes[id] ?? 1) * 100)}" data-share-vol="${esc(id)}"><span class="muted small" id="shareVolVal">${Math.round((settings.shareVolumes[id] ?? 1) * 100)}%</span></span></label>` : ''}
      ${id !== me && m.voice ? '<div class="row"><button type="button" id="infoObs">Copy OBS link for this person</button></div>' : ''}`
  } else {
    html = `<div class="info-head">${I.server}<b>${esc(code)}</b></div>
      <dl><dt>Online</dt><dd>${Object.keys(all).length}</dd><dt>Rooms</dt><dd>${(layout.get()?.voice || []).length}, up to ${VOICE_CAP} people each</dd>
      <dt>You</dt><dd>${esc(settings.name)}${voice.channel ? `, in ${esc(voice.channel)}` : ''}</dd></dl>
      <div class="row"><button type="button" id="infoInvite">Copy invite link</button></div>
      ${styledBy()}
      <p class="muted small">Double-click a room to join it. Anyone with the space code can come in.</p>`
  }
  box.innerHTML = html
  if ($('infoJoin')) $('infoJoin').onclick = () => joinVoice(selected.slice(5))
  if ($('infoLeave')) $('infoLeave').onclick = leaveVoice
  if ($('infoInvite')) $('infoInvite').onclick = invite
  if ($('infoEditProfile')) $('infoEditProfile').onclick = editProfile
  if ($('infoOpenPage')) $('infoOpenPage').onclick = () => openPage(selected.slice(7))
  if ($('infoOwnLook')) $('infoOwnLook').onclick = toggleOwnLook
  if ($('infoObs')) $('infoObs').onclick = e => {
    const id = selected.slice(7)
    copy(obsLink({voice: all[id].voice, show: 'person', person: id, owner: me}), e.target, 'Copy OBS link for this person')
  }
  box.querySelectorAll('[data-share-vol]').forEach(s => {
    s.oninput = () => {
      settings.shareVolumes[s.dataset.shareVol] = Number(s.value) / 100
      $('shareVolVal').textContent = `${s.value}%`
      saveSettings()
      applyVolumes()
    }
  })
  box.querySelectorAll('[data-vol]').forEach(s => {
    s.oninput = () => {
      settings.volumes[s.dataset.vol] = Number(s.value) / 100
      $('volVal').textContent = `${s.value}%`
      saveSettings()
      applyVolumes()
    }
  })
}

function renderToolbar() {
  tool('muteBtn', voice.muted ? I.micOff : I.mic, voice.muted ? 'Unmute' : 'Mute')
  tool('deafBtn', voice.deaf ? I.headOff : I.head, voice.deaf ? 'Undeafen' : 'Deafen')
  tool('pttBtn', I.mic, 'Hold to talk')
  tool('camBtn', I.cam, 'Camera')
  tool('screenBtn', I.screen, 'Screen')
  tool('leaveVoiceBtn', I.leave, 'Leave')
  tool('addVoice', I.add, 'New room')
  tool('inviteBtn', I.link, 'Invite')
  tool('obsBtn', I.obs, 'OBS')
  tool('settingsBtn', I.gear, 'Settings')
  tool('profileBtn', I.profile, 'Profile')
  $('muteBtn').classList.toggle('on', voice.muted)
  $('deafBtn').classList.toggle('on', voice.deaf)
  $('pttBtn').hidden = settings.mode !== 'ptt'
  $('camBtn').classList.toggle('on', !!voice.cam)
  $('screenBtn').classList.toggle('on', !!voice.screen)
  for (const id of ['camBtn', 'screenBtn', 'leaveVoiceBtn']) $(id).disabled = !voice.channel
  $('statusText').textContent = `Connected to ${code}${voice.channel ? ` · in ${voice.channel}` : ' · not in a room'}`
  $('statusLed').className = `led ${voice.channel ? 'on' : ''}`
  $('meMode').textContent = settings.mode === 'ptt' ? `Push to talk (${keyLabel(settings.pttKey)})` : 'Voice activity'
}

async function addChannel() {
  const name = cleanRoomName(prompt('New room name'))
  if (!name) return
  await layout.set(prev => {
    const list = prev.voice || []
    if (list.includes(name) || list.length >= 20) return prev
    return {...prev, voice: [...list, name]}
  })
}
$('addVoice').onclick = addChannel

// ---------- voice ----------

async function openMic() {
  voice.mic?.getTracks().forEach(t => t.stop())
  voice.mic = await navigator.mediaDevices.getUserMedia({
    audio: {
      deviceId: settings.mic ? {exact: settings.mic} : undefined,
      echoCancellation: settings.noise, noiseSuppression: settings.noise, autoGainControl: settings.noise
    }
  })
  const track = voice.mic.getAudioTracks()[0]
  // Peers get this track; we switch it on and off for mute, push to talk and voice activity.
  if (!voice.send) voice.send = new MediaStream()
  const old = voice.send.getAudioTracks()[0]
  if (old) {
    if (room && voice.sentVoice.size) await room.replaceTrack(old, track).catch(() => {})
    voice.send.removeTrack(old)
    old.stop()
  }
  // A copy of the mic that is never switched off, so we can measure your level.
  const meter = track.clone()
  meter.enabled = true
  voice.send.addTrack(track)
  track.enabled = false
  const c = ctx()
  voice.analyser = c.createAnalyser()
  voice.analyser.fftSize = 1024
  voice.meterTrack?.stop()
  voice.meterTrack = meter
  c.createMediaStreamSource(new MediaStream([meter])).connect(voice.analyser)
  await fillDevices()
}

const buf = new Float32Array(1024)
function tick() {
  if (voice.analyser) {
    voice.analyser.getFloatTimeDomainData(buf)
    let sum = 0
    for (const v of buf) sum += v * v
    voice.level = Math.sqrt(sum / buf.length)
    const now = performance.now()
    if (voice.level > settings.threshold) voice.lastLoud = now
    const wantOpen = !voice.muted && !voice.deaf && !!voice.channel &&
      (settings.mode === 'ptt' ? voice.pttDown : now - voice.lastLoud < 350)
    const track = voice.send?.getAudioTracks()[0]
    if (track && track.enabled !== wantOpen) track.enabled = wantOpen
    // "Speaking" also needs actual sound, so push to talk with silence doesn't light you up.
    const speaking = wantOpen && now - voice.lastLoud < 350
    if (speaking !== voice.gateOpen) {
      voice.gateOpen = speaking
      member?.set(prev => ({...prev, speaking}))
      renderTree()
    }
    const pct = `${Math.min(100, (voice.level / 0.15) * 100)}%`
    $('miniMeter').style.width = pct
    $('miniMeter').classList.toggle('hot', wantOpen && voice.level > settings.threshold)
    if ($('settings').open) {
      $('meterFill').style.width = pct
      $('meterFill').classList.toggle('hot', voice.level > settings.threshold)
    }
  }
  requestAnimationFrame(tick)
}

async function joinVoice(vc) {
  if (vc === voice.channel) return
  const inRoom = Object.values(members()).filter(m => m.voice === vc).length
  if (inRoom >= VOICE_CAP) return toast(`${vc} is full`)
  try {
    if (!voice.mic) await openMic()
  } catch (err) {
    return toast(`Couldn't open your mic: ${err.message}`)
  }
  ctx()
  if (voice.channel) leaveVoiceSends()
  voice.channel = vc
  selected = `room:${vc}`
  await member.set(prev => ({...prev, voice: vc}))
  logEvent(`You joined ${vc}`)
  chime(true)
  syncSends()
  render()
}

function leaveVoiceSends() {
  for (const id of voice.sentVoice) { try { room.removeStream(voice.send, {target: id}) } catch {} }
  for (const id of voice.sentCam) { try { if (voice.cam) room.removeStream(voice.cam.stream, {target: id}) } catch {} }
  for (const id of voice.sentScreen) { try { if (voice.screen) room.removeStream(voice.screen, {target: id}) } catch {} }
  voice.sentVoice.clear()
  voice.sentCam.clear()
  voice.sentScreen.clear()
  for (const id of [...remoteAudio.keys()]) dropRemote(id)
}

async function leaveVoice() {
  if (!voice.channel) return
  const was = voice.channel
  leaveVoiceSends()
  stopCam()
  stopScreen()
  voice.channel = null
  await member.set(prev => ({...prev, voice: null, speaking: false, cam: false, screen: false}))
  logEvent(`You left ${was}`)
  chime(false)
  render()
}
$('leaveVoiceBtn').onclick = leaveVoice

// Decide who gets our voice and video: people in our room, and OBS sources that asked for us.
function syncSends() {
  if (!room || !member) return
  const wantVoice = new Set()
  if (voice.channel) {
    for (const [id, m] of Object.entries(member.getAll())) {
      if (!m || id === me || m.voice !== voice.channel) continue
      if (m.role === 'member') wantVoice.add(id)
      if (m.role === 'obs' && m.owner !== me && (m.want === 'room' || (m.want === 'person' && m.person === me))) wantVoice.add(id)
    }
  }
  for (const id of wantVoice) {
    if (!voice.sentVoice.has(id) && voice.send) {
      voice.sentVoice.add(id)
      room.addStream(voice.send, {target: id, metadata: {kind: 'voice'}}).catch(() => voice.sentVoice.delete(id))
    }
  }
  // Video: people in the room get your camera and your screen. An OBS "one person" source
  // gets one picture: your screen when you share it, otherwise your camera.
  const kinds = [['cam', voice.cam?.stream, voice.sentCam], ['screen', voice.screen, voice.sentScreen]]
  for (const [type, stream, sent] of kinds) {
    const want = new Set()
    if (stream) {
      for (const id of wantVoice) {
        const m = member.get(id)
        if (m?.role === 'obs') {
          if (m.want !== 'person') continue // the room audio source takes sound only
          if (type === 'cam' && voice.screen) continue
        }
        want.add(id)
      }
    }
    for (const id of want) {
      if (sent.has(id)) continue
      sent.add(id)
      room.addStream(stream, {target: id, metadata: {kind: 'video', type}}).then(() => tuneScreenSenders()).catch(() => sent.delete(id))
    }
    for (const id of [...sent]) {
      if (want.has(id)) continue
      try { if (stream) room.removeStream(stream, {target: id}) } catch {}
      sent.delete(id)
    }
  }
  for (const id of [...voice.sentVoice]) {
    if (!wantVoice.has(id)) {
      try { room.removeStream(voice.send, {target: id}) } catch {}
      voice.sentVoice.delete(id)
    }
  }
}

function attachAudio(userId, stream) {
  const m = member?.get(userId)
  if (!voice.channel || !m || m.voice !== voice.channel) return
  let el = remoteAudio.get(userId)
  if (!el) {
    el = new Audio()
    el.autoplay = true
    $('audioBin').append(el)
    remoteAudio.set(userId, el)
  }
  el.srcObject = stream
  if (settings.speaker && el.setSinkId) el.setSinkId(settings.speaker).catch(() => {})
  applyVolumes()
  el.play().catch(() => {})
}

function applyVolumes() {
  for (const [id, el] of remoteAudio) {
    el.volume = Math.max(0, Math.min(1, settings.volumes[id] ?? 1))
    el.muted = voice.deaf
  }
  for (const [id, el] of shareAudio) {
    el.volume = Math.max(0, Math.min(1, settings.shareVolumes[id] ?? 1))
    el.muted = voice.deaf
  }
}

function dropRemote(userId) {
  const el = remoteAudio.get(userId)
  if (el) {
    el.srcObject = null
    el.remove()
    remoteAudio.delete(userId)
  }
  dropVideo(userId)
}

// ---------- camera and screen ----------
// You can have your camera and a screen share on at the same time. Each goes out as its own stream.

const camLook = () => settings.cam

async function startCam() {
  if (!voice.channel) return toast('Join a room first')
  if (voice.cam) return stopCam()
  try {
    const cam = await openCamera({getLook: camLook, onError: () => toast("Background blur couldn't start on this computer, so your camera is showing as is")})
    voice.cam = cam
    cam.onEnded(() => stopCam())
    await member.set(prev => ({...prev, cam: true}))
    await fillDevices().catch(() => {})
    syncSends()
    render()
  } catch (err) {
    if (err.name !== 'NotAllowedError') toast(`Couldn't start your camera: ${err.message}`)
  }
}

function stopCam() {
  if (!voice.cam) return
  for (const id of voice.sentCam) { try { room.removeStream(voice.cam.stream, {target: id}) } catch {} }
  voice.sentCam.clear()
  voice.cam.stop()
  voice.cam = null
  member?.set(prev => ({...prev, cam: false}))
  syncSends() // an OBS "one person" source goes back to your screen, if you share one
  render()
}

async function startScreen() {
  if (!voice.channel) return toast('Join a room first')
  if (voice.screen) return stopScreen()
  try {
    // audio: the picker shows a "Share audio" switch. Chrome and Edge give a tab's sound everywhere,
    // and the whole computer's sound on Windows. Lodge's own sound is left out where the browser can.
    const mode = SCREEN_MODES[settings.screenMode] || SCREEN_MODES.smooth
    const s = await navigator.mediaDevices.getDisplayMedia({
      // Big screens (1440p, 4K) are scaled down to 1080p: the picture still looks sharp, and the
      // computer isn't stuck squeezing millions of extra pixels for every frame.
      video: {frameRate: {ideal: mode.fps, max: mode.fps}, width: {max: 1920}, height: {max: 1080}},
      audio: {echoCancellation: false, noiseSuppression: false, autoGainControl: false, suppressLocalAudioPlayback: false, restrictOwnAudio: true},
      systemAudio: 'include', selfBrowserSurface: 'exclude', surfaceSwitching: 'include'
    })
    const v = s.getVideoTracks()[0]
    v.contentHint = mode.hint
    for (const t of s.getAudioTracks()) t.contentHint = 'music'
    voice.screen = s
    v.onended = () => stopScreen()
    if (!s.getAudioTracks().length) toast('Sharing without sound. To share sound too, start again and switch on "Share audio" in the picker')
    await member.set(prev => ({...prev, screen: true}))
    syncSends()
    render()
    watchScreenStats()
  } catch (err) {
    if (err.name !== 'NotAllowedError') toast(`Couldn't share your screen: ${err.message}`)
  }
}

function stopScreen() {
  if (!voice.screen) return
  for (const id of voice.sentScreen) { try { room.removeStream(voice.screen, {target: id}) } catch {} }
  voice.sentScreen.clear()
  voice.screen.getTracks().forEach(t => t.stop())
  voice.screen = null
  member?.set(prev => ({...prev, screen: false}))
  syncSends()
  render()
}
$('camBtn').onclick = startCam
$('screenBtn').onclick = startScreen

// How a screen share is sent. Each person watching gets their own copy, so your upload is
// shared between them; these are ceilings, and the browser goes lower when the upload is tight.
//   smooth: games and video. Keeps the frame rate up and lets the picture get softer first.
//   sharp:  text and code. Keeps letters crisp and lets the frame rate drop first.
const SCREEN_MODES = {
  smooth: {fps: 60, hint: 'motion', prefer: 'maintain-framerate', kbps: 6000},
  balanced: {fps: 30, hint: 'motion', prefer: 'balanced', kbps: 4000},
  sharp: {fps: 30, hint: 'text', prefer: 'maintain-resolution', kbps: 4000}
}

function screenSenders() {
  const track = voice.screen?.getVideoTracks()[0]
  if (!track || !room?.getPeers) return []
  const out = []
  for (const peer of Object.values(room.getPeers())) {
    for (const sender of peer.connection?.getSenders?.() || []) if (sender.track === track) out.push([peer, sender])
  }
  return out
}

// Tell the browser how to send your screen: frame rate first or sharpness first, and how much it may use.
async function tuneScreenSenders() {
  const mode = SCREEN_MODES[settings.screenMode] || SCREEN_MODES.smooth
  for (const [, sender] of screenSenders()) {
    try {
      const p = sender.getParameters()
      if (!p.encodings?.length) continue
      const want = e => e.maxBitrate === mode.kbps * 1000 && e.maxFramerate === mode.fps
      if (p.degradationPreference === mode.prefer && p.encodings.every(want)) continue
      p.degradationPreference = mode.prefer
      p.encodings = p.encodings.map(e => ({...e, maxBitrate: mode.kbps * 1000, maxFramerate: mode.fps, priority: 'high', networkPriority: 'high'}))
      await sender.setParameters(p)
    } catch {}
  }
}

// While you share, your own screen picture shows how it's going out: frames per second, size,
// and what is holding it back (your upload, or your computer), if anything.
let screenStatsTimer = null
let lastScreenBytes = new Map()
function watchScreenStats() {
  clearInterval(screenStatsTimer)
  lastScreenBytes = new Map()
  voice.screenStats = null
  const started = Date.now()
  screenStatsTimer = setInterval(async () => {
    if (!voice.screen) { clearInterval(screenStatsTimer); voice.screenStats = null; return }
    await tuneScreenSenders()
    const trackId = voice.screen.getVideoTracks()[0]?.id
    const rows = []
    for (const [peer, sender] of screenSenders()) {
      const report = await sender.getStats().catch(() => null)
      if (!report) continue
      report.forEach(r => {
        if (r.type !== 'outbound-rtp' || r.kind !== 'video') return
        const src = r.mediaSourceId && report.get(r.mediaSourceId)
        if (src && src.trackIdentifier && src.trackIdentifier !== trackId) return
        const key = `${peer.userId}|${r.ssrc}`
        const prev = lastScreenBytes.get(key)
        lastScreenBytes.set(key, {bytes: r.bytesSent, t: r.timestamp})
        const kbps = prev ? ((r.bytesSent - prev.bytes) * 8) / (r.timestamp - prev.t) : 0
        rows.push({fps: r.framesPerSecond || 0, height: r.frameHeight || 0, why: r.qualityLimitationReason || 'none', kbps})
      })
    }
    if (!rows.length) { voice.screenStats = null } else {
      const worst = rows.reduce((a, b) => (b.fps < a.fps ? b : a))
      voice.screenStats = {
        fps: Math.round(worst.fps), height: worst.height, viewers: rows.length,
        mbps: rows.reduce((t, r) => t + r.kbps, 0) / 1000,
        // The first ~20 seconds the browser is still finding out how fast your upload is, so it starts small on purpose.
        why: Date.now() - started < 20000 ? 'none' : rows.some(r => r.why === 'cpu') ? 'cpu' : rows.some(r => r.why === 'bandwidth') ? 'bandwidth' : 'none'
      }
    }
    updateOwnScreenTag()
  }, 2000)
}

function updateOwnScreenTag() {
  const tag = document.querySelector(`#videoGrid .tile[data-key="${CSS.escape(`${me}|screen`)}"] .tag span`)
  if (!tag) return
  const st = voice.screenStats
  const why = st?.why === 'bandwidth' ? ' · held back by your upload' : st?.why === 'cpu' ? ' · held back by your computer' : ''
  tag.textContent = st ? `Your screen · ${st.fps} fps${st.height ? ` · ${st.height}p` : ''} · ${st.mbps.toFixed(1)} Mbps up to ${st.viewers} ${st.viewers === 1 ? 'person' : 'people'}${why}` : 'Your screen'
  tag.parentElement.title = 'What your screen share is sending right now. Each person watching gets their own copy, so more watchers use more of your upload.'
}

function showVideo(userId, stream, type) {
  const m = member?.get(userId)
  if (!voice.channel || !m || m.voice !== voice.channel) return
  const key = `${userId}|${type}`
  remoteVideo.set(key, {userId, type, stream, since: remoteVideo.get(key)?.since || Date.now()})
  if (type === 'screen' && stream.getAudioTracks().length) {
    // The sound of their screen share plays on its own, with its own volume.
    let el = shareAudio.get(userId)
    if (!el) {
      el = new Audio()
      el.autoplay = true
      $('audioBin').append(el)
      shareAudio.set(userId, el)
    }
    el.srcObject = stream
    if (settings.speaker && el.setSinkId) el.setSinkId(settings.speaker).catch(() => {})
    applyVolumes()
    el.play().catch(() => {})
  }
  renderVideoGrid()
}
function dropVideo(userId, type) {
  let changed = false
  for (const t of type ? [type] : ['cam', 'screen']) {
    if (remoteVideo.delete(`${userId}|${t}`)) changed = true
    if (t === 'screen') {
      const el = shareAudio.get(userId)
      if (el) { el.srcObject = null; el.remove(); shareAudio.delete(userId) }
    }
  }
  if (focusKey && !remoteVideo.has(focusKey) && !focusKey.startsWith(`${me}|`)) focusKey = null
  if (changed) renderVideoGrid()
}

// ---------- the video area ----------
// With no screens shared, cameras sit in an even grid. When someone shares a screen it takes the
// big spot ("focus"), and everything else lines up in a strip below. Click any picture in the strip
// to put it in the big spot. "Grid" shows every picture the same size. Double-click for full screen.

let focusKey = null // the picture you clicked to put in the big spot

function videoTiles() {
  const tiles = []
  if (voice.screen) tiles.push({key: `${me}|screen`, userId: me, type: 'screen', stream: voice.screen, since: 0})
  if (voice.cam) tiles.push({key: `${me}|cam`, userId: me, type: 'cam', stream: voice.cam.stream, since: 0})
  for (const [key, v] of remoteVideo) tiles.push({key, ...v})
  return tiles
}

function renderVideoGrid() {
  const grid = $('videoGrid')
  const tiles = videoTiles()
  grid.hidden = !tiles.length
  document.querySelector('.app')?.classList.toggle('has-video', tiles.length > 0)
  const screens = tiles.filter(t => t.type === 'screen')
  if (focusKey && !tiles.some(t => t.key === focusKey)) focusKey = null
  // The big spot: the picture you picked, or else the newest screen someone else shares, or else yours.
  const auto = [...screens].sort((a, b) => (a.userId === me) - (b.userId === me) || b.since - a.since)[0]
  const focus = settings.videoView === 'grid' ? null : (tiles.find(t => t.key === focusKey) || auto || null)
  const mode = focus && tiles.length > 1 ? 'focus' : focus ? 'single' : 'grid'
  grid.className = `video-grid ${mode} n${Math.min(tiles.length, 9)}`

  let bar = grid.querySelector('.vg-bar')
  if (!bar) {
    grid.innerHTML = '<div class="vg-bar"><span class="vg-count"></span><span class="spacer"></span><button type="button" class="vg-view"></button><button type="button" class="vg-cam" title="Camera settings">Camera settings</button></div><div class="vg-stage"></div><div class="vg-strip"></div>'
    bar = grid.querySelector('.vg-bar')
    bar.querySelector('.vg-view').onclick = () => {
      settings.videoView = settings.videoView === 'grid' ? 'focus' : 'grid'
      if (settings.videoView === 'grid') focusKey = null
      saveSettings()
      renderVideoGrid()
    }
    bar.querySelector('.vg-cam').onclick = () => openSettings('camera')
  }
  bar.querySelector('.vg-count').textContent = `${tiles.length} ${tiles.length === 1 ? 'picture' : 'pictures'}${screens.length ? ` · ${screens.length} ${screens.length === 1 ? 'screen' : 'screens'}` : ''}`
  const view = bar.querySelector('.vg-view')
  view.hidden = !screens.length || tiles.length < 2
  view.textContent = settings.videoView === 'grid' ? 'Focus view' : 'Grid view'
  bar.querySelector('.vg-cam').hidden = !voice.cam

  const stage = grid.querySelector('.vg-stage'), strip = grid.querySelector('.vg-strip')
  const want = new Set(tiles.map(t => t.key))
  grid.querySelectorAll('.tile').forEach(t => { if (!want.has(t.dataset.key)) t.remove() })
  const all = member?.getAll() || {}
  for (const t of tiles) {
    let tile = grid.querySelector(`.tile[data-key="${CSS.escape(t.key)}"]`)
    if (!tile) {
      tile = document.createElement('div')
      tile.className = 'tile'
      tile.dataset.key = t.key
      tile.innerHTML = '<video autoplay playsinline muted></video><span class="tag"></span>'
      tile.onclick = () => {
        if (tile.parentElement === strip || settings.videoView === 'grid') {
          focusKey = t.key
          if (settings.videoView === 'grid') { settings.videoView = 'focus'; saveSettings() }
          renderVideoGrid()
        }
      }
      tile.ondblclick = () => tile.requestFullscreen?.()
    }
    const parent = mode === 'grid' || t.key === focus?.key ? stage : strip
    if (tile.parentElement !== parent) parent.append(tile)
    const video = tile.querySelector('video')
    if (video.srcObject !== t.stream) video.srcObject = t.stream
    video.play?.().catch(() => {})
    const who = t.userId === me ? 'You' : nameOf(t.userId)
    tile.classList.toggle('screen', t.type === 'screen')
    tile.classList.toggle('mirror', t.userId === me && t.type === 'cam' && settings.cam.mirror)
    tile.classList.toggle('speaking', !!all[t.userId]?.speaking && t.type === 'cam')
    tile.querySelector('.tag').innerHTML = `${t.type === 'screen' ? I.screen : I.cam}<span>${t.type === 'screen' ? (t.userId === me ? 'Your screen' : `${esc(who)}'s screen`) : esc(who)}</span>`
    if (t.key === `${me}|screen`) updateOwnScreenTag()
    tile.title = parent === strip ? 'Click to make this big. Double-click for full screen.' : 'Double-click for full screen'
  }
  // Keep the order steady: screens first, then cameras, in the order people started.
  const order = tiles.slice().sort((a, b) => (a.type === 'cam') - (b.type === 'cam') || a.since - b.since)
  for (const t of order) {
    const el = grid.querySelector(`.tile[data-key="${CSS.escape(t.key)}"]`)
    el?.parentElement.append(el)
  }
  strip.hidden = mode !== 'focus'
}

// ---------- mute, deafen, push to talk ----------

async function setMuted(muted) {
  voice.muted = muted
  await member?.set(prev => ({...prev, muted}))
  render()
}
async function setDeaf(deaf) {
  voice.deaf = deaf
  applyVolumes()
  await member?.set(prev => ({...prev, deaf}))
  render()
}
$('muteBtn').onclick = () => setMuted(!voice.muted)
$('deafBtn').onclick = () => setDeaf(!voice.deaf)

// The on-screen talk button, for phones and for anyone without a spare key.
const pttOff = () => { voice.pttDown = false; $('pttBtn').classList.remove('on') }
$('pttBtn').onpointerdown = e => { e.preventDefault(); voice.pttDown = true; $('pttBtn').classList.add('on'); $('pttBtn').setPointerCapture?.(e.pointerId) }
$('pttBtn').onpointerup = pttOff
$('pttBtn').onpointercancel = pttOff
$('pttBtn').oncontextmenu = e => e.preventDefault()

const typing = e => ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)
let capturingKey = false
window.addEventListener('keydown', e => {
  if (capturingKey) {
    e.preventDefault()
    settings.pttKey = e.code
    saveSettings()
    capturingKey = false
    $('pttKeyBtn').textContent = keyLabel(e.code)
    renderToolbar()
    return
  }
  if (settings.mode === 'ptt' && e.code === settings.pttKey && !typing(e)) {
    e.preventDefault()
    voice.pttDown = true
    return
  }
  if (typing(e) || e.ctrlKey || e.metaKey || e.altKey || !room) return
  if (e.key === 'm') setMuted(!voice.muted)
  if (e.key === 'd') setDeaf(!voice.deaf)
})
window.addEventListener('keyup', e => { if (e.code === settings.pttKey) voice.pttDown = false })
window.addEventListener('blur', () => { voice.pttDown = false })

function keyLabel(c) {
  return ({Backquote: '`', Space: 'Space', CapsLock: 'Caps Lock'})[c] || c.replace(/^Key/, '').replace(/^Digit/, '')
}

// ---------- settings dialog ----------

async function fillDevices() {
  const devices = await navigator.mediaDevices.enumerateDevices()
  const fill = (sel, kind, value, label) => {
    sel.innerHTML = `<option value="">Default</option>` + devices.filter(d => d.kind === kind && d.deviceId !== 'default')
      .map((d, i) => `<option value="${esc(d.deviceId)}">${esc(d.label || `${label} ${i + 1}`)}</option>`).join('')
    sel.value = [...sel.options].some(o => o.value === value) ? value : ''
  }
  fill($('micSelect'), 'audioinput', settings.mic, 'Microphone')
  fill($('speakerSelect'), 'audiooutput', settings.speaker, 'Speaker')
  fill($('camSelect'), 'videoinput', settings.cam.device, 'Camera')
}

$('settingsBtn').onclick = () => openSettings()
async function openSettings(section) {
  $('setName').value = settings.name
  document.querySelector(`input[name=mode][value=${settings.mode}]`).checked = true
  $('pttKeyBtn').textContent = keyLabel(settings.pttKey)
  $('threshold').value = settings.threshold
  $('meterMark').style.left = `${(settings.threshold / 0.15) * 100}%`
  $('noiseFilter').checked = settings.noise
  $('joinSounds').checked = settings.sounds
  $('ownerStyle').checked = settings.ownerStyle
  $('embedsOn').checked = settings.embeds
  $('autoplayOn').checked = settings.autoplay
  try { if (!voice.mic) await openMic() } catch {}
  $('screenMode').value = settings.screenMode
  $('camQuality').value = settings.cam.quality
  $('camBg').value = settings.cam.bg
  $('camBright').value = settings.cam.bright
  $('camBrightVal').textContent = `${settings.cam.bright}%`
  $('camMirror').checked = settings.cam.mirror
  showCamPreview()
  await fillDevices().catch(() => {})
  $('settings').showModal()
  if (section === 'camera') $('camSection').scrollIntoView({block: 'start'})
}

// ---------- camera settings, with a preview ----------
// The preview shows exactly what others see. "Try my camera" opens it just for you, to set things up first.
let camTrial = null
function showCamPreview() {
  const cam = voice.cam || camTrial
  $('camPreview').srcObject = cam ? cam.stream : null
  $('camPreview').hidden = !cam
  $('camPreview').classList.toggle('mirror', settings.cam.mirror)
  $('camTry').hidden = !!voice.cam
  $('camTry').textContent = camTrial ? 'Stop the preview' : 'Try my camera'
  $('camLive').hidden = !voice.cam
}
$('camTry').onclick = async () => {
  if (camTrial) { camTrial.stop(); camTrial = null; return showCamPreview() }
  try {
    camTrial = await openCamera({getLook: camLook, onError: () => toast("Background blur couldn't start on this computer")})
    camTrial.onEnded(() => { camTrial = null; showCamPreview() })
    await fillDevices().catch(() => {})
  } catch (err) {
    if (err.name !== 'NotAllowedError') toast(`Couldn't start your camera: ${err.message}`)
  }
  showCamPreview()
}
$('settings').addEventListener('close', () => { if (camTrial) { camTrial.stop(); camTrial = null } $('camPreview').srcObject = null })
const switchCam = async () => {
  for (const cam of [voice.cam, camTrial]) {
    if (cam) await cam.switchCamera().catch(err => toast(`Couldn't switch the camera: ${err.message}`))
  }
}
$('camSelect').onchange = () => { settings.cam.device = $('camSelect').value; saveSettings(); switchCam() }
$('camQuality').onchange = () => { settings.cam.quality = $('camQuality').value; saveSettings(); switchCam() }
$('camBg').onchange = () => { settings.cam.bg = $('camBg').value; saveSettings() }
$('screenMode').onchange = () => {
  settings.screenMode = $('screenMode').value
  saveSettings()
  const v = voice.screen?.getVideoTracks()[0]
  if (v) {
    const mode = SCREEN_MODES[settings.screenMode] || SCREEN_MODES.smooth
    v.contentHint = mode.hint
    v.applyConstraints({frameRate: {ideal: mode.fps, max: mode.fps}, width: {max: 1920}, height: {max: 1080}}).catch(() => {})
    tuneScreenSenders()
  }
}
$('camBright').oninput = () => {
  settings.cam.bright = Number($('camBright').value)
  $('camBrightVal').textContent = `${settings.cam.bright}%`
  saveSettings()
}
$('camMirror').onchange = () => { settings.cam.mirror = $('camMirror').checked; saveSettings(); showCamPreview(); renderVideoGrid() }
$('pttKeyBtn').onclick = () => { capturingKey = true; $('pttKeyBtn').textContent = 'press a key…' }
document.querySelectorAll('input[name=mode]').forEach(r => { r.onchange = () => { settings.mode = r.value; saveSettings(); renderToolbar() } })
$('threshold').oninput = () => {
  settings.threshold = Number($('threshold').value)
  $('meterMark').style.left = `${(settings.threshold / 0.15) * 100}%`
  saveSettings()
}
$('noiseFilter').onchange = async () => { settings.noise = $('noiseFilter').checked; saveSettings(); if (voice.mic) await openMic().catch(() => {}) }
$('joinSounds').onchange = () => { settings.sounds = $('joinSounds').checked; saveSettings() }
$('ownerStyle').onchange = () => { settings.ownerStyle = $('ownerStyle').checked; plainNow = false; saveSettings(); refreshLook(); renderInfo() }
$('embedsOn').onchange = () => { settings.embeds = $('embedsOn').checked; saveSettings() }
$('autoplayOn').onchange = () => { settings.autoplay = $('autoplayOn').checked; saveSettings() }
$('profileBtn').onclick = editProfile
setupPageDialog()
$('lobbyProfileBtn').onclick = editProfile

// ---------- install as an app (Chrome and Edge on Windows, Linux, Mac and Android) ----------
// The Linux app already runs in its own window from 127.0.0.1, so this is for the web version.
let installPrompt = null
const onLocalRunner = ['127.0.0.1', 'localhost'].includes(location.hostname)
const runningInstalled = () => matchMedia('(display-mode: standalone)').matches
if (!onLocalRunner && 'serviceWorker' in navigator) navigator.serviceWorker.register('./sw.js').catch(() => {})
addEventListener('beforeinstallprompt', e => {
  e.preventDefault()
  installPrompt = e
  $('installBtn').hidden = onLocalRunner || runningInstalled()
})
addEventListener('appinstalled', () => { installPrompt = null; $('installBtn').hidden = true })
$('installBtn').onclick = async () => {
  if (!installPrompt) return
  installPrompt.prompt()
  await installPrompt.userChoice.catch(() => {})
  installPrompt = null
  $('installBtn').hidden = true
}
window.addEventListener('keydown', e => {
  if (e.ctrlKey && e.shiftKey && e.code === 'KeyL') {
    e.preventDefault()
    toggleOwnLook()
    if (spaceTheme() && spaceTheme().ownerPid !== profile.pid) toast(settings.ownerStyle && !plainNow ? "Showing the space owner's look" : 'Showing your own look')
  }
})
$('micSelect').onchange = async () => { settings.mic = $('micSelect').value; saveSettings(); await openMic().catch(err => toast(err.message)) }
$('speakerSelect').onchange = () => {
  settings.speaker = $('speakerSelect').value
  saveSettings()
  for (const el of remoteAudio.values()) el.setSinkId?.(settings.speaker).catch(() => {})
}
$('setName').onchange = async () => {
  settings.name = cleanName($('setName').value)
  saveSettings()
  await member?.set(prev => ({...prev, name: settings.name}))
  render()
}

// ---------- OBS add-on links ----------

function obsLink(params) {
  return appUrl('obs.html', `#${new URLSearchParams({space: code, ...params})}`)
}
function fillObs() {
  const lay = layout.get()
  const sel = $('obsRoom')
  const keep = sel.value || voice.channel || lay.voice[0]
  sel.innerHTML = lay.voice.map(v => `<option>${esc(v)}</option>`).join('')
  sel.value = lay.voice.includes(keep) ? keep : lay.voice[0]
  const vc = sel.value
  $('obsOverlay').value = obsLink({voice: vc, show: 'overlay', owner: me})
  $('obsRoomAudio').value = obsLink({voice: vc, show: 'room', owner: me})
  const people = Object.entries(members()).filter(([id]) => id !== me)
  $('obsPeople').innerHTML = people.length
    ? people.map(([id, m]) => `<div class="copy-row"><span class="pname">${esc(m.name)}</span><input readonly value="${esc(obsLink({voice: vc, show: 'person', person: id, owner: me}))}"><button type="button" class="copy-person">Copy</button></div>`).join('')
    : '<p class="muted small">Nobody else is here yet. Links show up when people join.</p>'
  $('obsPeople').querySelectorAll('.copy-person').forEach(b => { b.onclick = () => copy(b.previousElementSibling.value, b) })
}
$('obsBtn').onclick = () => { fillObs(); $('obsDialog').showModal() }
$('obsRoom').onchange = fillObs
document.querySelectorAll('[data-copy]').forEach(b => { b.onclick = () => copy($(b.dataset.copy).value, b) })

async function copy(text, btn, label = 'Copy') {
  await navigator.clipboard.writeText(text).catch(() => {})
  if (btn) {
    btn.textContent = 'Copied'
    setTimeout(() => { btn.textContent = label }, 1500)
  }
}
const localInstall = ['127.0.0.1', 'localhost', '::1', '[::1]'].includes(location.hostname)
function invite() {
  // A link to this computer is no use to a friend, so an installed Lodge shares the code.
  if (localInstall) { copy(code); toast(`Space code ${code} copied. Friends paste it into Lodge.`) }
  else { copy(appUrl('index.html', `#join=${code}`)); toast('Invite link copied') }
}
$('inviteBtn').onclick = invite

// ---------- start ----------

$('nameInput').value = settings.name
$('createBtn').onclick = () => enterSpace(newRoomCode(), {own: true})
$('joinBtn').onclick = () => $('codeInput').value.trim() ? enterSpace($('codeInput').value) : enterSpace(newRoomCode(), {own: true})
$('codeInput').onkeydown = e => { if (e.key === 'Enter') $('joinBtn').click() }
const hash = new URLSearchParams(location.hash.slice(1))
const preset = hash.get('join') || hash.get('space')
if (preset) $('codeInput').value = cleanCode(preset)
renderRecent()
refreshLook()
requestAnimationFrame(tick)

// ---------- updates ----------
// The installed Lodge rebuilds itself when a new version is pushed. This notices the
// new build and offers a reload, rather than reloading in the middle of a call.
const myVersion = typeof __LODGE_VERSION__ === 'object' ? __LODGE_VERSION__ : {sha: 'dev'}
$('versionText').textContent = `Version ${myVersion.sha}${myVersion.date ? ` · ${new Date(myVersion.date).toLocaleDateString()}` : ''}`
async function checkForUpdate() {
  try {
    const r = await fetch(`version.json?t=${Date.now()}`, {cache: 'no-store'})
    if (!r.ok) return
    const v = await r.json()
    if (!v.sha || myVersion.sha === 'dev' || v.sha === myVersion.sha) return
    // On the connect screen nothing is lost, so just load the new version.
    if (!room && !$('profileDialog').open && !$('pageDialog').open && !document.activeElement?.matches('input')) location.reload()
    else $('updateBtn').hidden = false
  } catch {}
}
$('updateBtn').onclick = () => {
  if (voice.channel && !confirm('Reloading leaves your voice room for a moment. Reload now?')) return
  location.reload()
}
setInterval(checkForUpdate, 60_000)
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkForUpdate() })
window.addEventListener('beforeunload', () => { try { room?.leave() } catch {} })
