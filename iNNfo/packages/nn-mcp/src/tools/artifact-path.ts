import { createHash } from 'node:crypto'
import { readFileSync, realpathSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { isInsideRoot, isSafeRelativeId } from '@cognnitive/nn-core/engine/path-guard'
import { fail, slotValuesOf, substitute } from './procedure-state.js'
import type { FoldedRun, ToolError } from './procedure-state.js'

/**
 * The one rule for where a procedure's file artifact lives (runs spec, "Artifacts").
 *
 * The path comes from untrusted text: an agent-supplied `value`, or an `at` / `verify: file:`
 * declaration filled from run params the caller chose at `procedure_start`. Every such path
 * must be a relative POSIX path that stays inside the domain root. Anything else is refused
 * with a typed error before the path reaches `stat`, `readFile`, a hash or a write.
 *
 * An artifact MAY be a `*_NN.md` file: the blueprint declares a file artifact's `at` as a
 * path and the Document SOP pilot produces its deliverable at one. Writing a model's *content*
 * is what needs a changeset, and that stays out of reach: containment keeps this rule to the
 * file the run itself produces, and nothing here mutates an existing model.
 */

type ArtifactDecl = FoldedRun['graph']['artifacts'][string]

/**
 * The path a file artifact names before it is checked, in resolution order: the recorded or
 * supplied `value`, then the declared `at`, then the file a `verify: file:` check names. Slots
 * are filled from the run's params. Undefined when none of them names a path.
 */
export function artifactPathCandidate(
  decl: ArtifactDecl | undefined,
  run: FoldedRun['run'],
  value?: string,
): string | undefined {
  const slots = slotValuesOf(run)
  const at = substitute(decl?.at, slots)?.trim()
  const verify = substitute(decl?.verify, slots)?.trim()
  const verifyFile = verify?.startsWith('file:') ? verify.slice('file:'.length).trim() : undefined
  const path = value?.trim() || at || verifyFile
  return path || undefined
}

/**
 * Checks `candidate` against the containment rule and returns its domain-relative POSIX form.
 * `ARTIFACT_PATH_OUTSIDE_DOMAIN` for an absolute path, a `..` segment, anything that resolves
 * outside `root`, or a path that leaves it through a link inside it. A `*_NN.md` target is
 * allowed: `at` is a declared path and a procedure's deliverable may be a model file; an
 * existing model is refused at the write site (`run-outputs.ts`), not here, because a run may
 * legitimately read one.
 */
export function resolveArtifactPath(
  root: string,
  artifact: string,
  candidate: string,
): { path: string } | ToolError {
  const path = candidate.trim().replace(/\\/g, '/')
  if (!isSafeRelativeId(path) || !isInsideRoot(root, path) || !isReallyInside(root, path))
    return fail(
      'ARTIFACT_PATH_OUTSIDE_DOMAIN',
      `Artifact "${artifact}" path "${path}" is not a relative path inside the domaiNN.`,
      { artifact, path },
    )
  return { path }
}

/**
 * True when `path`, read as `root`-relative, stays inside `root` once links are resolved.
 *
 * `isInsideRoot` compares strings, so a link or junction inside the domaiNN that points
 * elsewhere passes it and the write follows the link out. The deepest existing ancestor is
 * resolved instead: a deliverable the run has not written yet is proven through the folder
 * that will hold it. The domain root is the caller's premise and must exist.
 */
function isReallyInside(root: string, path: string): boolean {
  const realRoot = realpathSync(root)
  let probe = join(root, ...path.split('/'))
  while (!statSync(probe, { throwIfNoEntry: false }) && dirname(probe) !== probe)
    probe = dirname(probe)
  const real = realpathSync(probe)
  return real === realRoot || isInsideRoot(realRoot, real)
}

/**
 * sha256 of an already resolved artifact path: `rev` undefined when nothing is there,
 * `ARTIFACT_PATH_NOT_A_FILE` when the path is a directory or another non-file entry.
 */
export function artifactFileRev(
  root: string,
  artifact: string,
  path: string,
): { rev: string | undefined } | ToolError {
  const abs = join(root, ...path.split('/'))
  const entry = statSync(abs, { throwIfNoEntry: false })
  if (!entry) return { rev: undefined }
  if (!entry.isFile())
    return fail(
      'ARTIFACT_PATH_NOT_A_FILE',
      `Artifact "${artifact}" path "${path}" is not a file.`,
      { artifact, path },
    )
  return { rev: createHash('sha256').update(readFileSync(abs)).digest('hex') }
}
