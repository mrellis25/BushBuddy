// Builds both apps into infinityfree/htdocs (member site at the root, owner console in /owner/).
import { execSync } from 'node:child_process'
import { rmSync, existsSync } from 'node:fs'

const htdocs = 'infinityfree/htdocs'
for (const p of [`${htdocs}/assets`, `${htdocs}/owner/assets`, `${htdocs}/index.html`, `${htdocs}/owner/index.html`]) {
  if (existsSync(p)) rmSync(p, { recursive: true })
}
const run = (cmd) => execSync(cmd, { stdio: 'inherit' })
run('npx vite build --mode infinityfree')
run('npx vite build --mode infinityfree -c vite.owner.config.js')
console.log('\nUpload the contents of infinityfree/htdocs to your InfinityFree htdocs folder.')
