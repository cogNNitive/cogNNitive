/** The write-policy cascade: bluepriNNt schema, concept declaration and domaiNN scopes. */
import {
  resolveBlueprintSchema,
  findScopeChain,
  loadChain,
  resolveWritePolicy,
  writePolicyViolation,
  WRITE_POLICY_KEY,
} from '../../../index.js'
import { resolveBlueprintForKnowledge } from '../knowledge-io.js'
import type { ParsedKnowledge, BlueprintSchema } from '../../../index.js'
import type {
  ApplyChangeResult,
  ApplyContext,
  LoadedModelEntry,
  WriteScopes,
  WritePolicyRequest,
} from './types.js'

/**
 * No domaiNN root means nothing at Level 3 can restrict the policy; any other chain
 * failure fails closed, because a scope we cannot read might tighten it.
 */
export function writeScopesAt(filePath: string): WriteScopes {
  const found = findScopeChain(filePath)
  if (!found.ok) {
    if (found.code === 'NO_DOMAIN_ROOT') return { ok: true, scopes: [] }
    return { ok: false, detail: found.code }
  }
  const loaded = loadChain(found.chain)
  if (!loaded.ok) return { ok: false, detail: `${loaded.code}: ${loaded.path}` }
  return { ok: true, scopes: [...loaded.loaded.nodes] }
}

/** Whether a model names a bluepriNNt to resolve (a name and a url, as resolution needs). */
export const declaresBlueprint = (model: ParsedKnowledge): boolean => {
  const parent = model.frontmatter.parent_spec
  return Boolean(parent?.name && parent?.url)
}

/** Resolve (once per model) the bluepriNNt schema a model conforms to. */
export async function schemaFor(
  rootDir: string,
  entry: LoadedModelEntry,
): Promise<BlueprintSchema | undefined> {
  if (entry.schema === undefined) {
    try {
      const { template: schemaBlueprint, resolveInclude: schemaInclude } =
        await resolveBlueprintForKnowledge(rootDir, entry.model)
      entry.schema = schemaBlueprint
        ? resolveBlueprintSchema(schemaBlueprint.rawContent, schemaInclude).schema
        : null
      const blueprintFm = schemaBlueprint?.frontmatter as Record<string, unknown> | undefined
      entry.blueprintWritePolicy = blueprintFm?.[WRITE_POLICY_KEY]
      if (!schemaBlueprint && declaresBlueprint(entry.model))
        entry.blueprintUnresolved = 'the declared bluepriNNt did not resolve'
    } catch (err) {
      entry.schema = null
      // A declared bluepriNNt that does not resolve may restrict writes: fail closed.
      if (declaresBlueprint(entry.model))
        entry.blueprintUnresolved = err instanceof Error ? err.message : String(err)
    }
  }
  return entry.schema ?? undefined
}

/**
 * The domaiNN scope chain above a model, for the write-policy cascade (cached per
 * model). No domaiNN root means nothing at Level 3 can restrict the policy; any
 * other chain failure fails closed, because a scope we cannot read might tighten it.
 */
export function writeScopesFor(entry: LoadedModelEntry): WriteScopes {
  if (entry.writeScopes !== undefined) return { ok: true, scopes: entry.writeScopes }
  const result = writeScopesAt(entry.filePath)
  if (result.ok) entry.writeScopes = result.scopes
  return result
}

/**
 * Checks one change against the write policy of every concept it writes. An empty
 * concept list still applies the bluepriNNt and domaiNN levels. Returns the
 * rejection to send, or null when the change is allowed.
 */
export async function writePolicyRejection(
  ctx: ApplyContext,
  args: WritePolicyRequest,
): Promise<ApplyChangeResult | null> {
  const { recordRejection, rejectPhase1 } = ctx
  const { change, schema, scopes, modelSlug } = args
  if (args.blueprintUnresolved !== undefined) {
    return rejectPhase1(
      'WRITE_POLICY_UNRESOLVED',
      change.target,
      `change "${change.id}": the bluepriNNt of model "${modelSlug}" could not be resolved (${args.blueprintUnresolved}), so its write policy cannot be resolved`,
    )
  }
  if (!scopes.ok) {
    return rejectPhase1(
      'WRITE_POLICY_UNRESOLVED',
      change.target,
      `change "${change.id}": the domaiNN scope chain of model "${modelSlug}" could not be read (${scopes.detail}), so its write policy cannot be resolved`,
    )
  }
  const names = args.concepts.length > 0 ? [...new Set(args.concepts)] : ['']
  for (const conceptName of names) {
    const declared = conceptName
      ? schema?.concepts.find((c) => c.name.toLowerCase() === conceptName.toLowerCase())
      : undefined
    const effective = resolveWritePolicy({
      blueprint: args.blueprintPolicy,
      concept: declared?.writePolicy,
      scopes: scopes.scopes,
    })
    const violation = writePolicyViolation(
      effective.policy,
      change.op,
      declared?.name ?? (conceptName || modelSlug),
    )
    if (violation) {
      return recordRejection(
        [{ path: change.target, message: violation.message, code: violation.code }],
        change.id,
      )
    }
  }
  return null
}
