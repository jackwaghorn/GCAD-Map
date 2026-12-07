import { execSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { mkdirSync, copyFileSync, rmSync } from 'node:fs'
import { writePublicOffices, PUBLIC_FIELDS } from './public-data.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const plugin = root + 'wordpress/nm-globe/'
const out = plugin + 'build/'

execSync('npx vite build', { cwd: root, stdio: 'inherit' })

rmSync(out, { recursive: true, force: true })
mkdirSync(out, { recursive: true })
for (const f of ['nm-globe.js', 'nm-globe.css']) copyFileSync(root + 'dist/' + f, out + f)

const count = writePublicOffices(root, out + 'offices.json')

rmSync(root + 'wordpress/nm-globe.zip', { force: true })
execSync('zip -rq nm-globe.zip nm-globe -x "*.DS_Store"', { cwd: root + 'wordpress' })

console.log(`\n✓ wordpress/nm-globe.zip  (${count} offices, fields: ${PUBLIC_FIELDS.length})`)
