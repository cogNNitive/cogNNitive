import { describe, expect, it } from 'vitest'
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * The public API bundle ships `nn-core` alone (#1255). The changeset apply/propose engine
 * moved here from `nn-mcp` so that it can: nothing under `src/` may import the MCP server.
 */
function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) return sources(full)
    return /\.ts$/.test(entry.name) ? [full] : []
  })
}

describe('nn-core does not depend on nn-mcp', () => {
  it('imports nothing from @cognnitive/nn-mcp or a sibling package directory', () => {
    const offenders = sources(join(import.meta.dirname, '..', 'src')).filter((file) =>
      /from\s+['"](@cognnitive\/nn-mcp|(\.\.\/)+nn-mcp)/.test(readFileSync(file, 'utf8')),
    )
    expect(offenders).toEqual([])
  })

  it('keeps the engine modules in changeset/engine', () => {
    const names = readdirSync(join(import.meta.dirname, '..', 'src', 'changeset', 'engine'))
    expect(names).toEqual(
      expect.arrayContaining(['apply-change.ts', 'propose-changeset.ts', 'spec.ts', 'validate.ts']),
    )
  })
})
