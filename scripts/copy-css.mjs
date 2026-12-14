import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import postcss from 'postcss'
import tailwindcss from 'tailwindcss'
import autoprefixer from 'autoprefixer'

const root = process.cwd()
const sourcePath = join(root, 'app', 'globals.css')
const outputPath = join(root, 'public', 'leads.css')
const source = readFileSync(sourcePath, 'utf8')

const result = await postcss([
  tailwindcss({ config: join(root, 'tailwind.config.ts') }),
  autoprefixer(),
]).process(source, { from: sourcePath, to: outputPath })

if (!result.css.includes('.mx-auto') || !result.css.includes('#FBFAF7')) {
  throw new Error('Compiled global stylesheet is missing expected LEads Tailwind utilities or base tokens; refusing to deploy.')
}

mkdirSync(join(root, 'public'), { recursive: true })
writeFileSync(outputPath, result.css, { encoding: 'utf8', mode: 0o644 })
console.log(`[css] Compiled original app/globals.css into public/leads.css (${Buffer.byteLength(result.css)} bytes).`)
