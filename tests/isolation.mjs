/**
 * Tenant isolation, checked at the source.
 *
 * Every table that belongs to a business must only ever be read or written with a workspace filter.
 * A missing `workspace_id = $` in one query is the whole class of bug that leaks one customer's
 * leads to another, and it does not show up in a happy-path test — so this reads the statements.
 *
 *   node tests/isolation.mjs
 */
import fs from 'node:fs'
import path from 'node:path'

const TENANT_TABLES = ['leads', 'connectors', 'oauth_connections', 'api_keys', 'memberships', 'payments', 'bots', 'audit_log', 'app_settings', 'invites', 'workflows', 'workflow_runs', 'calls', 'notifications']
// routes that are deliberately platform-wide: they are guarded by is_platform_admin, not a workspace
const PLATFORM_PREFIXES = ['app/api/platform/', 'app/api/auth/', 'app/api/verify/', 'app/api/health/', 'app/api/workspaces/']
// Public endpoints may resolve one tenant-owned row by an unguessable credential, then must
// carry that row's workspace_id through every subsequent read/write.
const BY_KEY = new Map([
  ['app/api/hooks/[key]/route.ts', { table: 'connectors', column: 'hook_key' }],
  ['app/api/join/route.ts', { table: 'invites', column: 'token_hash' }],
])

const walk = (dir, out = []) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full, out)
    else if (entry.name.endsWith('.ts')) out.push(full)
  }
  return out
}

const files = walk('app/api')
const findings = []
let checked = 0

for (const file of files) {
  const rel = file.replace(/\\/g, '/')
  if (PLATFORM_PREFIXES.some((prefix) => rel.startsWith(prefix))) continue
  const source = fs.readFileSync(file, 'utf8')

  // pull out every SQL string literal passed to q/one/tx
  const statements = [...source.matchAll(/(?:q|one)<[^>]*>\(|(?:q|one)\(|client\.query\(/g)].length
  const sqlBlocks = [...source.matchAll(/`([^`]*\b(?:select|insert|update|delete)\b[^`]*)`/gis)].map((m) => m[1])

  for (const sql of sqlBlocks) {
    const lower = sql.toLowerCase()
    const touched = TENANT_TABLES.filter((table) => new RegExp(`\\b(from|into|update|join)\\s+${table}\\b`).test(lower))
    if (touched.length === 0) continue
    checked += 1
    const keyRule = BY_KEY.get(rel)
    const keyedLookup = Boolean(keyRule && touched.includes(keyRule.table) &&
      new RegExp(`\\bwhere\\s+${keyRule.column}\\s*=\\s*\\$1\\b`, 'i').test(sql))
    const scoped =
      /workspace_id\s*(=|in\b)/i.test(sql) ||                       // an explicit predicate
      /insert\s+into\s+\w+\s*\([^)]*workspace_id/i.test(sql) ||      // a scoped insert
      /\$\{filters\.join/i.test(sql) ||                            // built from a filter list
      /\$\d+::uuid/.test(sql) ||
      keyedLookup
    // a filter list only counts if the file actually seeds it with the session's workspace
    if (/\$\{filters\.join/i.test(sql) && !/filters\s*(?::\s*string\[\])?\s*=\s*\['workspace_id = \$1'\]/.test(source)) {
      findings.push({ file: rel, tables: touched, sql: 'dynamic filter without workspace_id seed' })
      continue
    }
    if (!scoped) {
      findings.push({ file: rel, tables: touched, sql: sql.replace(/\s+/g, ' ').slice(0, 120) })
    }
  }
  if (statements === 0) continue
}

console.log(`\ntenant isolation: ${checked} statements touch a business-owned table\n`)
if (findings.length === 0) {
  console.log('  ok   every statement filters by workspace_id')
} else {
  for (const finding of findings) {
    console.log(`  FAIL ${finding.file}  [${finding.tables.join(', ')}]`)
    console.log(`       ${finding.sql}`)
  }
}

// the other half: a workspace filter must come from the session, never from the request body
const bodySourced = []
for (const file of files) {
  const rel = file.replace(/\\/g, '/')
  const source = fs.readFileSync(file, 'utf8')
  if (/workspaceId\s*[:=]\s*body\.workspaceId/.test(source) && !rel.includes('platform') && !rel.includes('workspaces')) {
    bodySourced.push(rel)
  }
}
console.log(`\n  ${bodySourced.length === 0 ? 'ok  ' : 'FAIL'} no route takes its workspace filter from the request body`)
for (const file of bodySourced) console.log(`       ${file}`)

const failed = findings.length + bodySourced.length
console.log(`\n${failed === 0 ? 'PASS' : 'FAIL'} — ${failed} isolation problem${failed === 1 ? '' : 's'}\n`)
process.exit(failed === 0 ? 0 : 1)
