/** Version bumps and the gates on the mutated models. */
import { relative } from 'node:path'
import { validateKnowledge as coreValidate, fileLocalDiagnostics } from '../../../index.js'
import { loadDeclarations } from '../domain-index.js'
import { resolveBlueprintForKnowledge } from '../knowledge-io.js'
import { computeNewVersion } from './versions.js'
import type { SpecDocument } from '../../../index.js'
import type { ApplyChangeResult, ApplyContext } from './types.js'

/** One `knowledge_version` bump per touched model. */
export async function bumpVersions(ctx: ApplyContext): Promise<ApplyChangeResult | undefined> {
  const { recordRejection, loadedModels } = ctx

  // Bump knowledge_version in frontmatter of touched models ONLY
  for (const [, entry] of loadedModels) {
    if (entry.mutated && !entry.created) {
      // One bump per touched model: the requested level when a bump_version change
      // asked for one, the default patch otherwise. Never both.
      if (entry.bumpLevel) {
        const requested = computeNewVersion(entry.baseVersion, { bump: entry.bumpLevel })
        if (!requested) {
          return recordRejection([
            {
              path: entry.modelSlug,
              code: 'INVALID_VERSION',
              message: `INVALID_VERSION: cannot bump "${entry.baseVersion}" of model "${entry.modelSlug}" by ${entry.bumpLevel}`,
            },
          ])
        }
        entry.nextVersion = requested.version
      }
      entry.model.frontmatter.knowledge_version = entry.nextVersion
    }
  }
}

/** Schema validation of the touched models. */
export async function validateModels(ctx: ApplyContext): Promise<ApplyChangeResult | undefined> {
  const { rootDir, relChangesetPath, recordRejection, loadedModels } = ctx

  // Schema validation across touched models ONLY
  for (const [, entry] of loadedModels) {
    if (!entry.mutated) continue
    let template: SpecDocument | null = null
    let resolveInclude: (ref: { name: string; url: string }) => string | null = () => null
    try {
      const r = await resolveBlueprintForKnowledge(rootDir, entry.model)
      template = r.template
      resolveInclude = r.resolveInclude
    } catch (err) {
      return {
        success: false,
        changesetPath: relChangesetPath,
        status: 'rejected',
        models: {},
        appliedCount: 0,
        errors: [{ path: entry.modelSlug, message: `Failed to resolve blueprint: ${err}` }],
      }
    }

    const valRes = coreValidate(entry.model, template, null, resolveInclude)
    if (!valRes.valid) {
      return recordRejection(
        valRes.errors.map((e) => ({ ...e, code: 'VALIDATION_FAILED' })),
        undefined,
        valRes.warnings,
        false,
      )
    }
  }
}

/** Placement gate (design A9, A12). */
export async function checkPlacement(ctx: ApplyContext): Promise<ApplyChangeResult | undefined> {
  const { rootDir, recordRejection, loadedModels } = ctx

  // Placement gate (design A9, A12): an instance model this changeset touches must
  // sit where its concept's rule puts it, or the address it was just changed
  // through is already wrong. Compact models keep their behaviour unchanged.
  for (const [, entry] of loadedModels) {
    if (!entry.mutated || !entry.modelSlug.includes('/')) continue
    const parent = entry.model.frontmatter.parent_spec as
      { name?: string; url?: string } | undefined
    if (!parent?.name) continue
    const declarations = await loadDeclarations(rootDir, { name: parent.name, url: parent.url })
    if (!declarations) continue
    const elements: Array<{ concept: string; slug: string }> = []
    for (const [concept, nodes] of entry.model.elements) {
      for (const node of nodes) if (node.slug) elements.push({ concept, slug: node.slug })
    }
    // A moved instance is judged where it will live once Phase 2 renames it.
    const rel = relative(rootDir, entry.plannedPath ?? entry.filePath).replace(/\\/g, '/')
    const findings = fileLocalDiagnostics(
      { path: rel, frontmatter: entry.model.frontmatter, elements },
      declarations,
    ).filter((d) => d.severity === 'error')
    if (findings.length > 0) {
      return recordRejection(
        findings.map((d) => ({ path: rel, message: d.message, code: 'VALIDATION_FAILED' })),
        undefined,
        undefined,
        false,
      )
    }
  }
}
