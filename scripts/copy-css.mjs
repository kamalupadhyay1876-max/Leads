import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'

const buildDir = join(process.cwd(), '.next', 'static')
const publicDir = join(process.cwd(), 'public')

function collectCss(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) return collectCss(path)
    return entry.isFile() && entry.name.endsWith('.css') ? [path] : []
  })
}

const files = collectCss(buildDir).sort()

if (files.length === 0) {
  throw new Error('Next.js produced no CSS assets under .next/static; refusing to deploy an unstyled LEads application.')
}

mkdirSync(publicDir, { recursive: true })
const output = files.map((path) => {
  if (statSync(path).size === 0) throw new Error(`Compiled CSS asset is empty: ${relative(buildDir, path)}`)
  return readFileSync(path, 'utf8')
}).join('\n')

if (!output.includes('--tw-') && !output.includes('.mx-auto')) {
  throw new Error('Compiled stylesheet is missing expected Tailwind utilities; refusing to deploy.')
}

writeFileSync(join(publicDir, 'leads.css'), output, { encoding: 'utf8', mode: 0o644 })
console.log(`[css] Published ${files.length} compiled stylesheet(s) as public/leads.css (${Buffer.byteLength(output)} bytes).`)
