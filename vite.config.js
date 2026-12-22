import {defineConfig} from 'vite'
import {resolve} from 'node:path'
import {execSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'

const root = fileURLToPath(new URL('.', import.meta.url))

// Stamp every build with the git commit it came from, so a running Lodge can tell
// when a newer build is on disk and offer to reload.
function gitVersion() {
  try {
    const sha = execSync('git rev-parse --short HEAD', {cwd: root, stdio: ['ignore', 'pipe', 'ignore']}).toString().trim()
    const date = execSync('git log -1 --format=%cI', {cwd: root, stdio: ['ignore', 'pipe', 'ignore']}).toString().trim()
    return {sha, date}
  } catch {
    return {sha: 'dev', date: new Date().toISOString()}
  }
}
const version = gitVersion()

export default defineConfig({
  base: './',
  define: {__LODGE_VERSION__: JSON.stringify(version)},
  plugins: [{
    name: 'lodge-version',
    generateBundle() {
      this.emitFile({type: 'asset', fileName: 'version.json', source: JSON.stringify(version)})
    }
  }],
  build: {
    target: 'es2022',
    rollupOptions: {
      input: {
        studio: resolve(root, 'index.html'),
        obs: resolve(root, 'obs.html')
      }
    }
  }
})
