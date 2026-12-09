/**
 * Declarative blueprint nature (declarative-blueprint-nature, change A).
 *
 * A Level-2 blueprint MAY declare how its documents are structured and whether
 * their content is authored or derived:
 *
 *   nature:
 *     structure: catalog      # catalog | members | projection
 *     ownership: derived      # authored | derived
 *     role: catalog           # optional; see BlueprintRole
 *
 * `structure` says where a collection's elements come from; `ownership` says
 * whether the content is proposable (`authored`) or read-only (`derived`); `role`
 * names the kind of document the blueprint produces, so `roleOf` reads a
 * declaration instead of a second compiled map. `role` is optional: a blueprint
 * that declares no role falls back to the document shape (a `_procedures` catalog,
 * a changeset, a sidecar) and then to `knowledge`.
 *
 * A role and a structure can contradict each other (a `catalog` role on a
 * `members` collection is how a view would silently lose its elements), so the
 * pair is validated as one declaration, like `widget` and `type`.
 */

export type BlueprintStructure = 'catalog' | 'members' | 'projection'
export type BlueprintOwnership = 'authored' | 'derived'

/**
 * The kind of document a blueprint produces. It is the `Role` vocabulary a file
 * barer carries, minus the shapes a document's own name already decides
 * (`entrypoint`, `spec`, `source`, `artifact`).
 */
export type BlueprintRole =
  'catalog' | 'changeset' | 'sidecar' | 'procedure' | 'procedure-execution' | 'knowledge'

export interface BlueprintNature {
  structure: BlueprintStructure
  ownership: BlueprintOwnership
  role?: BlueprintRole
}

export interface NatureDiagnostic {
  code: string
  message: string
}

export interface ParsedNature {
  /** The resolved nature, present only when the declaration is complete and valid. */
  nature?: BlueprintNature
  /** Empty when the document declares no `nature` or declares a valid one. */
  diagnostics: NatureDiagnostic[]
}

const STRUCTURES: ReadonlySet<string> = new Set(['catalog', 'members', 'projection'])
const OWNERSHIPS: ReadonlySet<string> = new Set(['authored', 'derived'])
const ROLES: ReadonlySet<string> = new Set([
  'catalog',
  'changeset',
  'sidecar',
  'procedure',
  'procedure-execution',
  'knowledge',
])

/** The `structure` each role requires, or `null` when it accepts either one. */
export const ROLE_STRUCTURE_COMPAT: Readonly<Record<BlueprintRole, BlueprintStructure | null>> = {
  catalog: 'catalog',
  changeset: 'members',
  sidecar: 'members',
  procedure: 'catalog',
  'procedure-execution': 'members',
  knowledge: null,
}

/**
 * Parses and validates a blueprint's `nature` frontmatter block. A missing block
 * is legal (the document declares no nature). An unknown `structure`/`ownership`
 * value, or a non-mapping `nature`, is reported as a diagnostic and yields no
 * resolved nature.
 */
export function parseNature(frontmatter: Record<string, unknown>): ParsedNature {
  const raw = frontmatter['nature']
  if (raw === undefined || raw === null) return { diagnostics: [] }

  if (typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      diagnostics: [
        {
          code: 'NATURE_INVALID_SHAPE',
          message: 'nature must be a mapping with "structure" and "ownership"',
        },
      ],
    }
  }

  const record = raw as Record<string, unknown>
  const structure = record['structure']
  const ownership = record['ownership']
  const role = record['role']
  const diagnostics: NatureDiagnostic[] = []

  if (typeof structure !== 'string' || !STRUCTURES.has(structure)) {
    diagnostics.push({
      code: 'NATURE_UNKNOWN_STRUCTURE',
      message: `unknown nature.structure "${String(structure)}"; expected catalog | members | projection`,
    })
  }
  if (typeof ownership !== 'string' || !OWNERSHIPS.has(ownership)) {
    diagnostics.push({
      code: 'NATURE_UNKNOWN_OWNERSHIP',
      message: `unknown nature.ownership "${String(ownership)}"; expected authored | derived`,
    })
  }
  // An absent role is legal: the document's own name still decides its shape. A role
  // that is present must be a known one, and must agree with the structure it declares.
  const hasRole = role !== undefined && role !== null
  if (hasRole && (typeof role !== 'string' || !ROLES.has(role))) {
    diagnostics.push({
      code: 'NATURE_UNKNOWN_ROLE',
      message: `unknown nature.role "${String(role)}"; expected ${[...ROLES].join(' | ')}`,
    })
  }

  if (diagnostics.length > 0) return { diagnostics }

  const resolved = {
    structure: structure as BlueprintStructure,
    ownership: ownership as BlueprintOwnership,
    ...(hasRole ? { role: role as BlueprintRole } : {}),
  }
  const required = resolved.role ? ROLE_STRUCTURE_COMPAT[resolved.role] : null
  if (required && resolved.structure !== required) {
    return {
      diagnostics: [
        {
          code: 'NATURE_ROLE_STRUCTURE_MISMATCH',
          message: `nature.role "${resolved.role}" requires structure "${required}", not "${resolved.structure}"`,
        },
      ],
    }
  }

  return { nature: resolved, diagnostics }
}

/**
 * Compiled `blueprint -> nature` map for the core blueprints that declare a
 * collection, mirroring each Level-2 blueprint's frontmatter `nature`. It is data,
 * so the surfacing predicate stays pure and browser-safe. Domain-local blueprints
 * are absent here: their nature is resolved at runtime by the blueprint resolver.
 * A blueprint that declares no `nature` is content, not structure: `domaiNN` (the
 * container) and `blank` (the starting point) stay undeclared on purpose, so a
 * domain created from scratch still has a Knowledge view.
 */
export const CORE_BLUEPRINT_NATURE: Readonly<Record<string, BlueprintNature>> = {
  sources: { structure: 'catalog', ownership: 'derived', role: 'catalog' },
  artifacts: { structure: 'catalog', ownership: 'derived', role: 'catalog' },
  procedures: { structure: 'catalog', ownership: 'derived', role: 'procedure' },
  changes: { structure: 'members', ownership: 'derived', role: 'changeset' },
  executions: { structure: 'members', ownership: 'authored', role: 'procedure-execution' },
  sidecar: { structure: 'members', ownership: 'derived', role: 'sidecar' },
}

/** The nature a core blueprint declares, or `undefined` when it declares none. */
export function natureOfBlueprint(blueprintName: string): BlueprintNature | undefined {
  return CORE_BLUEPRINT_NATURE[blueprintName]
}

/**
 * The role a blueprint declares, keyed by the leading token of a `parent_spec`
 * name. Domain-local blueprints are absent and return `undefined`, which is how a
 * caller tells "declares no role" from "declares `knowledge`".
 */
export function roleOfBlueprint(blueprintName: string): BlueprintRole | undefined {
  return CORE_BLUEPRINT_NATURE[blueprintName]?.role
}
