import {openRoom, newRoomCode, cleanCode, appUrl} from './room.js'
import {loadProfile, saveProfile, normalizeProfile, normalizeChat, applyLook, localAsset, acceptAsset, chatStyle, nameStyle, cardHtml,
  pageRefFor, acceptPage, cachedPage, pageIsEmpty} from './profile.js'
import {openEditor} from './editor.js'
import {openCamera} from './camera.js'
import {showPage, pageShownFor, refreshPagePictures, setupPageDialog} from './page.js'
import {emptyRules, looksLikeRecord, verifyRecord, keyId, iOwnKey, ownerKeyFor, makeOwnerKey, signRules, knownOwner, rememberOwner,
  savedRecord, saveRecord, savedPass, savePass, makePass, passMatches, knockFor} from './owner.js'
import {MAX_FILE, getFile, hasFile, fileUrl, putFile, isPicture, preparePicture, sizeText} from './files.js'

const $ = id => document.getElementById(id)
const VOICE_CAP = 6
const HISTORY_CAP = 300

// ---------- settings (kept on this computer) ----------

const settings = Object.assign({
  name: '', mic: '', speaker: '', mode: 'vad', pttKey: 'Backquote', threshold: 0.02,
  noise: true, sounds: true, volumes: {}, recent: [], ownerStyle: true, owned: [], embeds: true, autoplay: true,
  shareVolumes: {}, videoView: 'focus', screenMode: 'smooth', notify: 'all', notifyAsked: false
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
  profile: svg('<circle cx="10" cy="8" r="3.5"/><path d="M3 20a7 7 0 0 1 11-5.7"/><path d="M18 13l1.2 2.5 2.8.4-2 1.9.5 2.7-2.5-1.3-2.5 1.3.5-2.7-2-1.9 2.8-.4z"/>'),
  file: svg('<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5"/>'),
  clip: svg('<path d="M20 11.5l-8.2 8.2a5 5 0 0 1-7.1-7.1l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8"/>'),
  crown: svg('<path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/>'),
  lock: svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>')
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

// ---------- owner rules (see owner.js) ----------

let modState = null
let rules = emptyRules() // what's in force: bans, kicks, muted for everyone, the password
let rulesPub = null // the owner key that signed them
const trusted = new Set() // people who showed they know the space password
let myKnock = '' // our proof that we know it
let pendingPass = '' // a new password the owner just sent us, waiting for the rules that use it
let rulesFromRoom = false // false while we only have our own saved copy of the rules
const goodbye = new Map() // userId -> when they said they were leaving on purpose
const lost = new Map() // userId -> {name, voice, since} for people whose connection dropped
const conn = {offline: !navigator.onLine, lostAll: 0, hadPeers: false}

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

// ---------- who's let in ----------

const isOwnerId = id => rules.owners.includes(id)
const amOwner = () => !!rulesPub && iOwnKey(code, rulesPub)
function blockedReason(id) {
  if (id === me) return ''
  if (rules.bans[id]) return 'banned'
  if ((rules.kicks[id] || 0) > Date.now()) return 'kicked'
  if (rules.pass && !trusted.has(id) && !isOwnerId(id)) return 'locked'
  return ''
}
const allowed = id => !blockedReason(id)
const lockedOut = () => !!rules.pass && !myKnock && !amOwner()
// Who our messages go to: everyone, or only the people who are let in.
function targets() {
  const gated = rules.pass || Object.keys(rules.bans).length || Object.values(rules.kicks).some(t => t > Date.now())
  if (!gated) return null
  return Object.keys(member?.getAll() || {}).filter(id => id !== me && allowed(id))
}
const sendTo = (action, data) => {
  const t = targets()
  if (t && !t.length) return Promise.resolve()
  return action.send(data, t ? {target: t} : undefined)
}

function members() {
  const out = {}
  for (const [id, m] of Object.entries(member?.getAll() || {})) if (m && m.role === 'member' && allowed(id)) out[id] = m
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
  act.asset.onRequest((ref, {userId}) => {
    if (typeof ref !== 'string' || !allowed(userId)) return null
    if (ref === myPage.ref) return myPage.json
    return localAsset(ref) || null
  })
  profileState = room.makeUserState('profile', null, {maxBytes: 40000})
  theme = room.makeState('theme', null, {
    maxBytes: 24000,
    // Once a space has an owner, only that owner's profile can restyle it.
    validate: (next, {prev}) => !prev?.ownerPid || next?.ownerPid === prev.ownerPid
  })
  setupRules()
  setupChatExtras()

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
      if (!prev && value) {
        if (lost.has(c.userId)) { lost.delete(c.userId); logEvent(`${who} is back`) }
        else logEvent(`${who} connected`)
      } else if (prev && !value) noteLeave(c.userId, prev)
      else if (prev?.voice !== value?.voice) logEvent(value?.voice ? `${who} joined ${value.voice}` : `${who} left ${prev.voice}`)
    }
    if (voice.channel && prev?.voice !== value?.voice && value?.role === 'member') {
      if (value?.voice === voice.channel) chime(true)
      else if (prev?.voice === voice.channel) chime(false)
    }
    if (value?.role === 'member' && !rules.pass && allowed(c.userId)) askHistory(c.userId)
    if (value && !c.self) connBack()
    if (!value || value.voice !== voice.channel) dropRemote(c.userId)
    if (value && !value.cam) dropVideo(c.userId, 'cam')
    if (value && !value.screen) dropVideo(c.userId, 'screen')
    syncSends()
    render()
  }, {replay: true})

  room.onUserJoin(({userId}) => { if (myKnock) knock(userId, false) })
  room.onUserLeave(({userId}) => {
    trusted.delete(userId)
    voice.sentVoice.delete(userId)
    voice.sentCam.delete(userId)
    voice.sentScreen.delete(userId)
    dropRemote(userId)
    if (selected === `person:${userId}`) selected = 'space'
    render()
  })

  layout.onChange(() => render(), {replay: true})

  room.onPeerStream((stream, {userId, metadata}) => {
    if (!allowed(userId)) return
    if (metadata?.kind === 'video') return showVideo(userId, stream, metadata.type === 'screen' ? 'screen' : 'cam')
    attachAudio(userId, stream)
  }, {replay: true})

  act.msg.onMessage((m, {userId}) => {
    if (!allowed(userId)) return
    addMessage({...m, from: userId, name: nameOf(userId)})
    if (m && typeof m.text === 'string') notifyMessage({...m, from: userId, name: nameOf(userId)})
  })
  act.history.onRequest((_, {userId}) => (allowed(userId) ? exportHistory() : []))
  room.onError(err => toast(`Connection problem: ${err.message || err.code}`))

  openTab('space')
  render()
}

// ---------- owner rules ----------
// The owner's computer signs the rules; everyone else checks and enforces them.

function setupRules() {
  rules = emptyRules()
  rulesPub = null
  rulesFromRoom = false
  trusted.clear()
  myKnock = ''
  pendingPass = ''
  modState = room.makeState('mod', null, {
    maxBytes: 30000,
    // Only a newer record from the same owner key can replace the one we have.
    validate: (next, {prev}) => looksLikeRecord(next) && (!looksLikeRecord(prev) || (keyId(next.pub) === keyId(prev.pub) && next.body.v > prev.body.v))
  })
  act.knock = room.makeAction('knock')
  act.passnew = room.makeAction('passnew')
  act.bye = room.makeAction('bye')
  act.knock.onMessage((m, {userId}) => onKnock(userId, m))
  act.bye.onMessage((_, {userId}) => goodbye.set(userId, Date.now()))
  act.passnew.onMessage(async (m, {userId}) => {
    // Only the owner can hand out a new password, so people already here stay in.
    if (!isOwnerId(userId) || typeof m?.pw !== 'string') return
    pendingPass = m.pw.slice(0, 200)
    if (rules.pass && await passMatches(pendingPass, rules.pass)) await admit(pendingPass)
  })
  modState.onChange(value => handleRecord(value), {replay: true})
  // Rules we saved last time count until the space hands us newer ones.
  const saved = savedRecord(code)
  if (saved) handleRecord(saved, {fromSave: true})
  setTimeout(ensureRules, 3500)
}

async function handleRecord(r, {fromSave = false} = {}) {
  if (!r) return
  const body = await verifyRecord(r)
  if (!body) return
  const id = keyId(r.pub)
  const known = knownOwner(code)
  if (known && known !== id) return // someone else's key: not the owner we know
  if (rulesPub && body.v <= rules.v) {
    if (!fromSave && body.v < rules.v) republishIfNewer()
    if (!fromSave && body.v === rules.v && !rulesFromRoom) { rulesFromRoom = true; enforceRules() }
    return
  }
  rememberOwner(code, id)
  if (!fromSave) rulesFromRoom = true
  const passChanged = JSON.stringify(body.pass) !== JSON.stringify(rules.pass)
  rules = body
  rulesPub = r.pub
  saveRecord(code, r)
  if (passChanged) await onPassChanged()
  enforceRules()
}

// Someone brought back older rules than ours: put ours back.
function republishIfNewer() {
  const saved = savedRecord(code)
  if (saved && looksLikeRecord(saved) && saved.body.v > (modState.get()?.body?.v || 0)) modState.set(saved).catch(() => {})
}

async function onPassChanged() {
  trusted.clear()
  myKnock = ''
  if (!rules.pass) { knockDone(); return }
  if (!amOwner() && pendingPass) toast('The owner put a password on this space. You stay in.')
  const pw = [savedPass(code), pendingPass].find(Boolean)
  if (pw && await passMatches(pw, rules.pass)) await admit(pw)
  else if (pendingPass && await passMatches(pendingPass, rules.pass)) await admit(pendingPass)
}

async function admit(pw) {
  historyAsked = false
  savePass(code, pw)
  myKnock = await knockFor(pw, rules.pass)
  trusted.clear()
  $('gateDialog').close?.()
  for (const id of Object.keys(member?.getAll() || {})) if (id !== me) knock(id, false)
  knockDone()
}
function knockDone() {
  syncSends()
  render()
  if (!rules.pass) for (const id of Object.keys(members())) if (id !== me) { askHistory(id); break }
}

function knock(userId, ack) {
  if (!myKnock) return
  act.knock.send({k: myKnock, ack}, {target: userId}).catch(() => {})
}
function onKnock(userId, m) {
  if (!rules.pass || typeof m?.k !== 'string') return
  if (!myKnock || m.k !== myKnock) return
  const fresh = !trusted.has(userId)
  trusted.add(userId)
  if (!m.ack) knock(userId, true)
  else askHistory(userId) // an answer means they've let us in, so they'll share the chat
  if (fresh) { syncSends(); render() }
}

function enforceRules() {
  const mine = rules.bans[me] ? 'banned' : (rules.kicks[me] || 0) > Date.now() ? 'kicked' : ''
  // Our own saved copy may be old (the owner may have let us back in), so give the space a
  // few seconds to hand us its newer rules before going by the saved ones.
  if (mine && !rulesFromRoom) { clearTimeout(enforceRules.wait); enforceRules.wait = setTimeout(() => { rulesFromRoom = true; enforceRules() }, 5000); return }
  if (mine === 'banned') return removedFromSpace("The space's owner removed you from this space.")
  if (mine === 'kicked') return removedFromSpace("The space's owner asked you to leave. You can come back in a few minutes.")
  if (lockedOut() && room) showGate()
  else if ($('gateDialog').open) $('gateDialog').close()
  if (rules.muted[me] && !enforceRules.mutedShown) { enforceRules.mutedShown = true; toast('The owner muted you for everyone') }
  if (!rules.muted[me]) enforceRules.mutedShown = false
  for (const id of [...remoteAudio.keys(), ...[...remoteVideo.values()].map(v => v.userId)]) if (!allowed(id)) dropRemote(id)
  syncSends()
  applyVolumes()
  render()
}

function removedFromSpace(text) {
  const was = code
  settings.recent = settings.recent.filter(c => c !== was)
  saveSettings()
  sessionStorage.setItem('lodge.removed', text)
  try { act.bye?.send(true) } catch {}
  location.hash = ''
  location.reload()
}

// Make sure the space has its rules: bring back saved ones, or start them as the owner.
async function ensureRules() {
  if (!room) return
  const here = modState.get()
  const saved = savedRecord(code)
  if (!looksLikeRecord(here) && looksLikeRecord(saved) && knownOwner(code) === keyId(saved.pub)) {
    await modState.set(saved).catch(() => {})
  }
  const known = knownOwner(code)
  const mineKey = ownerKeyFor(code)
  if (!mineKey && settings.owned.includes(code) && !known) {
    // You made this space, so you're its owner.
    await makeOwnerKey(code)
    rememberOwner(code, keyId(ownerKeyFor(code).pub))
  }
  const k = ownerKeyFor(code)
  if (k && keyId(k.pub) === knownOwner(code) && (!rules.v || !rules.owners.includes(me) || rules.ownerName !== settings.name)) {
    await publishRules(b => {
      b.owners = [me, ...b.owners.filter(id => id !== me)].slice(0, 6)
    })
  }
}

async function publishRules(change) {
  const body = JSON.parse(JSON.stringify(rules))
  change(body)
  const saved = savedRecord(code)
  body.v = Math.max(rules.v, saved?.body?.v || 0, modState.get()?.body?.v || 0) + 1
  body.ts = Date.now()
  body.ownerName = settings.name
  // Old kicks that have run out don't need to travel around any more.
  for (const [id, t] of Object.entries(body.kicks)) if (t < Date.now()) delete body.kicks[id]
  const r = await signRules(code, body)
  await handleRecord(r)
  await modState.set(r).catch(err => toast(`Couldn't share the change: ${err.message}`))
}

async function ownerAction(kind, id) {
  if (!amOwner()) return
  const name = members()[id]?.name || nameOf(id)
  if (kind === 'kick') await publishRules(b => { b.kicks[id] = Date.now() + 5 * 60_000 })
  if (kind === 'ban') await publishRules(b => { b.bans[id] = name; delete b.muted[id] })
  if (kind === 'unban') await publishRules(b => { delete b.bans[id]; delete b.kicks[id] })
  if (kind === 'mute') await publishRules(b => { b.muted[id] = name })
  if (kind === 'unmute') await publishRules(b => { delete b.muted[id] })
  if (kind === 'kick' || kind === 'ban') { selected = 'space'; logEvent(`You ${kind === 'kick' ? 'kicked' : 'banned'} ${name}`) }
  render()
}

// The owner sets, changes or removes the password. People already here are handed the new
// one first, so nobody gets locked out of a space they're in.
async function setSpacePassword(pw) {
  if (!amOwner()) return
  if (pw) {
    const t = Object.keys(member?.getAll() || {}).filter(id => id !== me && allowed(id) && member.get(id)?.role === 'member')
    if (t.length) await act.passnew.send({pw}, {target: t}).catch(() => {})
    pendingPass = pw
    const pass = await makePass(pw)
    await new Promise(r => setTimeout(r, 300))
    await publishRules(b => { b.pass = pass })
    toast('Password on. People need it to come in.')
  } else {
    await publishRules(b => { b.pass = null })
    savePass(code, '')
    toast('Password off. Anyone with the code can come in.')
  }
}

function showGate() {
  const d = $('gateDialog')
  if (d.open) return
  $('gateError').hidden = true
  $('gateInput').value = ''
  $('gateTitle').textContent = `${code} has a password`
  d.showModal()
  setTimeout(() => $('gateInput').focus(), 50)
}
$('gateForm').onsubmit = async e => {
  e.preventDefault()
  const pw = $('gateInput').value
  if (await passMatches(pw, rules.pass)) await admit(pw)
  else { $('gateError').hidden = false; $('gateInput').select() }
}
$('gateLeave').onclick = () => { $('gateDialog').close(); location.hash = ''; location.reload() }
$('gateDialog').addEventListener('cancel', e => e.preventDefault())

function openPassDialog() {
  $('passInput').value = ''
  $('passTitle').textContent = rules.pass ? 'Change the space password' : 'Set a space password'
  $('passOff').hidden = !rules.pass
  $('passDialog').showModal()
}
$('passForm').onsubmit = async e => {
  e.preventDefault()
  const pw = $('passInput').value.trim()
  if (pw.length < 4) { toast('Use at least 4 characters'); return }
  $('passDialog').close()
  await setSpacePassword(pw)
}
$('passOff').onclick = async () => { $('passDialog').close(); await setSpacePassword('') }
$('passCancel').onclick = () => $('passDialog').close()

// ---------- dropped connections ----------
// Lodge reconnects by itself. This tells people what's going on while it does.

function noteLeave(userId, prev) {
  const who = prev?.name || 'Someone'
  setTimeout(() => {
    if (member?.get(userId)) return // already back
    if (Date.now() - (goodbye.get(userId) || 0) < 8000) return logEvent(`${who} disconnected`)
    lost.set(userId, {name: who, voice: prev?.voice || null, since: Date.now()})
    logEvent(`${who} lost their connection. Lodge will bring them back if they reconnect.`)
    render()
    setTimeout(() => { if (lost.get(userId)?.name === who && !member?.get(userId)) { lost.delete(userId); render() } }, 90_000)
    checkLostAll()
  }, 1500)
}

// If everyone vanished at once without saying goodbye, it's probably our connection.
function checkLostAll() {
  if (!room) return
  const others = Object.keys(member?.getAll() || {}).filter(id => id !== me)
  if (!others.length && lost.size && conn.hadPeers && !conn.lostAll) { conn.lostAll = Date.now(); renderConn() }
}
function connBack() {
  conn.hadPeers = true
  if (conn.lostAll || conn.offline) {
    const was = conn.lostAll || conn.offline
    conn.lostAll = 0
    if (navigator.onLine) conn.offline = false
    renderConn()
    if (was) { toast('Reconnected'); catchUp() }
  }
}
addEventListener('offline', () => { conn.offline = true; renderConn() })
addEventListener('online', () => { conn.offline = false; if (room && !Object.keys(member?.getAll() || {}).some(id => id !== me) && conn.hadPeers) conn.lostAll = Date.now(); renderConn() })
setInterval(renderConn, 5000)

function renderConn() {
  const bar = $('connBar')
  if (!bar) return
  const down = !!room && (conn.offline || !!conn.lostAll)
  bar.hidden = !down
  if (!down) return
  const long = conn.lostAll && Date.now() - conn.lostAll > 40_000
  $('connText').textContent = conn.offline
    ? "You're offline. Lodge will reconnect when your internet comes back."
    : long ? "Still can't reach anyone. You can wait, or rejoin the space." : 'Lost the connection to everyone. Reconnecting…'
  $('connRejoin').hidden = !long || conn.offline
}
$('connRejoin').onclick = () => {
  const vc = voice.channel
  sessionStorage.setItem('lodge.rejoin', JSON.stringify({code, voice: vc}))
  try { act.bye?.send(true) } catch {}
  location.reload()
}

// After a drop, ask someone for the chat we missed.
function catchUp() {
  historyAsked = false
  const ids = Object.keys(members()).filter(id => id !== me)
  if (ids.length) askHistory(ids[0])
}

// ---------- chat ----------

// Catch up on messages sent while we were away, from the first person we meet.
async function askHistory(userId) {
  if (historyAsked || member?.get(userId)?.role !== 'member') return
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

const cleanFile = f => (f && typeof f.id === 'string' && f.id.length <= 64
  ? {id: f.id, name: String(f.name || 'file').slice(0, 120), type: String(f.type || '').slice(0, 80), size: Number(f.size) || 0, w: Number(f.w) || 0, h: Number(f.h) || 0}
  : null)
const REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🔥', '🎉', '👀']
function cleanReactions(r) {
  const out = {}
  if (!r || typeof r !== 'object') return out
  for (const [e, who] of Object.entries(r)) {
    if (!REACTIONS.includes(e) || !Array.isArray(who)) continue
    const ids = [...new Set(who.filter(x => typeof x === 'string'))].slice(0, 50)
    if (ids.length) out[e] = ids
  }
  return out
}

function addMessage(m, {quiet = false, noSave = false} = {}) {
  if (!m || typeof m.text !== 'string' || !m.id) return
  const file = cleanFile(m.file)
  if (!m.text && !file) return
  const ch = cleanKey(m.ch)
  const list = messages.get(ch) || []
  const have = list.find(x => x.id === m.id)
  if (have) {
    // Already here: just take in any reactions we missed.
    const r = cleanReactions(m.reactions)
    for (const [e, ids] of Object.entries(r)) have.reactions[e] = [...new Set([...(have.reactions[e] || []), ...ids])]
    if (!noSave) saveLocalHistory()
    return
  }
  const msg = {id: String(m.id).slice(0, 64), ch, from: String(m.from || ''), name: cleanName(m.name), text: m.text.slice(0, 2000), ts: Number(m.ts) || Date.now(), style: normalizeChat(m.style), file, reactions: cleanReactions(m.reactions)}
  list.push(msg)
  list.sort((a, b) => a.ts - b.ts)
  if (list.length > HISTORY_CAP) list.splice(0, list.length - HISTORY_CAP)
  messages.set(ch, list)
  if (!noSave) saveLocalHistory()
  if (file) wantFile(file.id, msg.from)
  if (quiet) return
  if (ch === tab && !document.hidden) renderMessages()
  else {
    unread.add(ch)
    if (ch === tab) renderMessages()
    renderTabs()
  }
  updateBadge()
}

function openTab(key) {
  tab = key
  unread.delete(key)
  $('msgInput').placeholder = key === 'space' ? `Message everyone in ${code}` : `Message ${key.slice(5)}`
  renderTabs()
  renderMessages()
  updateBadge()
}

function renderTabs() {
  const tabs = [['space', code || 'Space', I.server]]
  if (voice.channel) tabs.push([`room:${voice.channel}`, voice.channel, I.chan])
  if (!tabs.some(([k]) => k === tab)) tab = 'space'
  $('tabs').innerHTML = tabs.map(([k, label, icon]) =>
    `<button type="button" class="tab ${k === tab ? 'active' : ''} ${unread.has(k) ? 'unread' : ''}" data-tab="${esc(k)}">${icon}${esc(label)}</button>`).join('')
  $('tabs').querySelectorAll('[data-tab]').forEach(b => { b.onclick = () => openTab(b.dataset.tab) })
}

// @mentions: a name after @ that matches someone here, or your own name.
const mentionsMe = text => {
  const n = settings.name.toLowerCase()
  return new RegExp(`(^|\\s)@${n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?=$|[\\s,.!?:;])`, 'i').test(text) || /(^|\s)@(everyone|here)\b/i.test(text)
}
function markMentions(html) {
  const names = [...new Set(Object.values(members()).map(m => m.name).concat(settings.name))].sort((a, b) => b.length - a.length)
  if (!names.length) return html
  const pat = names.map(n => esc(n).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')
  return html.replace(new RegExp(`(^|\\s)@(${pat}|everyone|here)(?=$|[\\s,.!?:;]|&)`, 'gi'), (all, sp, n) =>
    `${sp}<span class="mention ${n.toLowerCase() === esc(settings.name).toLowerCase() || /^(everyone|here)$/i.test(n) ? 'me' : ''}">@${n}</span>`)
}

function fileHtml(m) {
  const f = m.file
  if (!f) return ''
  const url = fileUrls.get(f.id)
  if (isPicture(f.type)) {
    const box = f.w && f.h ? `style="aspect-ratio:${f.w}/${f.h}"` : ''
    return url
      ? `<a class="chat-pic" href="${url}" target="_blank" rel="noopener" data-pic="${esc(f.id)}"><img src="${url}" alt="${esc(f.name)}" ${box}></a>`
      : `<span class="chat-pic waiting" ${box}>Getting picture…</span>`
  }
  return `<span class="chat-file">${I.file || ''}<span class="fname">${esc(f.name)}</span><span class="muted small">${sizeText(f.size)}</span>${url
    ? `<a class="dl" href="${url}" download="${esc(f.name)}">Download</a>` : '<span class="muted small">getting it…</span>'}</span>`
}

function reactionsHtml(m) {
  const r = m.reactions || {}
  const chips = Object.entries(r).map(([e, ids]) => {
    const names = ids.map(id => nameOf(id)).join(', ')
    return `<button type="button" class="react-chip ${ids.includes(me) ? 'mine' : ''}" data-react="${esc(m.id)}" data-emoji="${e}" title="${esc(names)}">${e} ${ids.length}</button>`
  }).join('')
  return `<span class="reacts">${chips}<button type="button" class="react-add" data-react-pick="${esc(m.id)}" title="React" aria-label="Add a reaction">☺+</button></span>`
}

function renderMessages() {
  const box = $('messages')
  const atBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 40
  const list = (messages.get(tab) || []).map(m => ({...m, kind: 'msg'}))
  if (tab === 'space') list.push(...events.map(e => ({...e, kind: 'event'})))
  list.sort((a, b) => a.ts - b.ts)
  box.innerHTML = list.map(m => {
    const time = `<span class="ts">[${esc(clock(m.ts))}]</span>`
    if (m.kind === 'event') return `<div class="line event">${time} ${esc(m.text)}</div>`
    const linked = esc(m.text).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>')
    const body = markMentions(linked)
    const ping = m.from !== me && mentionsMe(m.text)
    return `<div class="line msg ${ping ? 'pinged' : ''}" data-msg="${esc(m.id)}">${time} <b class="who ${m.from === me ? 'mine' : ''}" style="${nameStyle(m.style)}">&lt;${esc(m.name)}&gt;</b> <span class="text" style="${chatStyle(m.style)}">${body}</span>${fileHtml(m)}${reactionsHtml(m)}</div>`
  }).join('') || `<div class="line event">Nothing here yet.</div>`
  if (atBottom || renderMessages.first !== tab) {
    box.scrollTop = box.scrollHeight
    // Pictures grow the chat once they load, so keep it at the bottom.
    box.querySelectorAll('.chat-pic img').forEach(img => { if (!img.complete) img.addEventListener('load', () => { box.scrollTop = box.scrollHeight }, {once: true}) })
  }
  renderMessages.first = tab
}

// ---------- reactions ----------

function findMessage(id) {
  for (const list of messages.values()) { const m = list.find(x => x.id === id); if (m) return m }
  return null
}
function applyReaction(msgId, emoji, who, on) {
  const m = findMessage(msgId)
  if (!m || !REACTIONS.includes(emoji)) return
  const ids = new Set(m.reactions[emoji] || [])
  if (on) ids.add(who)
  else ids.delete(who)
  if (ids.size) m.reactions[emoji] = [...ids]
  else delete m.reactions[emoji]
  saveLocalHistory()
  if (m.ch === tab) renderMessages()
}
function react(msgId, emoji) {
  const m = findMessage(msgId)
  if (!m) return
  const on = !(m.reactions[emoji] || []).includes(me)
  applyReaction(msgId, emoji, me, on)
  sendTo(act.react, {msgId, emoji, on}).catch(() => {})
}
$('messages').addEventListener('click', e => {
  const chip = e.target.closest('[data-react]')
  if (chip) return react(chip.dataset.react, chip.dataset.emoji)
  const add = e.target.closest('[data-react-pick]')
  if (add) return openReactPicker(add)
  const pic = e.target.closest('[data-emoji-pick]')
  if (pic) { react(pic.dataset.for, pic.dataset.emojiPick); closeReactPicker() }
})
function openReactPicker(btn) {
  closeReactPicker()
  const pop = document.createElement('div')
  pop.className = 'react-picker'
  pop.id = 'reactPicker'
  pop.innerHTML = REACTIONS.map(e => `<button type="button" data-emoji-pick="${e}" data-for="${esc(btn.dataset.reactPick)}">${e}</button>`).join('')
  btn.closest('.line').append(pop)
  setTimeout(() => document.addEventListener('pointerdown', outsidePicker, {once: true}), 0)
}
function outsidePicker(e) { if (!e.target.closest('#reactPicker')) closeReactPicker(); else document.addEventListener('pointerdown', outsidePicker, {once: true}) }
function closeReactPicker() { $('reactPicker')?.remove() }

// ---------- pictures and files ----------

const fileUrls = new Map() // id -> object URL, once we have the file
const fileWanted = new Map() // id -> when we last asked
async function wantFile(id, from) {
  if (fileUrls.has(id)) return
  const url = await fileUrl(id)
  if (url) { fileUrls.set(id, url); renderSoon(); return }
  if (Date.now() - (fileWanted.get(id) || 0) < 15000 || !act.fileWant) return
  // Ask whoever sent it first, then anyone else here who might have a copy.
  const here = Object.keys(member?.getAll() || {}).filter(x => x !== me && allowed(x) && member.get(x)?.role === 'member')
  const ask = here.includes(from) ? [from] : here
  if (!ask.length) return
  fileWanted.set(id, Date.now())
  act.fileWant.send({id}, {target: ask}).catch(() => {})
}
let renderTimer = null
const renderSoon = () => { clearTimeout(renderTimer); renderTimer = setTimeout(renderMessages, 60) }

function setupChatExtras() {
  act.react = room.makeAction('react')
  act.file = room.makeAction('file')
  act.fileWant = room.makeAction('fileWant')
  act.react.onMessage((m, {userId}) => {
    if (!allowed(userId) || typeof m?.msgId !== 'string' || typeof m.emoji !== 'string') return
    applyReaction(m.msgId, m.emoji, userId, !!m.on)
  })
  act.file.onMessage(async (data, {userId, metadata}) => {
    if (!allowed(userId) || !metadata || typeof metadata.id !== 'string') return
    const f = findFileMeta(metadata.id)
    if (!f) return // only files that a chat message mentions
    const blob = data instanceof Blob ? data : new Blob([data], {type: f.type})
    if (blob.size > MAX_FILE + 1024) return
    await putFile(f.id, blob, f.name, f.type)
    const url = await fileUrl(f.id)
    if (url) { fileUrls.set(f.id, url); renderSoon() }
  })
  act.fileWant.onMessage(async (m, {userId}) => {
    if (!allowed(userId) || typeof m?.id !== 'string') return
    const f = await getFile(m.id)
    if (f) act.file.send(f.blob, {target: userId, metadata: {id: m.id}}).catch(() => {})
  })
  // Pictures we already have from earlier visits.
  for (const list of messages.values()) for (const m of list) if (m.file) wantFile(m.file.id, m.from)
}
function findFileMeta(id) {
  for (const list of messages.values()) { const m = list.find(x => x.file?.id === id); if (m) return m.file }
  return null
}

async function sendFile(file) {
  if (!room || !file) return
  if (lockedOut()) return
  if (file.size > MAX_FILE) return toast(`That file is ${sizeText(file.size)}. Files can be up to ${sizeText(MAX_FILE)}.`)
  let blob = file
  let w = 0
  let h = 0
  if (isPicture(file.type)) {
    try { ({blob, w, h} = await preparePicture(file)) } catch { blob = file }
  }
  const id = crypto.randomUUID()
  const name = String(file.name || (isPicture(file.type) ? 'picture' : 'file')).slice(0, 120)
  const type = blob.type || file.type || 'application/octet-stream'
  await putFile(id, blob, name, type)
  fileUrls.set(id, await fileUrl(id))
  const text = $('msgInput').value.trim().slice(0, 2000)
  $('msgInput').value = ''
  const m = {id: crypto.randomUUID(), ch: tab, text, ts: Date.now(), name: settings.name, style: normalizeChat(profile.chat), file: {id, name, type, size: blob.size, w, h}}
  addMessage({...m, from: me})
  await sendTo(act.msg, m)
  const t = targets() || Object.keys(member?.getAll() || {}).filter(x => x !== me && member.get(x)?.role === 'member')
  if (t.length) act.file.send(blob, {target: t, metadata: {id}}).catch(err => toast(`Couldn't send the file: ${err.message}`))
}
$('attachBtn').onclick = () => $('fileInput').click()
$('fileInput').onchange = async () => {
  for (const f of [...$('fileInput').files].slice(0, 5)) await sendFile(f)
  $('fileInput').value = ''
}
$('msgInput').addEventListener('paste', e => {
  const files = [...(e.clipboardData?.files || [])]
  if (!files.length) return
  e.preventDefault()
  files.slice(0, 5).forEach(sendFile)
})
const chatPane = $('messages').parentElement
chatPane.addEventListener('dragover', e => { if (e.dataTransfer?.types?.includes('Files')) { e.preventDefault(); chatPane.classList.add('dropping') } })
chatPane.addEventListener('dragleave', e => { if (!chatPane.contains(e.relatedTarget)) chatPane.classList.remove('dropping') })
chatPane.addEventListener('drop', e => {
  chatPane.classList.remove('dropping')
  const files = [...(e.dataTransfer?.files || [])]
  if (!files.length) return
  e.preventDefault()
  files.slice(0, 5).forEach(sendFile)
})

// ---------- @mention suggestions ----------

function mentionQuery() {
  const el = $('msgInput')
  const before = el.value.slice(0, el.selectionStart)
  const m = before.match(/(^|\s)@([^\s@]{0,32})$/)
  return m ? m[2] : null
}
function renderMentionBox() {
  const q = mentionQuery()
  const box = $('mentionBox')
  if (q === null) { box.hidden = true; return }
  const names = [...new Set(Object.entries(members()).filter(([id]) => id !== me).map(([, m]) => m.name))]
    .filter(n => n.toLowerCase().startsWith(q.toLowerCase())).slice(0, 6)
  if ('everyone'.startsWith(q.toLowerCase())) names.push('everyone')
  if (!names.length) { box.hidden = true; return }
  box.innerHTML = names.map((n, i) => `<button type="button" class="${i === 0 ? 'on' : ''}" data-mention="${esc(n)}">@${esc(n)}</button>`).join('')
  box.hidden = false
}
function pickMention(name) {
  const el = $('msgInput')
  const pos = el.selectionStart
  const before = el.value.slice(0, pos).replace(/@([^\s@]{0,32})$/, `@${name} `)
  el.value = before + el.value.slice(pos)
  el.setSelectionRange(before.length, before.length)
  $('mentionBox').hidden = true
  el.focus()
}
$('msgInput').addEventListener('input', renderMentionBox)
$('msgInput').addEventListener('keydown', e => {
  const box = $('mentionBox')
  if (box.hidden) return
  const items = [...box.querySelectorAll('[data-mention]')]
  const at = items.findIndex(b => b.classList.contains('on'))
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    const next = (at + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length
    items.forEach((b, i) => b.classList.toggle('on', i === next))
  } else if (e.key === 'Tab' || e.key === 'Enter') {
    e.preventDefault()
    pickMention(items[Math.max(0, at)].dataset.mention)
  } else if (e.key === 'Escape') box.hidden = true
})
$('mentionBox').addEventListener('pointerdown', e => {
  const b = e.target.closest('[data-mention]')
  if (b) { e.preventDefault(); pickMention(b.dataset.mention) }
})

// ---------- notices when Lodge is in the background ----------

const baseTitle = document.title
function updateBadge() {
  const n = document.hidden || !document.hasFocus() ? unreadCount : 0
  if (!n) unreadCount = 0
  document.title = unreadCount ? `(${unreadCount}) ${baseTitle}` : baseTitle
  try { unreadCount ? navigator.setAppBadge?.(unreadCount) : navigator.clearAppBadge?.() } catch {}
}
let unreadCount = 0
function notifyMessage(m) {
  if (m.from === me) return
  const away = document.hidden || !document.hasFocus()
  if (!away) return
  unreadCount++
  updateBadge()
  const pinged = mentionsMe(m.text)
  if (settings.notify === 'off' || (settings.notify === 'mentions' && !pinged)) return
  if (!('Notification' in window) || Notification.permission !== 'granted') return
  const where = m.ch === 'space' ? code : m.ch.slice(5)
  try {
    const n = new Notification(pinged ? `${m.name} mentioned you in ${where}` : `${m.name} in ${where}`, {
      body: m.text ? m.text.slice(0, 140) : (m.file ? `Sent ${isPicture(m.file.type) ? 'a picture' : m.file.name}` : ''),
      tag: `lodge-${m.ch}`,
      icon: 'icon-192.png',
      silent: false
    })
    n.onclick = () => { window.focus(); openTab(m.ch); n.close() }
  } catch {}
}
const backHere = () => { if (!document.hidden && document.hasFocus()) { unreadCount = 0; updateBadge(); renderMessages() } }
addEventListener('focus', backHere)
document.addEventListener('visibilitychange', backHere)

async function askNotify() {
  if (!('Notification' in window)) { toast("This browser can't show notices"); return false }
  if (Notification.permission === 'granted') return true
  const r = await Notification.requestPermission().catch(() => 'denied')
  if (r !== 'granted') toast('Notices are blocked. You can allow them in the browser\'s site settings.')
  return r === 'granted'
}

$('composer').onsubmit = e => {
  e.preventDefault()
  if (!$('mentionBox').hidden) return
  const text = $('msgInput').value.trim().slice(0, 2000)
  if (!text || !room || lockedOut()) return
  const m = {id: crypto.randomUUID(), ch: tab, text, ts: Date.now(), name: settings.name, style: normalizeChat(profile.chat)}
  sendTo(act.msg, m)
  addMessage({...m, from: me})
  $('msgInput').value = ''
  if (!settings.notifyAsked && 'Notification' in window && Notification.permission === 'default') {
    settings.notifyAsked = true
    saveSettings()
    toast('Tip: turn on notices in Settings to hear about new messages while Lodge is in the background')
  }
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
  const silenced = !!rules.muted[id]
  const state = m.deaf ? 'deaf' : (m.muted || silenced) ? 'muted' : m.speaking ? 'speaking' : ''
  const icon = m.deaf ? I.headOff : (m.muted || silenced) ? I.micOff : `<span class="led-dot"></span>`
  const tags = `${isOwnerId(id) ? `<span class="tag owner-tag" title="Owns this space">${I.crown}</span>` : ''}${m.cam ? `<span class="tag" title="Camera on">${I.cam}</span>` : ''}${m.screen ? `<span class="tag" title="Sharing a screen">${I.screen}</span>` : ''}`
  const p = profileOf(id)
  const face = p.avatar ? `<img class="mini-avatar" src="${p.avatar}" alt="">` : ''
  const color = state === '' ? nameStyle(p.chat) : ''
  return `<div class="node person ${state} ${selected === `person:${id}` ? 'sel' : ''}" data-person="${esc(id)}" data-select="person:${esc(id)}" title="${esc(m.name)}${p.status ? ` · ${esc(p.status)}` : ''}${silenced ? ' (muted by the owner)' : m.muted ? ' (mic muted)' : ''}${m.deaf ? ' (speakers muted)' : ''}"><span class="st">${icon}</span>${face}<span class="pname" style="${color}">${esc(m.name)}</span>${id === me ? '<span class="you">you</span>' : ''}${tags}</div>`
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

function spaceRulesHtml() {
  const owner = rules.v ? (rules.owners.includes(me) || amOwner() ? 'You' : esc(rules.ownerName || 'Someone')) : ''
  let html = owner ? `<dl><dt>Owner</dt><dd>${owner}</dd><dt>Password</dt><dd>${rules.pass ? `${I.lock} On` : 'Off'}</dd></dl>` : ''
  if (!amOwner()) return html
  const bans = Object.entries(rules.bans)
  html += `<div class="owner-box"><div class="small owner-label">${I.crown} Owner tools</div>
    <div class="row"><button type="button" id="infoPass">${rules.pass ? 'Change or turn off the password' : 'Set a password'}</button></div>
    ${bans.length ? `<div class="small">Banned</div>${bans.map(([id, n]) => `<div class="ban-row"><span>${esc(n)}</span><button type="button" data-unban="${esc(id)}">Let back in</button></div>`).join('')}` : ''}
    <p class="muted small">Click someone in the list to mute, kick or ban them.</p></div>`
  return html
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
      ${id !== me && m.voice ? '<div class="row"><button type="button" id="infoObs">Copy OBS link for this person</button></div>' : ''}
      ${rules.muted[id] ? `<p class="muted small">${id === me ? 'The owner muted you for everyone.' : 'Muted for everyone by the owner.'}</p>` : ''}
      ${amOwner() && id !== me ? `<div class="owner-box"><div class="small owner-label">${I.crown} Owner tools</div><div class="row">
        <button type="button" data-own="${rules.muted[id] ? 'unmute' : 'mute'}">${rules.muted[id] ? 'Unmute for everyone' : 'Mute for everyone'}</button>
        <button type="button" data-own="kick">Kick</button>
        <button type="button" class="danger" data-own="ban">Ban</button></div>
        <p class="muted small">Kick sends them out for 5 minutes. Ban keeps them out until you let them back in.</p></div>` : ''}`
  } else {
    html = `<div class="info-head">${I.server}<b>${esc(code)}</b></div>
      <dl><dt>Online</dt><dd>${Object.keys(all).length}</dd><dt>Rooms</dt><dd>${(layout.get()?.voice || []).length}, up to ${VOICE_CAP} people each</dd>
      <dt>You</dt><dd>${esc(settings.name)}${voice.channel ? `, in ${esc(voice.channel)}` : ''}</dd></dl>
      <div class="row"><button type="button" id="infoInvite">Copy invite link</button></div>
      ${styledBy()}
      ${spaceRulesHtml()}
      <p class="muted small">Double-click a room to join it. ${rules.pass ? 'People need the code and the password to come in.' : 'Anyone with the space code can come in.'}</p>`
  }
  box.innerHTML = html
  if ($('infoJoin')) $('infoJoin').onclick = () => joinVoice(selected.slice(5))
  if ($('infoLeave')) $('infoLeave').onclick = leaveVoice
  if ($('infoInvite')) $('infoInvite').onclick = invite
  if ($('infoEditProfile')) $('infoEditProfile').onclick = editProfile
  if ($('infoOpenPage')) $('infoOpenPage').onclick = () => openPage(selected.slice(7))
  if ($('infoOwnLook')) $('infoOwnLook').onclick = toggleOwnLook
  if ($('infoPass')) $('infoPass').onclick = openPassDialog
  box.querySelectorAll('[data-own]').forEach(b => { b.onclick = () => ownerAction(b.dataset.own, selected.slice(7)) })
  box.querySelectorAll('[data-unban]').forEach(b => { b.onclick = () => ownerAction('unban', b.dataset.unban) })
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
    const wantOpen = !voice.muted && !voice.deaf && !!voice.channel && !rules.muted[me] && !lockedOut() &&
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
  if (voice.channel && !lockedOut()) {
    for (const [id, m] of Object.entries(member.getAll())) {
      if (!m || id === me || m.voice !== voice.channel || !allowed(id)) continue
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
  if (!voice.channel || !m || m.voice !== voice.channel || !allowed(userId)) return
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
    el.muted = voice.deaf || !!rules.muted[id]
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
  $('notifyMode').value = 'Notification' in window && Notification.permission === 'granted' ? settings.notify : 'off'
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
$('notifyMode').onchange = async () => {
  const v = $('notifyMode').value
  if (v !== 'off' && !(await askNotify())) { $('notifyMode').value = 'off'; settings.notify = 'off' } else settings.notify = v
  settings.notifyAsked = true
  saveSettings()
}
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
  // In a space with a password, the link carries proof that you know it (not the password itself).
  return appUrl('obs.html', `#${new URLSearchParams({space: code, ...params, ...(rules.pass && myKnock ? {knock: myKnock} : {})})}`)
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
const removedNote = sessionStorage.getItem('lodge.removed')
if (removedNote) { sessionStorage.removeItem('lodge.removed'); lobbyError(removedNote); $('codeInput').value = '' }
try {
  // "Rejoin now" after a dropped connection: go straight back in, and back to the voice room.
  const back = JSON.parse(sessionStorage.getItem('lodge.rejoin') || 'null')
  sessionStorage.removeItem('lodge.rejoin')
  if (back?.code) enterSpace(back.code).then(() => { if (back.voice) setTimeout(() => joinVoice(back.voice), 1500) })
} catch {}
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
window.addEventListener('beforeunload', () => { try { act.bye?.send(true) } catch {} try { room?.leave() } catch {} })

// For the automated tests only (not in the built app).
if (import.meta.env?.DEV) window.__lodge = {get rules() { return rules }, get myKnock() { return myKnock }, get pendingPass() { return pendingPass }, amOwner, get trusted() { return [...trusted] }}
