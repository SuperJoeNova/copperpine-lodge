// Joins a Lodge space. By default the two browsers find each other through
// free public relays (no server to run). Add ?relay=wss://host to use your own.
import {joinRoom as joinPublic} from 'trystero'

export const APP_ID = 'copperpine-collective/lodge'

const WORDS = ['copper', 'pine', 'amber', 'cedar', 'flux', 'solder', 'spruce', 'trace', 'ember',
  'birch', 'maple', 'resin', 'circuit', 'signal', 'river', 'summit', 'aurora', 'harbor', 'pixel', 'orbit']

export function newRoomCode() {
  const pick = () => WORDS[crypto.getRandomValues(new Uint32Array(1))[0] % WORDS.length]
  const num = String(crypto.getRandomValues(new Uint32Array(1))[0] % 10000).padStart(4, '0')
  return `${pick()}-${pick()}-${num}`
}

export function cleanCode(code) {
  return String(code || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, '')
}

export async function openRoom(code, extra = {}) {
  const params = new URLSearchParams(location.search)
  const relay = params.get('relay')
  const config = {appId: APP_ID, password: code, ...extra}
  if (relay) {
    const {joinRoom} = await import('@trystero-p2p/ws-relay')
    return joinRoom({...config, relayConfig: {urls: [relay]}}, code)
  }
  return joinPublic(config, code)
}

// Keep the query string (like ?relay=...) when making links.
export function appUrl(page, hash) {
  const u = new URL(page, location.href)
  u.search = location.search
  u.hash = hash
  return u.toString()
}
