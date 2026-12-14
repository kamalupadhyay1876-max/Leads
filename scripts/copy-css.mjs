import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const cssDir = join(process.cwd(), '.next', 'static', 'css')
const publicDir = join(process.cwd(), 'public')
const files = readdirSync(cssDir).filter((name) => name.endsWith('.css')).sort()

if (files.length === 0) {
  throw new Error('Next.js produced no CSS assets; refusing to deploy an unstyled LEads application.')
}

mkdirSync(publicDir, { recursive: true })
const output = files.map((name) => {
  const path = join(cssDir, name)
  if (statSync(path).size === 0) throw new Error(`Compiled CSS asset is empty: ${name}`)
  return readFileSync(path, 'utf8')
}).join('\n')

writeFileSync(join(publicDir, 'leads.css'), output, { encoding: 'utf8', mode: 0o644 })
console.log(`[css] Published ${files.length} compiled stylesheet(s) as public/leads.css (${Buffer.byteLength(output)} bytes).`)
