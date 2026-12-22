import {defineConfig} from 'vite'
import {resolve} from 'node:path'

export default defineConfig({
  base: './',
  build: {
    target: 'es2022',
    rollupOptions: {
      input: {
        studio: resolve(__dirname, 'index.html'),
        obs: resolve(__dirname, 'obs.html')
      }
    }
  }
})
