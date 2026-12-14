/**
 * The audit that grep cannot do: a real browser, a real session, real rows.
 *
 *   SESS=<cookie> node tests/browser-audit.mjs http://127.0.0.1:5210
 *
 * It fails on a console error, a page that renders nothing, a preference that changes nothing,
 * or a layout that overflows a phone.
 */
import puppeteer from 'puppeteer-core'

const base = process.argv[2] ?? 'http://127.0.0.1:3000'
const session = process.env.SESS ?? ''
const PGBIN = '/scratch/.local/lib/python3.12/site-packages/pgserver/pginstall/bin'
const { execFileSync } = await import('node:child_process')

let pass = 0, fail = 0
const check = (name, ok, detail = '') => { ok ? (pass++, console.log(`  ok   ${name}`)) : (fail++, console.log(`  FAIL ${name} ${detail}`)) }
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

const browser = await puppeteer.launch({ executablePath: '/usr/local/bin/chromium', headless: 'new', args: ['--no-sandbox', '--hide-scrollbars'] })
const page = await browser.newPage()
const errors = []
page.on('console', (message) => { if (message.type() === 'error') errors.push(`${message.text().slice(0, 90)}`) })
page.on('pageerror', (error) => errors.push(`pageerror: ${String(error).slice(0, 90)}`))

if (session) await page.setCookie({ name: 'leads_session', value: session, domain: '127.0.0.1', path: '/', httpOnly: true })
await page.setViewport({ width: 1440, height: 950 })

const visit = async (path, expect) => {
  const before = errors.length
  await page.goto(base + path, { waitUntil: 'domcontentloaded' })
  await wait(1200)
  const text = await page.evaluate(() => document.body.innerText)
  const ok = text.length > 40 && (!expect || expect.test(text))
  check(`${path} renders`, ok, ok ? '' : `only ${text.length} chars`)
  check(`${path} has no console errors`, errors.length === before, errors.slice(before).join(' | '))
  return text
}

console.log('\npages, as a signed-in owner')
await visit('/app', /Today|Needs you/i)
await visit('/app/leads', /Inbox|Search/i)
await visit('/app/pipeline', /Pipeline/i)
await visit('/app/reports', /Reports/i)
await visit('/app/connectors', /Source|Connect/i)
await visit('/app/team', /Team|Invite/i)
await visit('/app/settings', /Workspace/i)
await visit('/bots', /WhatsApp/i)
await visit('/library', /Install/i)
await visit('/automations', /trigger|automation/i)
await visit('/billing', /plan|UPI/i)
await visit('/setup', /business/i)

console.log('\nthe settings screen mounts what it promises')
const settings = await page.goto(base + '/app/settings', { waitUntil: 'domcontentloaded' }).then(() => wait(1400))
const settingsText = await page.evaluate(() => document.body.innerText)
check('workspace controls are visible', /Time zone/i.test(settingsText))
check('the credential vault is visible', /Credentials/i.test(settingsText))
check('credentials show a source per key', /not set|saved|from host/i.test(settingsText))

console.log('\nmasking preference changes what the list shows')
const sql = (statement) => execFileSync(`${PGBIN}/psql`, [process.env.DATABASE_URL, '-tAc', statement], { encoding: 'utf8' }).trim()
sql(`update workspaces set prefs = prefs || '{"maskPhones":true}'::jsonb`)
await page.goto(base + '/app/leads', { waitUntil: 'domcontentloaded' }); await wait(1500)
const masked = await page.evaluate(() => document.body.innerText)
const hasMasked = /•/.test(masked)
sql(`update workspaces set prefs = prefs || '{"maskPhones":false}'::jsonb`)
await page.goto(base + '/app/leads', { waitUntil: 'domcontentloaded' }); await wait(1500)
const plain = await page.evaluate(() => document.body.innerText)
check('masked when the preference is on', hasMasked)
check('unmasked when it is off', /98\d{8}|9\d{9}/.test(plain) && !/•/.test(plain))
sql(`update workspaces set prefs = prefs || '{"maskPhones":true}'::jsonb`)

console.log('\nphone layout')
await page.setViewport({ width: 390, height: 844 })
for (const path of ['/app', '/app/leads', '/app/pipeline']) {
  await page.goto(base + path, { waitUntil: 'domcontentloaded' }); await wait(1200)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  check(`${path} does not overflow at 390px`, overflow <= 1, `${overflow}px`)
}
const navVisible = await page.evaluate(() => {
  const nav = document.querySelector('nav[aria-label="Primary"]')
  return nav ? getComputedStyle(nav).display !== 'none' : false
})
check('the phone tab bar is visible', navVisible)

await browser.close()
console.log(`\nPASS ${pass}  FAIL ${fail}\n`)
process.exit(fail === 0 ? 0 : 1)
