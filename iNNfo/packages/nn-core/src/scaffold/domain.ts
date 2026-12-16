import { slugify } from '../parser/slug.js'
import { SOURCES_CATALOG_FILE } from '../sync/declarations.js'
import { getCanonicalSpecContent } from '../schema/canonical-registry.js'

/**
 * The pure plan of an empty, conformant domaiNN container. One plan feeds every
 * domain scaffolder (`init_domain` in the MCP and `migrate-domain.js
 * --import-as-source`), so the layout and the manifest cannot drift apart.
 */

/** Canonical bluepriNNt URL of the `domaiNN` manifest. */
export const DOMAIN_BLUEPRINT_URL =
  'https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/domaiNN/spec_NN.md'

/** Canonical folders of a domaiNN (`workspace-directory-conventions`) plus `changes/`. */
export const DOMAIN_DIRS = [
  'kNNowledge',
  'sources/import',
  'sources/sync',
  'sources/conversations',
  'conversations',
  'artifacts',
  'procedures',
  'staging',
  'changes',
] as const

export const DOMAIN_MANIFEST_FILE = 'domaiNN_NN.md'

/**
 * The core bluepriNNts every new domaiNN carries, hydrated from the global store with a
 * domaiNN lock entry each, so the domaiNN resolves with no global store and no network.
 */
export const DOMAIN_CORE_BLUEPRINTS = [
  'domaiNN',
  'changes',
  'sources',
  'sidecar',
  'artifacts',
  'procedures',
  'runs',
  'users',
  'blank',
] as const

/** The sources catalog: where Synchronization elements are declared. */
export { SOURCES_CATALOG_FILE }

const SOURCES_BLUEPRINT_URL =
  'https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/sources/spec_NN.md'

/**
 * The meta-specifications every bluepriNNt resolves up to, guaranteed by core (S3): a domaiNN
 * carries them as flat files in its own `specs/`, so no resolution depends on a network or on a
 * registry that happens to know the version. `iNNfo` is the version the shipped bluepriNNts pin.
 */
export const DOMAIN_ANCESTOR_SPECS = [
  { name: 'defiNNition', file: 'defiNNition_V_0-1-0_NN.md' },
  { name: 'iNNfo', file: 'iNNfo_V_0-10-0_NN.md' },
] as const

export interface DomainScaffoldInput {
  /** Display name of the domaiNN (the manifest `title`). */
  name: string
  /** Defaults to `slugify(name)`. */
  workspaceId?: string
}

export interface DomainScaffoldPlan {
  /** Workspace-relative folders, parents before children. */
  dirs: string[]
  /** Workspace-relative files and their full text. */
  files: Array<{ path: string; content: string }>
  workspaceId: string
}

export function planDomainScaffold(input: DomainScaffoldInput): DomainScaffoldPlan {
  const name = input.name.trim()
  const workspaceId = (input.workspaceId?.trim() || slugify(name)).trim()
  const esc = (s: string) => JSON.stringify(s)
  // A heading is one line: collapse any line breaks or runs of whitespace in the name.
  const heading = name.split(/\s+/).join(' ')

  const manifest = [
    '---',
    'level: 3',
    'parent_spec:',
    '  name: "domaiNN"',
    `  url: ${esc(DOMAIN_BLUEPRINT_URL)}`,
    'knowledge_version: "V_0-1-0"',
    `title: ${esc(name)}`,
    `workspace_id: ${esc(workspaceId)}`,
    '---',
    '',
    '# NN index',
    '',
    '* [[domaiNN]]',
    '',
    '# NN domaiNN',
    '',
    `## NN domaiNN: ${heading}`,
    'knowledge_dir:: kNNowledge/',
    'blueprints_dir:: specs/bluepriNNts/',
    `${heading} — an empty domaiNN. Add models with an add_model changeset; every change to its content goes through a changeset.`,
    '',
  ].join('\n')

  const catalog = [
    '---',
    'level: 3',
    'parent_spec:',
    '  name: "sources"',
    `  url: ${esc(SOURCES_BLUEPRINT_URL)}`,
    'knowledge_version: "V_0-1-0"',
    `title: ${esc(`${name} Sources`)}`,
    '---',
    '',
    '# NN index',
    '',
    '* [[Source]]',
    '* [[Synchronization]]',
    '',
    '# NN Source',
    '',
    '# NN Synchronization',
    '',
  ].join('\n')

  const ancestors = DOMAIN_ANCESTOR_SPECS.map((ancestor) => {
    const content = getCanonicalSpecContent(ancestor.file)
    if (!content) throw new Error(`the canonical registry has no ${ancestor.file}`)
    return { path: `specs/${ancestor.file}`, content }
  })

  return {
    dirs: [...DOMAIN_DIRS],
    files: [
      { path: DOMAIN_MANIFEST_FILE, content: manifest },
      { path: SOURCES_CATALOG_FILE, content: catalog },
      { path: '.gitattributes', content: '* -text\n' },
      ...ancestors,
    ],
    workspaceId,
  }
}
