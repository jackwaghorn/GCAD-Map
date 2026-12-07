import { execSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { readFileSync, writeFileSync } from 'node:fs'
import { writePublicOffices } from './public-data.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const out = root + 'dist-site/'

execSync('npx vite build --mode site', { cwd: root, stdio: 'inherit' })

const count = writePublicOffices(root, out + 'offices.json')

const html = readFileSync(out + 'index.html', 'utf8')
writeFileSync(
  out + 'index.html',
  html
    .replace('<head>', '<head>\n    <meta name="robots" content="noindex, nofollow" />')
    .replace('<title>nm-globe</title>', '<title>Night Mayor Globe: preview</title>')
)

console.log(`\n✓ dist-site/ ready to upload (${count} offices)`)
