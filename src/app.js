import {openRoom, newRoomCode, cleanCode, appUrl} from './room.js'

const $ = id => document.getElementById(id)
const VOICE_CAP = 6
const HISTORY_CAP = 300

// ---------- settings (kept on this computer) ----------

const settings = Object.assign({
  name: '', mic: '', speaker: '', mode: 'vad', pttKey: 'Backquote', threshold: 0.02,
  noise: true, sounds: true, volumes: {}, recent: []
}, JSON.parse(localStorage.getItem('lodge.settings') || '{}'))
const saveSettings = () => localStorage.setItem('lodge.settings', JSON.stringify(settings))

// ---------- state ----------

let room = null
let code = ''
let me = ''
let member = null // per-user state: {role, name, voice, muted, deaf, speaking, cam, screen}
let layout = null // shared state: {text: [], voice: []}
const act = {}
let currentText = 'general'
const messages = new Map() // channel -> [{id, ch, from, name, text, ts}]
let historyAsked = false

const voice = {
  channel: null,
  mic: null, // raw mic stream from the device
  send: null, // what peers get: the mic track, gated by mute / PTT / voice activity
  video: null, // camera or screen stream, when on
  videoKind: null,
  sentVoice: new Set(),
  sentVideo: new Set(),
  analyser: null,
  level: 0,
  gateOpen: false,
  pttDown: false,
  muted: false,
  deaf: false,
  lastLoud: 0
}
const remoteAudio = new Map() // userId -> <audio>
const remoteVideo = new Map() // userId -> {stream, el}

// ---------- helpers ----------

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c])
const cleanName = s => String(s || '').trim().slice(0, 32) || 'Guest'
const cleanChan = s => String(s || '').trim().toLowerCase().replace(/[^a-z0-9 _-]/g, '').replace(/\s+/g, '-').slice(0, 24)
const cleanRoomName = s => String(s || '').trim().replace(/[<>]/g, '').slice(0, 24)
const initial = n => (cleanName(n)[0] || '?').toUpperCase()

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
  return out
}
const nameOf = id => (id === me ? settings.name : member?.get(id)?.name) || 'Someone'

// ---------- lobby ----------

function renderRecent() {
  const list = settings.recent.filter(Boolean)
  $('recentWrap').hidden = !list.length
  $('recentList').innerHTML = list.map(c => `<button class="recent-btn" data-code="${esc(c)}">${esc(c)}</button>`).join('')
  $('recentList').querySelectorAll('button').forEach(b => { b.onclick = () => enterSpace(b.dataset.code) })
}

function lobbyError(msg) {
  $('lobbyError').textContent = msg
  $('lobbyError').hidden = false
}

async function enterSpace(rawCode) {
  code = cleanCode(rawCode)
  if (!code) return lobbyError('Type a space code first.')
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
  $('spaceName').textContent = code

  loadLocalHistory()

  member = room.makeUserState('member', null)
  layout = room.makeState('layout', {text: ['general', 'clips'], voice: ['Lounge', 'Gaming', 'AFK']})
  act.msg = room.makeAction('msg')
  act.history = room.makeAction('history', {kind: 'request'})

  await member.set({role: 'member', name: settings.name, voice: null, muted: false, deaf: false, speaking: false, cam: false, screen: false})

  member.onChange((value, c) => {
    if (c.self) return
    const prev = c.prev
    if (voice.channel && prev?.voice !== value?.voice && value?.role === 'member') {
      if (value?.voice === voice.channel) chime(true)
      else if (prev?.voice === voice.channel) chime(false)
    }
    if (value?.role === 'member') askHistory(c.userId)
    if (!value || value.voice !== voice.channel) dropRemote(c.userId)
    if (value && !value.cam && !value.screen) dropVideo(c.userId)
    syncSends()
    render()
  }, {replay: true})

  room.onUserLeave(({userId}) => {
    voice.sentVoice.delete(userId)
    voice.sentVideo.delete(userId)
    dropRemote(userId)
    render()
  })

  layout.onChange(() => render(), {replay: true})

  room.onPeerStream((stream, {userId, metadata}) => {
    if (metadata?.kind === 'video') return showVideo(userId, stream)
    attachAudio(userId, stream)
  }, {replay: true})

  act.msg.onMessage((m, {userId}) => addMessage({...m, from: userId, name: nameOf(userId)}))
  act.history.onRequest(() => exportHistory())
  room.onError(err => toast(`Connection problem: ${err.message || err.code}`))

  openText('general')
  render()
}

// ---------- text chat ----------

// Catch up on messages sent while we were away, from the first person we meet.
async function askHistory(userId) {
  if (historyAsked) return
  historyAsked = true
  try {
    const list = await act.history.request(null, {target: userId, timeoutMs: 8000})
    if (Array.isArray(list)) list.forEach(m => addMessage(m, {quiet: true, noSave: true}))
    saveLocalHistory()
    renderMessages()
    renderTree()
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
  const ch = cleanChan(m.ch) || 'general'
  const list = messages.get(ch) || []
  if (list.some(x => x.id === m.id)) return
  list.push({id: String(m.id).slice(0, 64), ch, from: String(m.from || ''), name: cleanName(m.name), text: m.text.slice(0, 2000), ts: Number(m.ts) || Date.now()})
  list.sort((a, b) => a.ts - b.ts)
  if (list.length > HISTORY_CAP) list.splice(0, list.length - HISTORY_CAP)
  messages.set(ch, list)
  if (!noSave) saveLocalHistory()
  if (quiet) return
  if (ch === currentText) renderMessages()
  else {
    unread.add(ch)
    renderTree()
  }
}
const unread = new Set()

function openText(ch) {
  currentText = ch
  unread.delete(ch)
  $('chanName').textContent = ch
  $('msgInput').placeholder = `Message #${ch}`
  renderMessages()
  renderTree()
}

function renderMessages() {
  const box = $('messages')
  const list = messages.get(currentText) || []
  let lastFrom = ''
  let lastTs = 0
  box.innerHTML = list.map(m => {
    const grouped = m.from === lastFrom && m.ts - lastTs < 5 * 60 * 1000
    lastFrom = m.from
    lastTs = m.ts
    const time = new Date(m.ts).toLocaleTimeString([], {hour: 'numeric', minute: '2-digit'})
    const body = esc(m.text).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>')
    return grouped
      ? `<div class="msg grouped"><div class="text">${body}</div></div>`
      : `<div class="msg"><span class="avatar">${esc(initial(m.name))}</span><div><div class="who"><b class="${m.from === me ? 'mine' : ''}">${esc(m.name)}</b> <span class="muted small">${time}</span></div><div class="text">${body}</div></div></div>`
  }).join('') || `<div class="empty-chat muted">This is the start of #${esc(currentText)}.</div>`
  box.scrollTop = box.scrollHeight
}

$('composer').onsubmit = e => {
  e.preventDefault()
  const text = $('msgInput').value.trim().slice(0, 2000)
  if (!text || !room) return
  const m = {id: crypto.randomUUID(), ch: currentText, text, ts: Date.now(), name: settings.name}
  act.msg.send(m)
  addMessage({...m, from: me})
  $('msgInput').value = ''
}

// ---------- the channel tree ----------

function render() {
  renderTree()
  renderMe()
  renderVideoGrid()
}

function renderTree() {
  if (!layout) return
  const lay = layout.get() || {text: [], voice: []}
  $('textList').innerHTML = lay.text.map(ch =>
    `<button class="chan ${ch === currentText ? 'active' : ''} ${unread.has(ch) ? 'unread' : ''}" data-text="${esc(ch)}"><span class="hash">#</span>${esc(ch)}</button>`).join('')
  $('textList').querySelectorAll('[data-text]').forEach(b => { b.onclick = () => openText(b.dataset.text) })

  const all = members()
  const selfState = member?.get(me)
  if (selfState) all[me] = {...selfState, speaking: voice.gateOpen && !voice.muted}
  $('voiceList').innerHTML = lay.voice.map(vc => {
    const people = Object.entries(all).filter(([, m]) => m.voice === vc)
    const full = people.length >= VOICE_CAP
    const rows = people.map(([id, m]) => {
      const vol = Math.round((settings.volumes[id] ?? 1) * 100)
      const slider = id !== me && vc === voice.channel
        ? `<input type="range" class="vol" min="0" max="100" value="${vol}" data-vol="${esc(id)}" title="${esc(m.name)}'s volume">` : ''
      const icons = `${m.deaf ? '<span class="ic" title="Deafened">deaf</span>' : m.muted ? '<span class="ic" title="Muted">muted</span>' : ''}${m.cam ? '<span class="ic">cam</span>' : ''}${m.screen ? '<span class="ic">screen</span>' : ''}`
      return `<div class="person ${m.speaking ? 'speaking' : ''}" data-person="${esc(id)}"><span class="avatar">${esc(initial(m.name))}</span><span class="pname">${esc(m.name)}${id === me ? ' (you)' : ''}</span>${icons}${slider}</div>`
    }).join('')
    return `<div class="vroom"><button class="chan voice ${vc === voice.channel ? 'active' : ''}" data-voice="${esc(vc)}" ${full && vc !== voice.channel ? 'disabled title="This room is full (6 people)"' : ''}><span class="spk">&#9834;</span>${esc(vc)}<span class="count muted small">${people.length ? `${people.length}/${VOICE_CAP}` : ''}</span></button>${rows}</div>`
  }).join('')
  $('voiceList').querySelectorAll('[data-voice]').forEach(b => { b.onclick = () => joinVoice(b.dataset.voice) })
  $('voiceList').querySelectorAll('[data-vol]').forEach(s => {
    s.oninput = () => {
      settings.volumes[s.dataset.vol] = Number(s.value) / 100
      saveSettings()
      applyVolumes()
    }
  })

  const online = Object.entries(all).filter(([, m]) => !m.voice)
  $('onlineList').innerHTML = online.map(([id, m]) =>
    `<div class="person"><span class="avatar">${esc(initial(m.name))}</span><span class="pname">${esc(m.name)}${id === me ? ' (you)' : ''}</span></div>`).join('') || '<div class="muted small pad">Everyone is in voice</div>'
}

function renderMe() {
  $('meName').textContent = settings.name
  $('meAvatar').textContent = initial(settings.name)
  $('meRow').classList.toggle('speaking', voice.gateOpen && !voice.muted && !!voice.channel)
  $('meMode').textContent = settings.mode === 'ptt' ? `Push to talk (${keyLabel(settings.pttKey)})` : 'Voice activity'
  $('muteBtn').classList.toggle('on', voice.muted)
  $('muteBtn').textContent = voice.muted ? 'Unmute' : 'Mute'
  $('deafBtn').classList.toggle('on', voice.deaf)
  $('deafBtn').textContent = voice.deaf ? 'Undeafen' : 'Deafen'
  $('voiceBar').hidden = !voice.channel
  $('voiceWhere').textContent = voice.channel ? `${voice.channel} / ${code}` : ''
  $('camBtn').classList.toggle('on', voice.videoKind === 'cam')
  $('screenBtn').classList.toggle('on', voice.videoKind === 'screen')
}

async function addChannel(kind) {
  const name = prompt(kind === 'text' ? 'New text channel name' : 'New voice room name')
  const clean = kind === 'text' ? cleanChan(name) : cleanRoomName(name)
  if (!clean) return
  await layout.set(prev => {
    const list = prev[kind] || []
    if (list.includes(clean) || list.length >= 20) return prev
    return {...prev, [kind]: [...list, clean]}
  })
}
$('addText').onclick = () => addChannel('text')
$('addVoice').onclick = () => addChannel('voice')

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
      renderMe()
    }
    if ($('settings').open) {
      $('meterFill').style.width = `${Math.min(100, (voice.level / 0.15) * 100)}%`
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
  await member.set(prev => ({...prev, voice: vc}))
  chime(true)
  syncSends()
  render()
}

function leaveVoiceSends() {
  for (const id of voice.sentVoice) room.removeStream(voice.send, {target: id})
  for (const id of voice.sentVideo) if (voice.video) room.removeStream(voice.video, {target: id})
  voice.sentVoice.clear()
  voice.sentVideo.clear()
  for (const id of [...remoteAudio.keys()]) dropRemote(id)
}

async function leaveVoice() {
  if (!voice.channel) return
  leaveVoiceSends()
  stopVideo()
  voice.channel = null
  await member.set(prev => ({...prev, voice: null, speaking: false, cam: false, screen: false}))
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
    if (voice.video && !voice.sentVideo.has(id)) {
      const m = member.get(id)
      if (m?.role === 'obs' && m.want === 'room') continue // the room audio source takes sound only
      voice.sentVideo.add(id)
      room.addStream(voice.video, {target: id, metadata: {kind: 'video', type: voice.videoKind}}).catch(() => voice.sentVideo.delete(id))
    }
  }
  for (const id of [...voice.sentVoice]) {
    if (!wantVoice.has(id)) {
      try { room.removeStream(voice.send, {target: id}) } catch {}
      voice.sentVoice.delete(id)
    }
  }
  for (const id of [...voice.sentVideo]) {
    if (!wantVoice.has(id) || !voice.video) {
      try { if (voice.video) room.removeStream(voice.video, {target: id}) } catch {}
      voice.sentVideo.delete(id)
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

async function startVideo(kind) {
  if (!voice.channel) return toast('Join a voice room first')
  if (voice.videoKind === kind) return stopVideo()
  stopVideo()
  try {
    const s = kind === 'cam'
      ? await navigator.mediaDevices.getUserMedia({video: {width: {ideal: 1280}, height: {ideal: 720}, frameRate: {ideal: 30}}})
      : await navigator.mediaDevices.getDisplayMedia({video: {frameRate: {ideal: 30}}, audio: false})
    voice.video = new MediaStream(s.getVideoTracks())
    voice.videoKind = kind
    voice.video.getVideoTracks()[0].contentHint = kind === 'cam' ? 'motion' : 'detail'
    voice.video.getVideoTracks()[0].onended = () => stopVideo()
    await member.set(prev => ({...prev, cam: kind === 'cam', screen: kind === 'screen'}))
    syncSends()
    render()
  } catch (err) {
    if (err.name !== 'NotAllowedError') toast(`Couldn't start: ${err.message}`)
  }
}

function stopVideo() {
  if (!voice.video) return
  for (const id of voice.sentVideo) { try { room.removeStream(voice.video, {target: id}) } catch {} }
  voice.sentVideo.clear()
  voice.video.getTracks().forEach(t => t.stop())
  voice.video = null
  voice.videoKind = null
  member?.set(prev => ({...prev, cam: false, screen: false}))
  render()
}
$('camBtn').onclick = () => startVideo('cam')
$('screenBtn').onclick = () => startVideo('screen')

function showVideo(userId, stream) {
  const m = member?.get(userId)
  if (!voice.channel || !m || m.voice !== voice.channel) return
  remoteVideo.set(userId, {stream})
  renderVideoGrid()
}
function dropVideo(userId) {
  if (remoteVideo.delete(userId)) renderVideoGrid()
}

function renderVideoGrid() {
  const grid = $('videoGrid')
  const tiles = []
  if (voice.video) tiles.push([me, {stream: voice.video}])
  for (const [id, v] of remoteVideo) tiles.push([id, v])
  grid.hidden = !tiles.length
  const want = new Set(tiles.map(([id]) => id))
  grid.querySelectorAll('.tile').forEach(t => { if (!want.has(t.dataset.id)) t.remove() })
  for (const [id, v] of tiles) {
    let tile = grid.querySelector(`.tile[data-id="${CSS.escape(id)}"]`)
    if (!tile) {
      tile = document.createElement('div')
      tile.className = 'tile'
      tile.dataset.id = id
      tile.innerHTML = '<video autoplay playsinline muted></video><span class="tag"></span>'
      tile.ondblclick = () => tile.requestFullscreen?.()
      grid.append(tile)
    }
    const video = tile.querySelector('video')
    if (video.srcObject !== v.stream) video.srcObject = v.stream
    tile.querySelector('.tag').textContent = id === me ? 'You' : nameOf(id)
  }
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

const typing = e => ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)
let capturingKey = false
window.addEventListener('keydown', e => {
  if (capturingKey) {
    e.preventDefault()
    settings.pttKey = e.code
    saveSettings()
    capturingKey = false
    $('pttKeyBtn').textContent = keyLabel(e.code)
    renderMe()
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
}

$('settingsBtn').onclick = async () => {
  $('setName').value = settings.name
  document.querySelector(`input[name=mode][value=${settings.mode}]`).checked = true
  $('pttKeyBtn').textContent = keyLabel(settings.pttKey)
  $('threshold').value = settings.threshold
  $('meterMark').style.left = `${(settings.threshold / 0.15) * 100}%`
  $('noiseFilter').checked = settings.noise
  $('joinSounds').checked = settings.sounds
  try { if (!voice.mic) await openMic() } catch {}
  await fillDevices().catch(() => {})
  $('settings').showModal()
}
$('pttKeyBtn').onclick = () => { capturingKey = true; $('pttKeyBtn').textContent = 'press a key…' }
document.querySelectorAll('input[name=mode]').forEach(r => { r.onchange = () => { settings.mode = r.value; saveSettings(); renderMe() } })
$('threshold').oninput = () => {
  settings.threshold = Number($('threshold').value)
  $('meterMark').style.left = `${(settings.threshold / 0.15) * 100}%`
  saveSettings()
}
$('noiseFilter').onchange = async () => { settings.noise = $('noiseFilter').checked; saveSettings(); if (voice.mic) await openMic().catch(() => {}) }
$('joinSounds').onchange = () => { settings.sounds = $('joinSounds').checked; saveSettings() }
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

async function copy(text, btn) {
  await navigator.clipboard.writeText(text).catch(() => {})
  if (btn) {
    btn.textContent = 'Copied'
    setTimeout(() => { btn.textContent = 'Copy' }, 1500)
  }
}
$('inviteBtn').onclick = e => { copy(appUrl('index.html', `#join=${code}`)); toast('Invite link copied') }

// ---------- start ----------

$('nameInput').value = settings.name
$('createBtn').onclick = () => enterSpace(newRoomCode())
$('joinBtn').onclick = () => enterSpace($('codeInput').value)
$('codeInput').onkeydown = e => { if (e.key === 'Enter') enterSpace($('codeInput').value) }
const hash = new URLSearchParams(location.hash.slice(1))
const preset = hash.get('join') || hash.get('space')
if (preset) $('codeInput').value = cleanCode(preset)
renderRecent()
requestAnimationFrame(tick)
window.addEventListener('beforeunload', () => { try { room?.leave() } catch {} })
