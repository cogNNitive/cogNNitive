import { describe, it, expect } from 'vitest'
import { readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = fileURLToPath(new URL('../../../../', import.meta.url))
const securityPath = join(repoRoot, 'SECURITY.md')

/**
 * A security policy nobody can act on is worse than none: it tells a reporter
 * to send mail somewhere, or trust a guarantee, that no longer exists.
 */
describe('SECURITY.md stays actionable', () => {
  const text = existsSync(securityPath) ? readFileSync(securityPath, 'utf8') : ''

  it('exists at the repository root, where GitHub looks for it', () => {
    expect(existsSync(securityPath)).toBe(true)
  })

  it('gives a private channel, not a public issue', () => {
    expect(text).toMatch(/lucas@lucascervera\.com/)
    expect(text).toMatch(/[Dd]o not open a public issue/)
  })

  it('names the licence it cannot override, instead of claiming a warranty', () => {
    expect(text).toMatch(/AS IS/)
    expect(text).toMatch(/MIT/)
    expect(text).not.toMatch(/warrants|warrant that/i)
  })

  it('links only to files that exist', () => {
    const local = [...text.matchAll(/\]\(([^)#:]+)\)/g)].map((m) => m[1])
    expect(local.length).toBeGreaterThan(0)
    for (const link of local) expect(existsSync(join(repoRoot, link)), link).toBe(true)
  })
})
