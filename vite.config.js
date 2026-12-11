import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath } from 'node:url'

const path = (p) => fileURLToPath(new URL(p, import.meta.url))

// "@backend" resolves to sample data in demo mode, so demo code never ships to production.
export const shared = (mode) => {
  const env = loadEnv(mode, path('.'), 'VITE_')
  const demo = env.VITE_DEMO === 'true'
  const php = mode === 'infinityfree' || env.VITE_BACKEND === 'php'
  const member = demo ? 'demo' : php ? 'php' : 'firebase'
  const owner = demo ? 'demo' : php ? 'php' : 'live'
  return {
    envDir: path('.'),
    publicDir: path('./public'),
    plugins: [react(), tailwindcss()],
    resolve: { alias: { '@backend': path(`./src/lib/api/${member}.js`), '@owner-backend': path(`./owner-app/src/api.${owner}.js`), '@': path('./src') } },
  }
}

// The InfinityFree build writes straight into the upload folder and must not delete api/ or uploads/.
const host = (mode) => mode === 'infinityfree'
export default defineConfig(({ mode }) => ({
  ...shared(mode),
  build: { outDir: host(mode) ? 'infinityfree/htdocs' : 'dist/app', emptyOutDir: !host(mode) },
}))
