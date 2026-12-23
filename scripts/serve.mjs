// CopperPine Lodge local runner.
// Serves the built app on this computer only (127.0.0.1) and checks GitHub every
// couple of minutes. When a new version is there, it pulls it and rebuilds; the
// open Lodge window then shows "New version ready".
import http from 'node:http'
import {readFile, stat, rm, rename} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {extname, join, normalize, resolve, dirname} from 'node:path'
import {execFile, spawn} from 'node:child_process'
import {fileURLToPath} from 'node:url'

const appDir = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(appDir, 'dist')
const port = Number(process.env.LODGE_PORT || 5180)
const everyMs = Number(process.env.LODGE_UPDATE_MINUTES || 2) * 60_000

const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.webmanifest': 'application/manifest+json'
}

const log = (...a) => console.log(new Date().toLocaleTimeString(), ...a)

const onceOnly = process.argv.includes('--update-once')
const server = onceOnly ? null : http.createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, 'http://x').pathname)
    if (path === '/') path = '/index.html'
    const file = normalize(join(dist, path))
    if (!file.startsWith(dist)) { res.writeHead(403).end(); return }
    const s = await stat(file).catch(() => null)
    if (!s?.isFile()) { res.writeHead(404).end('Not found'); return }
    // Only built files with a fingerprint in their name may be kept for good. Everything
    // else (pages, the icon, fonts) is checked again so updates show up.
    const hashed = path.startsWith('/assets/')
    const html = file.endsWith('.html') || file.endsWith('version.json')
    res.writeHead(200, {'Content-Type': types[extname(file)] || 'application/octet-stream', 'Cache-Control': html ? 'no-store' : hashed ? 'max-age=31536000, immutable' : 'no-cache'})
    res.end(await readFile(file))
  } catch (e) {
    res.writeHead(500).end(String(e))
  }
}).listen(port, '127.0.0.1', () => log(`Lodge is running at http://127.0.0.1:${port}/`))
  .on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Port ${port} is already in use.` : e); process.exit(1) })

function run(cmd, args) {
  return new Promise((ok, fail) => execFile(cmd, args, {cwd: appDir, maxBuffer: 1 << 24}, (err, out, errOut) => err ? fail(new Error((errOut || err.message).trim())) : ok(out.trim())))
}

let busy = false
async function update() {
  if (busy) return
  busy = true
  try {
    await run('git', ['fetch', '--quiet', 'origin'])
    const here = await run('git', ['rev-parse', 'HEAD'])
    const there = await run('git', ['rev-parse', '@{u}'])
    const built = await readFile(join(dist, 'version.json'), 'utf8').then(t => JSON.parse(t).sha).catch(() => '')
    if (here === there && built && there.startsWith(built)) return
    if (here !== there) {
      const changed = (await run('git', ['diff', '--name-only', here, there])).split('\n')
      var runnerChanged = changed.includes('scripts/serve.mjs')
      const lockChanged = changed.includes('package-lock.json')
      // This copy is managed by Lodge, so it always matches GitHub exactly.
      await run('git', ['reset', '--hard', '--quiet', '@{u}'])
      log('Pulled', (await run('git', ['log', '-1', '--format=%h %s'])))
      if (lockChanged || !existsSync(join(appDir, 'node_modules'))) await run('npm', ['ci', '--no-audit', '--no-fund'])
    }
    // Build next to the live copy, then swap, so the window never sees half a build.
    const next = join(appDir, '.dist-next'), old = join(appDir, '.dist-old')
    await run('npx', ['vite', 'build', '--outDir', next, '--emptyOutDir', '--logLevel', 'warn'])
    await rm(old, {recursive: true, force: true})
    if (existsSync(dist)) await rename(dist, old)
    await rename(next, dist)
    await rm(old, {recursive: true, force: true})
    log('New version built')
    if (runnerChanged && server) {
      // The runner itself changed: start the new one in our place.
      log('Restarting with the new runner')
      server.close(() => {
        spawn(process.execPath, [fileURLToPath(import.meta.url)], {detached: true, stdio: 'inherit', env: process.env}).unref()
        process.exit(0)
      })
    }
  } catch (e) {
    log('Update check failed:', e.message.split('\n')[0])
  } finally {
    busy = false
  }
}

if (onceOnly) {
  await update()
  process.exit(0)
}
setInterval(update, everyMs)
setTimeout(update, 5_000)
