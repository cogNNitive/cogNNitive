import { describe, it, expect } from 'vitest'
import { MIGRATE_DOMAIN_COMMAND } from '../src/legacy/migrate-command.js'
import { readSynchronizations } from '../src/sync/declarations.js'
import { findRetiredRunFields } from '../src/procedure/run.js'
import { parseKnowledge } from '../src/parser/index.js'

describe('legacy diagnostics print the installed migrate-domain path', () => {
  const run = '# NN Procedure Run\n## NN Procedure Run: R1\nstate:: open\n'
  const sync = '# NN Synchronization\n## NN Synchronization: S1\nstate:: active\n'

  it('names the installed skill, never a repository checkout', () => {
    expect(MIGRATE_DOMAIN_COMMAND).toBe('node ~/.agents/skills/nn-update/scripts/migrate-domain.js')
    for (const message of [
      findRetiredRunFields(parseKnowledge(run))?.detail,
      readSynchronizations(sync).diagnostics[0]?.message,
    ]) {
      expect(message).toContain(`${MIGRATE_DOMAIN_COMMAND} --domain-dir <dir> --import-as-source`)
    }
  })
})
