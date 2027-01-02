/** Names and records of the versions a `type:: file` field holds (object-procedure-model D1). */
import type { ChangeLog, LoggedChange } from '../changelog/index.js'

export type VersionBump = 'patch' | 'minor' | 'major'

const VERSION_RE = /^(.*)_V_(\d+)-(\d+)-(\d+)(\.[^./\\]+)?$/

/** `document_V_1-2-0` -> `V_1-2-0`; `null` for a path that names no version. */
export function artifactVersion(path: string): string | null {
  const match = VERSION_RE.exec(path)
  return match ? `V_${match[2]}-${match[3]}-${match[4]}` : null
}

/** The version after the one `current` names; the first one is `V_1-0-0`. */
export function nextArtifactVersion(current: string | null, bump: VersionBump = 'minor'): string {
  const match = current === null ? null : VERSION_RE.exec(current)
  if (!match) return 'V_1-0-0'
  const [major, minor, patch] = [Number(match[2]), Number(match[3]), Number(match[4])]
  if (bump === 'major') return `V_${major + 1}-0-0`
  if (bump === 'minor') return `V_${major}-${minor + 1}-0`
  return `V_${major}-${minor}-${patch + 1}`
}

/** Where a version lives: `artifacts/<model id>/<element slug>/<field>_V_x-y-z.<ext>`. */
export function artifactPath(
  at: { model: string; slug: string; field: string },
  version: string,
  ext: string,
): string {
  return `artifacts/${at.model}/${at.slug}/${at.field}_${version}.${ext}`
}

/**
 * The applied change that recorded the version at `path`. A file no change recorded as a
 * version answers `undefined`: the field keeps working, with no origin and no notice.
 */
export function versionRecordOf(log: ChangeLog, path: string): LoggedChange | undefined {
  const wanted = path.replace(/\\/g, '/')
  return log.all.find(
    (change) =>
      change.applied &&
      change.op === 'produce_artifact' &&
      change.versionOrigin !== undefined &&
      change.target.replace(/\\/g, '/') === wanted,
  )
}
