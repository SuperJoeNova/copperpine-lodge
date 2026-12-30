// Lodge for OBS. One page, three kinds of source:
//   show=overlay  names that light up when people talk (no sound)
//   show=room     everyone's voice in the room except yours, as one audio source
//   show=person   one person's voice, plus their screen (with its sound) when they share it, else their camera
import {openRoom, cleanCode} from './room.js'

const hash = new URLSearchParams(location.hash.slice(1))
const code = cleanCode(hash.get('space'))
const vc = hash.get('voice') || ''
const show = ['overlay', 'room', 'person'].includes(hash.get('show')) ? hash.get('show') : 'overlay'
const person = hash.get('person') || ''
const owner = hash.get('owner') || ''
const inObs = typeof window.obsstudio !== 'undefined'

const $ = id => document.getElementById(id)
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'})[c])
const audios = new Map()
let needsClick = false

function hint(text, onClick) {
  if (inObs) return
  $('hint').textContent = text
  $('hint').hidden = false
  $('hint').onclick = onClick || null
}

async function play(el) {
  try { await el.play() } catch {
    needsClick = true
    hint('Click to turn on sound (OBS does this by itself)', () => {
      needsClick = false
      $('hint').hidden = true
      for (const a of audios.values()) a.play().catch(() => {})
      $('feed').play().catch(() => {})
    })
  }
}

async function main() {
  if (!code || !vc) return hint('This link is missing its space or room. Copy it again from Lodge.')
  const room = await openRoom(code, {identity: 'none'})
  const member = room.makeUserState('member', null)
  // A space with a password: show the people there that this source was made by someone let in.
  const k = hash.get('knock') || ''
  const knock = room.makeAction('knock')
  if (k) {
    knock.onMessage((m, {userId}) => { if (m?.k === k && !m.ack) knock.send({k, ack: true}, {target: userId}).catch(() => {}) })
    room.onUserJoin(({userId}) => knock.send({k, ack: false}, {target: userId}).catch(() => {}))
  }
  await member.set({role: 'obs', voice: vc, want: show, person: show === 'person' ? person : null, owner})
  if (k) knock.send({k, ack: false}).catch(() => {})

  if (show === 'overlay') {
    $('overlay').hidden = false
    const draw = () => {
      const people = Object.entries(member.getAll())
        .filter(([, m]) => m && m.role === 'member' && m.voice === vc)
        .sort(([, a], [, b]) => String(a.name).localeCompare(String(b.name)))
      $('overlay').innerHTML = people.map(([, m]) =>
        `<div class="p ${m.speaking ? 'talk' : ''}"><span class="av">${esc((m.name || '?')[0].toUpperCase())}</span><span>${esc(m.name)}</span>${m.muted || m.deaf ? '<span class="m">muted</span>' : ''}</div>`).join('')
    }
    member.onChange(draw, {replay: true})
    room.onUserLeave(draw)
    draw()
    if (!inObs) hint('Who\'s talking overlay. Add this link to OBS as a Browser source.', () => { $('hint').hidden = true })
    return
  }

  room.onPeerStream((stream, {userId, metadata}) => {
    if (userId === owner) return
    if (show === 'person' && userId !== person) return
    if (metadata?.kind === 'video') {
      if (show !== 'person') return
      $('feed').srcObject = stream
      // Their voice comes from the voice stream. A shared screen can carry its own sound, which plays here.
      $('feed').muted = !(metadata.type === 'screen' && stream.getAudioTracks().length)
      $('feed').hidden = false
      play($('feed'))
      return
    }
    let el = audios.get(userId)
    if (!el) {
      el = new Audio()
      el.autoplay = true
      $('audioBin').append(el)
      audios.set(userId, el)
    }
    el.srcObject = stream
    play(el)
    if (!needsClick) $('hint').hidden = true
  }, {replay: true})

  const tidy = () => {
    for (const [id, el] of audios) {
      const m = member.get(id)
      if (!m || m.voice !== vc) { el.srcObject = null; el.remove(); audios.delete(id) }
    }
    if (show === 'person') {
      const m = member.get(person)
      if (!m || m.voice !== vc || (!m.cam && !m.screen)) { $('feed').srcObject = null; $('feed').hidden = true }
    }
  }
  member.onChange(tidy)
  room.onUserLeave(tidy)

  if (!audios.size) hint(show === 'room' ? 'Waiting for people in the voice room… (this page is for an OBS Browser source)' : 'Waiting for this person to join the voice room… (this page is for an OBS Browser source)')
}

main().catch(err => hint(`Couldn't connect: ${err.message}`))
