/**
 * The dependency half of a bluepriNNt package: which units a package needs, and how the installer
 * decides whether what is on disk satisfies the declaration.
 *
 * Pure on purpose. It reads an already-loaded manifest and an already-loaded lock, and answers
 * with a plan; it never fetches, installs or writes. The installer executes the plan, so every
 * decision here is exercised by a unit test without a network or a filesystem.
 *
 * The range grammar is the one the manifest already validates (`V_x-y-z`, `^V_x-y-z`,
 * `~V_x-y-z`), evaluated without a semver library: the ecosystem's version token is not semver,
 * and adding a dependency to interpret three shapes would be a second grammar to keep in step.
 */

/** `V_<major>-<minor>-<patch>`, optionally behind `^` or `~`. Mirrors the validator's rule. */
const RANGE_RE = /^([\^~]?)(V_(\d+)-(\d+)-(\d+))$/

/**
 * A parsed version token.
 * @typedef {{ version: string, major: number, minor: number, patch: number }} ParsedVersion
 */

/**
 * A parsed range: its operator and the version floor it names.
 * @typedef {{ operator: '' | '^' | '~', floor: ParsedVersion }} ParsedRange
 */

/**
 * @param {string} value
 * @returns {ParsedVersion | null}
 */
function parseVersion(value) {
  const match = RANGE_RE.exec(String(value))
  if (!match) return null
  return {
    version: match[2],
    major: Number(match[3]),
    minor: Number(match[4]),
    patch: Number(match[5]),
  }
}

/**
 * Parses a declared range. A value the validator would reject parses to null, and the caller
 * reports it as a declaration defect instead of guessing an interpretation.
 *
 * @param {string} value
 * @returns {ParsedRange | null}
 */
function parseRange(value) {
  const match = RANGE_RE.exec(String(value))
  if (!match) return null
  return {
    operator: /** @type {'' | '^' | '~'} */ (match[1]),
    floor: {
      version: match[2],
      major: Number(match[3]),
      minor: Number(match[4]),
      patch: Number(match[5]),
    },
  }
}

/**
 * Whether an installed version satisfies a declared range.
 *
 * - `V_x-y-z` accepts exactly that version.
 * - `^V_x-y-z` accepts the same major from minor `y` upward, any patch.
 * - `~V_x-y-z` accepts the same major and the same minor `y`, patch `z` or higher.
 *
 * An unparseable version or range satisfies nothing: a caller that cannot read either side must
 * report a defect, never let an unknown value pass as "close enough".
 *
 * @param {string} installedVersion
 * @param {string} range
 * @returns {boolean}
 */
function satisfiesRange(installedVersion, range) {
  const installed = parseVersion(installedVersion)
  const parsed = parseRange(range)
  if (!installed || !parsed) return false
  const { operator, floor } = parsed
  if (installed.major !== floor.major) return false
  if (operator === '') {
    return installed.minor === floor.minor && installed.patch === floor.patch
  }
  if (operator === '^') {
    if (installed.minor > floor.minor) return true
    if (installed.minor < floor.minor) return false
    // Same minor: the floor's patch is the minimum, and anything above it keeps the major.
    return installed.patch >= floor.patch
  }
  // `~`: same minor, patch at or above the floor.
  return installed.minor === floor.minor && installed.patch >= floor.patch
}

/**
 * The declared dependencies of a manifest, tolerating a manifest the validator has not seen.
 * A non-array or a malformed entry is reported by the validator; here it reads as "none", so a
 * caller that forgot to validate cannot install arbitrary things by accident.
 *
 * @param {any} manifest
 * @returns {Array<{ name: string, version: string }>}
 */
function declaredDependencies(manifest) {
  const raw = manifest && manifest.dependencies
  if (!Array.isArray(raw)) return []
  return raw
    .filter((entry) => entry && typeof entry === 'object')
    .map((entry) => ({ name: String(entry.name || ''), version: String(entry.version || '') }))
    .filter((entry) => entry.name !== '')
}

/**
 * What the installer must do about one declared dependency.
 *
 * @typedef {{ name: string, version: string, status: 'present' | 'missing' | 'unsatisfied', installedVersion?: string | null }} DependencyStep
 */

/**
 * Compares a package's declarations against the lock. Pure: the lock is the only truth about
 * what is installed, because a directory that the lock does not record is not a unit (the
 * installer never satisfied a dependency by finding stray files on disk).
 *
 * @param {{ manifest: any, lock: { blueprints: Record<string, any> } }} input
 * @returns {{ steps: DependencyStep[] }}
 */
function planDependencyInstall({ manifest, lock }) {
  const declared = declaredDependencies(manifest)
  const recorded = (lock && lock.blueprints) || {}
  /** @type {DependencyStep[]} */
  const steps = declared.map((dependency) => {
    const entry = recorded[dependency.name]
    const installedVersion =
      entry && typeof entry === 'object' && typeof entry.version === 'string' ? entry.version : null
    if (!installedVersion) {
      return { ...dependency, status: 'missing', installedVersion: null }
    }
    const ok = satisfiesRange(installedVersion, dependency.version)
    return { ...dependency, status: ok ? 'present' : 'unsatisfied', installedVersion }
  })
  return { steps }
}

/**
 * Finds the chain that would install a unit whose name is already on the path that reached it.
 *
 * Depth-first, in declaration order, so the reported cycle is the first one an install would hit
 * rather than whichever a hash map happened to visit first. A unit already on the path is a
 * cycle; a unit reached twice on separate branches is not, and is simply not walked twice.
 *
 * @param {string} rootName
 * @param {(name: string) => Array<{ name: string, version: string }>} depsOf
 * @returns {string[] | null} the cycle as `a, b, a`, or null
 */
function findDependencyCycle(rootName, depsOf) {
  const seen = new Set()
  /** @type {string[]} */
  const path = []

  /** @param {string} name @returns {string[] | null} */
  const walk = (name) => {
    const at = path.indexOf(name)
    if (at !== -1) return [...path.slice(at), name]
    if (seen.has(name)) return null
    path.push(name)
    for (const dependency of depsOf(name)) {
      const cycle = walk(dependency.name)
      if (cycle) return cycle
    }
    path.pop()
    seen.add(name)
    return null
  }

  return walk(rootName)
}

module.exports = {
  parseVersion,
  parseRange,
  satisfiesRange,
  declaredDependencies,
  planDependencyInstall,
  findDependencyCycle,
}
