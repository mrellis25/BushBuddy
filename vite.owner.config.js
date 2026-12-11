import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'
import { shared } from './vite.config.js'

export default defineConfig(({ mode }) => ({
  ...shared(mode),
  root: fileURLToPath(new URL('./owner-app', import.meta.url)),
  server: { port: 5174 },
  ...(mode === 'infinityfree' && { base: '/owner/', publicDir: false }), // served from /owner/, shares the root logo and favicon
  build: {
    outDir: fileURLToPath(new URL(mode === 'infinityfree' ? './infinityfree/htdocs/owner' : './dist/owner', import.meta.url)),
    emptyOutDir: mode !== 'infinityfree',
  },
}))
