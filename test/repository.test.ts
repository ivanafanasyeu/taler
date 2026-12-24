// Checks the rules in SECURITY.md that the repository's own setup enforces.
import { readFileSync } from 'node:fs'
import { ESLint } from 'eslint'
import { describe, expect, test } from 'vitest'

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')

describe('raw HTML and eval are lint errors', () => {
  const eslint = new ESLint()
  const lint = async (code: string) => {
    const [result] = await eslint.lintText(code, { filePath: 'src/web/App.tsx' })
    return result?.messages.filter((m) => m.severity === 2).map((m) => m.ruleId)
  }

  test.each([
    ['no-restricted-syntax', `export const a = <p dangerouslySetInnerHTML={{ __html: 'x' }} />`],
    ['no-restricted-syntax', `export const a = { dangerouslySetInnerHTML: { __html: 'x' } }`],
    ['no-restricted-syntax', `document.body.innerHTML = 'x'`],
    ['no-restricted-syntax', `document.body['innerHTML'] = 'x'`],
    ['no-restricted-syntax', `document.body.insertAdjacentHTML('beforeend', 'x')`],
    ['no-eval', `eval('1')`],
  ])('%s stops %s', async (rule, code) => {
    expect(await lint(code)).toContain(rule)
  })

  test('ordinary JSX passes', async () => {
    expect(await lint(`export const a = <p>x</p>`)).toEqual([])
  })
})

describe('dependencies', () => {
  test('versions are exact', () => {
    const manifest = JSON.parse(read('package.json')) as Record<string, Record<string, string> | undefined>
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
