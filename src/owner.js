// Space owner rules: who's banned, kicked or muted for everyone, and the space password.
//
// There's no server, so the rules travel between the people in a space. The owner signs
// them with a key that only the owner's computer has. Everyone checks the signature and
// remembers which key owns each space the first time they see it, so nobody else can
// rewrite the rules, and anyone who was in the space can bring them back if they get lost.

const KEYS = 'lodge.ownerKeys' // {code: {priv, pub}} for spaces this computer owns
const KNOWN = 'lodge.spaceOwners' // {code: key id} the owner key we first saw for each space
const SAVED = 'lodge.mod.' // + code: the last good signed rules
const PASS = 'lodge.spacePass' // {code: password} passwords you typed in correctly

const enc = new TextEncoder()
const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)))
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0))
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k) || '') ?? d } catch { return d } }
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} }

const ALG = {name: 'ECDSA', namedCurve: 'P-256'}
const SIGN = {name: 'ECDSA', hash: 'SHA-256'}

export const keyId = pub => (pub && typeof pub.x === 'string' && typeof pub.y === 'string' ? `${pub.x}.${pub.y}` : '')

// Same JSON text on every computer, whatever order the keys were written in.
function canon(v) {
  if (Array.isArray(v)) return `[${v.map(canon).join(',')}]`
  if (v && typeof v === 'object') return `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${canon(v[k])}`).join(',')}}`
  return JSON.stringify(v ?? null)
}

const cleanId = s => String(s || '').slice(0, 80)
const cleanName = s => String(s || '').trim().slice(0, 32) || 'Someone'

export function emptyRules() {
  return {v: 0, ts: 0, owners: [], ownerName: '', pass: null, bans: {}, kicks: {}, muted: {}}
}

// Keeps only the fields we know, at sane sizes, so a bad record can't break anything.
export function cleanRules(b) {
  const out = emptyRules()
  if (!b || typeof b !== 'object') return out
  out.v = Number.isSafeInteger(b.v) && b.v > 0 ? b.v : 0
  out.ts = Number(b.ts) || 0
  out.owners = Array.isArray(b.owners) ? b.owners.map(cleanId).filter(Boolean).slice(0, 6) : []
  out.ownerName = cleanName(b.ownerName)
  if (b.pass && typeof b.pass === 'object' && typeof b.pass.salt === 'string' && typeof b.pass.hash === 'string') {
    out.pass = {salt: b.pass.salt.slice(0, 64), hash: b.pass.hash.slice(0, 128), iter: Math.min(1e6, Math.max(1000, Number(b.pass.iter) || 150000))}
  }
  const map = (m, f) => Object.fromEntries(Object.entries(m && typeof m === 'object' ? m : {}).slice(0, 200).map(([k, v]) => [cleanId(k), f(v)]))
  out.bans = map(b.bans, cleanName)
  out.kicks = map(b.kicks, v => Number(v) || 0)
  out.muted = map(b.muted, cleanName)
  return out
}

// Quick checks the room can run before it accepts a new record (signatures are checked after).
export function looksLikeRecord(r) {
  return !!r && typeof r === 'object' && !!keyId(r.pub) && typeof r.sig === 'string' && r.body && typeof r.body === 'object' &&
    Number.isSafeInteger(r.body.v) && r.body.v > 0
}

async function importPub(pub) {
  return crypto.subtle.importKey('jwk', {kty: 'EC', crv: 'P-256', x: pub.x, y: pub.y, ext: true}, ALG, false, ['verify'])
}

// Checks a record's signature. Returns the cleaned rules, or null if it isn't genuine.
export async function verifyRecord(r) {
  if (!looksLikeRecord(r)) return null
  try {
    const ok = await crypto.subtle.verify(SIGN, await importPub(r.pub), unb64(r.sig), enc.encode(canon(r.body)))
    return ok ? cleanRules(r.body) : null
  } catch { return null }
}

export const ownerKeyFor = code => read(KEYS, {})[code] || null
export const iOwnKey = (code, pub) => { const k = ownerKeyFor(code); return !!k && keyId(k.pub) === keyId(pub) }

export async function makeOwnerKey(code) {
  const pair = await crypto.subtle.generateKey(ALG, true, ['sign', 'verify'])
  const priv = await crypto.subtle.exportKey('jwk', pair.privateKey)
  const full = await crypto.subtle.exportKey('jwk', pair.publicKey)
  const k = {priv, pub: {x: full.x, y: full.y}}
  const all = read(KEYS, {})
  all[code] = k
  write(KEYS, all)
  return k
}

export async function signRules(code, body) {
  const k = ownerKeyFor(code)
  if (!k) throw new Error("This computer doesn't hold the owner key for this space")
  const key = await crypto.subtle.importKey('jwk', k.priv, ALG, false, ['sign'])
  const clean = cleanRules(body)
  const sig = await crypto.subtle.sign(SIGN, key, enc.encode(canon(clean)))
  return {pub: k.pub, body: clean, sig: b64(sig)}
}

// The owner key we trust for a space: the first one we saw, or our own.
export const knownOwner = code => read(KNOWN, {})[code] || (ownerKeyFor(code) ? keyId(ownerKeyFor(code).pub) : '')
export function rememberOwner(code, id) {
  const all = read(KNOWN, {})
  if (all[code]) return
  all[code] = id
  write(KNOWN, all)
}

export const savedRecord = code => read(SAVED + code, null)
export const saveRecord = (code, r) => write(SAVED + code, r)

export const savedPass = code => read(PASS, {})[code] || ''
export function savePass(code, pw) {
  const all = read(PASS, {})
  if (pw) all[code] = pw
  else delete all[code]
  write(PASS, all)
}

async function derive(pw, salt, iter, label) {
  const base = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits'])
  const bits = await crypto.subtle.deriveBits({name: 'PBKDF2', hash: 'SHA-256', salt: enc.encode(`${salt}|${label}`), iterations: iter}, base, 256)
  return b64(bits)
}

// What goes in the rules: enough to check a password, not enough to knock with.
export async function makePass(pw) {
  const salt = b64(crypto.getRandomValues(new Uint8Array(16)))
  const iter = 150000
  return {salt, iter, hash: await derive(pw, salt, iter, 'check')}
}
export async function passMatches(pw, pass) {
  if (!pass || !pw) return false
  return (await derive(pw, pass.salt, pass.iter, 'check')) === pass.hash
}
// What you show the others to say you know the password. It can't be worked out from the rules.
export const knockFor = (pw, pass) => derive(pw, pass.salt, pass.iter, 'knock')
