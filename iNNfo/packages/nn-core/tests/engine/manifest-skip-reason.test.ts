import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { cpSync, existsSync, mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { syncWorkspaceManifest } from '../../src/changeset/engine/workspace-sync.js'

/**
 * `import_console` (and sync_domain_manifest) reported "file missing, entry not tool-owned" for
 * manifest entries whose file exists (TestLab's procedures documents). The path resolution is not
 * at fault: with the process started inside the domaiNN and an absolute root, as without, those
 * files are found on disk but are not kNNowledge models (procedures documents are catalog
 * documents), so the reason said the wrong thing.
 */

const LAB = join(import.meta.dirname!, '..', '..', '..', '..', '..', 'test', 'fixtures', 'testlab')
let root: string
let cwd: string

beforeEach(() => {
  cwd = process.cwd()
  root = realpathSync(mkdtempSync(join(tmpdir(), 'nn-manifest-skip-')))
  cpSync(LAB, root, { recursive: true })
})

afterEach(() => {
  process.chdir(cwd)
  rmSync(root, { recursive: true, force: true })
})

describe('skipped-not-owned reasons', () => {
  it.each(['cwd is the domain', 'cwd is elsewhere'])(
    'says "file missing" only for a file that is missing (%s)',
    async (where) => {
      if (where === 'cwd is the domain') process.chdir(root)
      const result = await syncWorkspaceManifest(root, { dry_run: true })
      const skipped = result.changes.filter((c) => c.kind === 'skipped-not-owned')
      expect(skipped.length).toBeGreaterThan(0)
      for (const c of skipped) {
        const reason = String((c as { reason?: string }).reason)
        if (reason.startsWith('file missing')) expect(existsSync(join(root, c.path))).toBe(false)
      }
      const handover = skipped.find(
        (c) => c.path === 'procedures/TestLab_admin_handover_procedures_NN.md',
      )
      expect(existsSync(join(root, handover!.path))).toBe(true)
      expect((handover as { reason?: string }).reason).toMatch(/^file present/)
      expect((handover as { reason?: string }).reason).toMatch(/not a kNNowledge model/)
    },
  )
})
