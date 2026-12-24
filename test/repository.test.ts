import { spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { build, type Rolldown } from 'vite'
import { beforeAll, describe, expect, test, vi } from 'vitest'

const root = join(import.meta.dirname, '..')
const read = (path: string) => readFileSync(join(root, path), 'utf8')

describe('raw HTML and eval are lint errors', () => {
  const cases = [
    ['taler(no-raw-html)', `export const a = <p dangerouslySetInnerHTML={{ __html: 'x' }} />`],
    ['taler(no-raw-html)', `export const a = { dangerouslySetInnerHTML: { __html: 'x' } }`],
    ['taler(no-raw-html)', `document.body.innerHTML = 'x'`],
    ['taler(no-raw-html)', `document.body['innerHTML'] = 'x'`],
    ['taler(no-raw-html)', `document.body.insertAdjacentHTML('beforeend', 'x')`],
    ['eslint(no-eval)', `eval('1')`],
    [undefined, `export const a = <p>x</p>`],
  ] as const
  const bans = new Set<string>(cases.flatMap(([rule]) => rule ?? []))
  let found: { code: string; filename: string }[]

  beforeAll(() => {
    const dir = mkdtempSync(join(tmpdir(), 'taler-lint-'))
    try {
      cases.forEach(([, code], i) => writeFileSync(join(dir, `case${i}.tsx`), code))
      const result = spawnSync(
        join(root, 'node_modules/.bin/oxlint'),
        ['-c', join(root, '.oxlintrc.json'), '--format', 'json', dir],
        { cwd: root, encoding: 'utf8' },
      )
      found = (JSON.parse(result.stdout) as { diagnostics: typeof found }).diagnostics
    } finally {
      rmSync(dir, { recursive: true })
    }
  })

  test.each(cases.map(([rule, code], i) => ({ rule, code, i })))('$rule: $code', ({ rule, i }) => {
    const rules = found.filter((d) => d.filename.endsWith(`case${i}.tsx`)).map((d) => d.code)
    if (rule) expect(rules).toContain(rule)
    else expect(rules.filter((r) => bans.has(r))).toEqual([])
  })
})

describe('dependencies', () => {
  test('versions are exact', () => {
    const manifest = JSON.parse(read('package.json')) as Record<
      string,
      Record<string, string> | undefined
    >
    const versions = Object.entries({ ...manifest.dependencies, ...manifest.devDependencies })
    expect(versions.length).toBeGreaterThan(0)
    expect(versions.filter(([, version]) => !/^\d+\.\d+\.\d+$/.test(version))).toEqual([])
  })

  test('CI installs only from the lockfile and audits', () => {
    const workflow = read('.github/workflows/checks.yml')
    const installs = workflow.match(/pnpm (install|i|add)\b.*/g)
    expect(installs).toEqual(['pnpm install --frozen-lockfile'])
    expect(workflow).toMatch(/run: pnpm audit\b/)
  })
})

test('every response gets the security headers', () => {
  const config = JSON.parse(read('vercel.json')) as {
    headers: { source: string; headers: { key: string; value: string }[] }[]
  }
  const everywhere = config.headers.find((entry) => entry.source === '/(.*)')
  const headers = Object.fromEntries(everywhere?.headers.map((h) => [h.key, h.value]) ?? [])
  const policy = headers['Content-Security-Policy']?.split('; ')

  expect(policy).toEqual([
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "connect-src 'self'",
    "manifest-src 'self'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ])
  expect(headers).toMatchObject({
    'Strict-Transport-Security': 'max-age=63072000',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  })
})

const mantineClasses = (text: string) => new Set(text.match(/\bm_[0-9a-f]+\b/g))

test('the web app has the styles of every Mantine component it uses', async () => {
  const result = await build({ root, logLevel: 'silent', build: { write: false } })
  const { output } = result as Rolldown.RolldownOutput
  const code = output.map((file) => (file.type === 'chunk' ? file.code : '')).join()
  const styles = output
    .map((file) => (file.type === 'asset' && file.fileName.endsWith('.css') ? file.source : ''))
    .join()

  const known = mantineClasses(read('node_modules/@mantine/core/styles.css'))
  const included = mantineClasses(styles)
  const used = [...mantineClasses(code)].filter((name) => known.has(name))
  expect(used).not.toEqual([])
  expect(used.filter((name) => !included.has(name))).toEqual([])
})

test('the live web app holds no server code, no database token and no demo', async () => {
  vi.stubEnv('DATABASE_URL', 'libsql://invented-database.example')
  vi.stubEnv('DATABASE_AUTH_TOKEN', 'invented-database-token')
  vi.stubEnv('APP_ORIGIN', 'https://invented-origin.example')
  vi.stubEnv('SETUP_CODE_HASH', 'invented-hash')
  const result = await build({
    root,
    mode: 'production',
    logLevel: 'silent',
    build: { write: false },
  })
  vi.unstubAllEnvs()

  const { output } = result as Rolldown.RolldownOutput
  const files = output.map((file) => String(file.type === 'chunk' ? file.code : file.source)).join()
  const modules = output.flatMap((file) => (file.type === 'chunk' ? file.moduleIds : []))
  expect(files).toContain('Log in with a passkey')
  expect(files).not.toMatch(
    /invented-(database|origin|hash)|DATABASE_AUTH_TOKEN|Demo with invented data/,
  )
  expect(modules.filter((id) => /src\/server|libsql|drizzle|demoFinances/.test(id))).toEqual([])
})
