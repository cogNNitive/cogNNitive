/**
 * scripts/lib/provenance-link.js
 *
 * The provider half of installed-provenance classification: it reads the provenance lock
 * off disk and hands it to the shared linking rule.
 *
 * The rule itself lives in `nn-core/src/workspace/integrity/provenanceLink.ts` and is
 * bundled here from that source (`scripts/build/build-preflight-primitives.mjs`), so the
 * preflight CLI, the skills bundle and `nn-mcp` `check_domain` answer "what is installed
 * and where does it come from?" the same way. This module adds only what a pure module
 * cannot do: `fs`, and the two lock locations.
 *
 * Two locks exist and both are consulted:
 *
 *   - the workspace's own `specs/bluepriNNts/.blueprint-lock.json`, which `install` writes;
 *   - the machine-wide `~/.agents/bluepriNNts/.blueprint-lock.json`, which the distributed
 *     skills-manager writes.
 *
 * Reading only the workspace one is exactly the divergence this file removes: a unit
 * installed by the CLI lived in a different lock than the one `check_domain` could see.
 */

'use strict'

const fs = require('fs')
const os = require('os')
const path = require('path')

const { readLock, LOCK_FILE } = require('./blueprint-provenance.js')
const { lockRecords, resolveProvenance, provenanceInput } = /** @type {any} */ (
  require('../../skills/nn-preflight/scripts/lib/provenance-link.generated.cjs')
)

/** Where a machine-wide install keeps its units and their lock. */
function defaultBlueprintsDir(home = os.homedir()) {
  return path.join(home, '.agents', 'bluepriNNts')
}

/**
 * The locks a lookup should consult, most specific first. A missing directory is not an
 * error: an installation that never installed anything has nothing to say.
 *
 * @param {{ workspaceDir?: string | null, blueprintsDir?: string | null, home?: string }} [options]
 * @returns {Array<{ dir: string, label: string }>}
 */
function lockCandidates(options = {}) {
  const candidates = []
  const workspaceRoot = options.workspaceDir ? path.resolve(options.workspaceDir) : null
  if (workspaceRoot) {
    candidates.push({ dir: path.join(workspaceRoot, 'specs', 'bluepriNNts'), label: 'workspace' })
  }
  const machineDir = options.blueprintsDir
    ? path.resolve(options.blueprintsDir)
    : defaultBlueprintsDir(options.home)
  if (!workspaceRoot || path.resolve(machineDir) !== path.resolve(candidates[0].dir)) {
    candidates.push({ dir: machineDir, label: 'machine' })
  }
  return candidates
}

/**
 * Reads and indexes every lock for these options.
 *
 * @param {{ workspaceDir?: string | null, blueprintsDir?: string | null, home?: string }} [options]
 * @returns {Array<ReturnType<typeof lockRecords> & { label: string, file: string }>}
 */
function readLocks(options = {}) {
  return lockCandidates(options).map(({ dir, label }) => {
    const file = path.join(dir, LOCK_FILE)
    /** @type {any} */
    let index
    if (!fs.existsSync(file)) {
      // The absent-lock branch is `lockRecords(undefined)`, so "no file" and "no records"
      // cannot drift apart into two different opinions.
      index = lockRecords(undefined)
    } else {
      const read = readLock(dir)
      index = read.ok
        ? lockRecords({ blueprints: read.blueprints })
        : { ok: false, reason: read.reason, byOrigin: new Map() }
    }
    return { ...index, label, file }
  })
}

/**
 * What the installation knows about one model, in the shape the classifier and the
 * `check_workspace` port consume.
 *
 * `published` is deliberately NOT fetched here: it comes from the unit's own origin, and
 * turning that into a network call on every integrity pass would make the pass slow and
 * flaky. A record with no `published` classifies exactly as the catalog says, which is
 * the precedence rule — provenance is applied only when it has something to apply.
 *
 * @param {{ parentUrl: string | null, channels?: Array<{ name: string, distribution_url: string, third_party?: boolean }>, locks?: ReturnType<typeof readLocks>, published?: string | null }} input
 * @returns {{ record: object | null, channel: string | null, thirdParty: boolean, unreadable: string[], provenance: object | null }}
 */
function provenanceForModel(input) {
  const locks = input.locks || []
  const link = resolveProvenance({
    parentUrl: input.parentUrl ?? null,
    locks,
    channels: input.channels || [],
  })
  return { ...link, provenance: provenanceInput(link, input.published ?? null) }
}

module.exports = {
  defaultBlueprintsDir,
  lockCandidates,
  provenanceForModel,
  readLocks,
}
