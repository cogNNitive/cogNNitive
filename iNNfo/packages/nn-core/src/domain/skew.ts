/**
 * Version uniformity (design A14, A-16): one bluepriNNt version per bluepriNNt across the
 * domaiNN's WORKING models. Pure and browser-safe; the nn-preflight mirror exports it as well.
 *
 * A model whose lifecycle is terminal is a historical record, not a version to reconcile:
 * it was delivered under the bluepriNNt it pinned, and the engine rule "old episodes stay
 * archives; nothing was converted" keeps that pin forever. Excluding those models from the
 * aggregation is what lets the invariant and the archive rule both hold.
 */

import { blueprintNameOf } from '../naming/contract.js'
import {
  parsePinnedUrl,
  parseUnversionedBlueprintName,
} from '../workspace/integrity/versionStatus.js'
import { byText, parentSpecOf } from './classify.js'
import { layoutDiagnostic } from './placement.js'
import type { LayoutDiagnostic } from './types.js'

export interface SkewModel {
  path: string
  frontmatter: Record<string, unknown>
  /** Concepts the model holds that the finding should name (the instance root and distributed concepts). */
  concepts?: readonly string[]
  /**
   * The declared lifecycle of the model's root concept when it has one: the `transitions::`
   * of that concept's `status` field, plus the `status::` value the model carries. A value
   * whose declared target list is empty can never move again, so the model is a historical
   * record rather than a working pin.
   *
   * The declaration is the vocabulary: it is authored by the bluepriNNt, not by nn-core,
   * so a bluepriNNt adds or renames a terminal state without touching this file. coNNtent
   * is the case that matters here: it declares `delivered` with outgoing edges
   * (`delivered -> draft, approved, archived`), so a delivered episode is NOT terminal and
   * stays in the aggregation. Only `archived` (`[]`) is excluded: a delivered episode can be
   * reopened and re-rendered, so silencing its pin would hide the pins most likely to matter.
   * changes declares its changeset states the same way.
   */
  lifecycle?: {
    value: string | undefined
    transitions: Readonly<Record<string, readonly string[]>> | undefined
  }
}

type Incomparable = 'unpinned' | 'unclassifiable-url'

const VERSION_TOKEN_RE = /_(V_\d+-\d+-\d+)$/i

/** The `V_x-y-z` token a `parent_spec` name pins, or null for a bare name. */
export const versionTokenOf = (name: string): string | null =>
  VERSION_TOKEN_RE.exec(name.trim())?.[1] ?? null

/**
 * The model's lifecycle value when its bluepriNNt declares it terminal (`transitions::` gives
 * it no outgoing edge), else null. An undeclared field, an empty value and an unknown value
 * are all non-terminal: silence in the schema is not evidence that work is finished.
 */
function terminalStatusOf(m: SkewModel): string | null {
  const value = m.lifecycle?.value?.trim().toLowerCase()
  if (!value) return null
  const targets = m.lifecycle?.transitions?.[value]
  return Array.isArray(targets) && targets.length === 0 ? value : null
}

const MESSAGE_PATHS = 3
const META_PATHS = 10

function pinOf(m: SkewModel): {
  blueprint: string
  key: string
  version: string
  incomparable?: Incomparable
} | null {
  const { name, url } = parentSpecOf(m.frontmatter)
  if (!name?.trim()) return null
  // Group case-insensitively (`TestLab` and `testlab` are one bluepriNNt) but keep the
  // authored casing: the finding is user-facing and must name the bluepriNNt as it is
  // spelled in its spec.
  const blueprint = blueprintNameOf(name)
  const key = blueprint.toLowerCase()
  const token = versionTokenOf(name)
  if (!token) return { blueprint, key, version: 'unpinned', incomparable: 'unpinned' }
  const classifiable =
    !url?.trim() || parsePinnedUrl(url) !== null || parseUnversionedBlueprintName(url) !== null
  if (!classifiable)
    return { blueprint, key, version: 'unclassifiable-url', incomparable: 'unclassifiable-url' }
  return { blueprint, key, version: token.toUpperCase() }
}

/**
 * One `BLUEPRINT_VERSION_SKEW` error per bluepriNNt whose WORKING models carry two or more
 * distinct pins. A bare name (`unpinned`) and a pin whose `parent_spec.url` cannot be
 * classified are distinct values, never counted as uniform, and are listed under
 * `meta.incomparable`.
 *
 * Terminal models (see `SkewModel.lifecycle`) are left out of the aggregation: they keep
 * `meta.archiveOnly` with the pins they were delivered under, so a reader can tell "this
 * bluepriNNt is uniform among working models but has an archive" from "uniform, period".
 * A bluepriNNt whose models are all terminal never yields a finding.
 */
export function versionSkew(models: readonly SkewModel[]): LayoutDiagnostic[] {
  const groups = new Map<
    string,
    {
      blueprint: string
      working: {
        path: string
        version: string
        incomparable?: Incomparable
        concepts: readonly string[]
      }[]
      archived: { path: string; version: string; status: string }[]
    }
  >()
  for (const m of models) {
    const pin = pinOf(m)
    if (!pin) continue
    const group = groups.get(pin.key) ?? { blueprint: pin.blueprint, working: [], archived: [] }
    const status = terminalStatusOf(m)
    if (status) group.archived.push({ path: m.path, version: pin.version, status })
    else
      group.working.push({
        path: m.path,
        version: pin.version,
        incomparable: pin.incomparable,
        concepts: m.concepts ?? [],
      })
    groups.set(pin.key, group)
  }

  const findings: LayoutDiagnostic[] = []
  for (const [key, { blueprint, working: members, archived }] of [...groups].sort(([a], [b]) =>
    byText(a, b),
  )) {
    void key
    const byVersion = new Map<string, string[]>()
    for (const { version, path } of members)
      byVersion.set(version, [...(byVersion.get(version) ?? []), path])
    if (byVersion.size < 2) continue

    const versions = [...byVersion]
      .map(([version, paths]) => ({ version, count: paths.length, paths: [...paths].sort(byText) }))
      .sort((a, b) => b.count - a.count || byText(a.version, b.version))
    const concepts = [...new Set(members.flatMap((m) => m.concepts))].sort(byText)
    const incomparable = members
      .filter((m) => m.incomparable)
      .map((m) => ({ path: m.path, reason: m.incomparable as Incomparable }))
      .sort((a, b) => byText(a.path, b.path))
    const listed = versions
      .map((v) => {
        const preview = v.paths.slice(0, MESSAGE_PATHS).join(', ')
        return `${v.version} (${v.count}: ${preview}${v.paths.length > MESSAGE_PATHS ? '...' : ''})`
      })
      .join(', ')
    const named = concepts.length > 0 ? ` (concepts: ${concepts.join(', ')})` : ''
    const archiveOnly = [...new Set(archived.map((a) => a.version))]
      .filter((version) => !byVersion.has(version))
      .sort(byText)
    findings.push(
      layoutDiagnostic(
        'BLUEPRINT_VERSION_SKEW',
        `bluepriNNt "${blueprint}"${named} - pinned at ${versions.length} versions across ${members.length} models: ${listed}; a domaiNN uses one version per bluepriNNt, run nn-update`,
        members.map((m) => m.path).sort(byText),
        {
          meta: {
            blueprint,
            concepts,
            versions: versions.map((v) => ({ ...v, paths: v.paths.slice(0, META_PATHS) })),
            incomparable,
            // Pins held only by terminal models: historical, never reconciled.
            archiveOnly,
            archived: archived
              .map((a) => ({ ...a }))
              .sort((a, b) => byText(a.path, b.path))
              .slice(0, META_PATHS),
          },
        },
      ),
    )
  }
  return findings
}
