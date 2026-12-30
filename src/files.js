// Pictures and files shared in chat. They go straight from person to person and are kept
// on each computer in the browser's own storage, so chat history can show them later.

export const MAX_FILE = 25 * 1024 * 1024 // 25 MB, because everyone in the space gets a copy
const KEEP = 400 * 1024 * 1024 // keep up to 400 MB of shared files on this computer
const DB = 'lodge-files'

let dbp = null
function db() {
  dbp = dbp || new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1)
    r.onupgradeneeded = () => r.result.createObjectStore('files', {keyPath: 'id'})
    r.onsuccess = () => resolve(r.result)
    r.onerror = () => reject(r.error)
  })
  return dbp
}
const tx = async (mode, fn) => {
  const d = await db()
  return new Promise((resolve, reject) => {
    const t = d.transaction('files', mode)
    const out = fn(t.objectStore('files'))
    // A request's answer is in .result (undefined when nothing is stored under that id).
    t.oncomplete = () => resolve(out instanceof IDBRequest ? out.result : out)
    t.onerror = () => reject(t.error)
  })
}

const urls = new Map() // id -> object URL, so a picture isn't decoded twice

export async function getFile(id) {
  try { return (await tx('readonly', s => s.get(id))) || null } catch { return null }
}
export async function hasFile(id) { return !!(await getFile(id)) }
export async function fileUrl(id) {
  if (urls.has(id)) return urls.get(id)
  const f = await getFile(id)
  if (!(f?.blob instanceof Blob)) return null
  const u = URL.createObjectURL(f.blob)
  urls.set(id, u)
  return u
}

export async function putFile(id, blob, name, type) {
  if (!id || !(blob instanceof Blob)) return
  try {
    await tx('readwrite', s => s.put({id, blob, name, type, size: blob.size, at: Date.now()}))
    trim()
  } catch {}
}

// Drops the oldest files once the store gets big.
async function trim() {
  try {
    const all = await tx('readonly', s => s.getAll())
    let total = all.reduce((t, f) => t + (f.size || 0), 0)
    if (total <= KEEP) return
    all.sort((a, b) => a.at - b.at)
    const drop = []
    for (const f of all) { if (total <= KEEP * 0.8) break; total -= f.size || 0; drop.push(f.id) }
    await tx('readwrite', s => drop.forEach(id => s.delete(id)))
    drop.forEach(id => { if (urls.has(id)) { URL.revokeObjectURL(urls.get(id)); urls.delete(id) } })
  } catch {}
}

const PICTURE = /^image\/(png|jpeg|webp|gif|bmp|avif)$/

export const isPicture = type => PICTURE.test(type || '')

// Big photos are shrunk to at most 1920 pixels across, so they send fast. GIFs stay as they are,
// so they keep moving.
export async function preparePicture(file) {
  if (file.type === 'image/gif' || file.type === 'image/avif') return {blob: file, ...(await sizeOf(file))}
  try {
    const bmp = await createImageBitmap(file)
    const scale = Math.min(1, 1920 / Math.max(bmp.width, bmp.height))
    const w = Math.round(bmp.width * scale)
    const h = Math.round(bmp.height * scale)
    if (scale === 1 && file.size < 900 * 1024) { bmp.close(); return {blob: file, w, h} }
    const c = new OffscreenCanvas(w, h)
    c.getContext('2d').drawImage(bmp, 0, 0, w, h)
    bmp.close()
    const blob = await c.convertToBlob({type: 'image/webp', quality: 0.86})
    return {blob: blob.size < file.size ? blob : file, w, h}
  } catch {
    return {blob: file, w: 0, h: 0}
  }
}
async function sizeOf(file) {
  try { const b = await createImageBitmap(file); const out = {w: b.width, h: b.height}; b.close(); return out } catch { return {w: 0, h: 0} }
}

export function sizeText(n) {
  if (n < 1024) return `${n} bytes`
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`
  return `${(n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)} MB`
}
