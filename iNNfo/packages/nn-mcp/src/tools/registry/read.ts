/** Tools that only read the domaiNN: listing, specs, queries, lineage and scope resolution. */

import { resolve } from 'node:path'
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'
import { listKnowledge, readKnowledge } from '@cognnitive/nn-core/engine/list-read'
import {
  getSpec,
  getBlueprintFromUrl,
  getBlueprintFromModel,
  deriveNameFromUrl,
} from '@cognnitive/nn-core/engine/spec'
import { queryUnits } from '../query-units.js'
import {
  LineagePageError,
  LINEAGE_SECTIONS,
  MAX_LIMIT as LINEAGE_MAX_LIMIT,
  OVERVIEW_LIMIT as LINEAGE_OVERVIEW_LIMIT,
  SECTION_LIMIT as LINEAGE_SECTION_LIMIT,
  readLineageTool,
} from '../read-lineage.js'
import { explainEffective, resolveEffective } from '@cognnitive/nn-core/engine/resolve-effective'
import { envelope, envelopeList, envelopeVersion, isDomainRoot } from '@cognnitive/nn-core'
import { ROOT_DIR, textResult, errorResult } from './context.js'
import type { ToolEntry } from './context.js'

/**
 * `list_knowledge` answers with the root it read, and refuses to answer with a
 * bare empty list when that root cannot prove absence. A root without a
 * `domaiNN_NN.md` (or a domaiNN holding no model document) yields `[]` from the
 * scan, which reads as "this model does not exist" while the truth is "the
 * server is not looking at a domaiNN". Both cases are reported in the same
 * `{ ok: false, code, detail }` shape every other tool uses for a structured
 * failure, with `root` naming where the scan looked.
 */
async function handleListKnowledge(args: Record<string, unknown>): Promise<CallToolResult> {
  const root = resolve((args.domain as string) || ROOT_DIR)
  const collection =
    typeof args.collection === 'string' && args.collection.trim()
      ? args.collection.trim()
      : undefined
  const knowledge = await listKnowledge(root, collection ? { collection } : {})
  const list = envelopeList('innfo-list-knowledge', 'knowledge', knowledge)

  if (!isDomainRoot(root)) {
    return errorResult(
      JSON.stringify(
        {
          ...list,
          ok: false,
          code: 'NO_DOMAIN_ROOT',
          root,
          detail: `${root} holds no domaiNN_NN.md, so it is not a domaiNN and this empty listing proves nothing about any model; point the server at a domaiNN (or pass domain) before concluding a model is absent.`,
        },
        null,
        2,
      ),
    )
  }

  // An empty collection is a true answer when the domaiNN holds models; only an
  // empty domaiNN makes "no model documents" the finding.
  const unfiltered =
    collection !== undefined && knowledge.length === 0 ? await listKnowledge(root) : knowledge
  if (unfiltered.length === 0) {
    return errorResult(
      JSON.stringify(
        {
          ...list,
          ok: false,
          code: 'NO_MODELS',
          root,
          detail: `${root} holds a domaiNN_NN.md but no model document (level 3, resolvable parent_spec) was found under it, so this empty listing proves nothing about any model.`,
        },
        null,
        2,
      ),
    )
  }

  return textResult(JSON.stringify({ ...list, ok: true, root }, null, 2))
}

async function handleReadKnowledge(args: Record<string, unknown>): Promise<CallToolResult> {
  const id = args.id as string
  if (!id) return errorResult('Missing required argument: id')
  const root = (args.domain as string) || ROOT_DIR
  const doc = await readKnowledge(root, id, {
    concept: args.concept as string | undefined,
    element: args.element as string | undefined,
    max_lines: args.max_lines as number | undefined,
    override_reason: args.override_reason as string | undefined,
  })
  if (!doc) return errorResult(`Knowledge document not found: ${id}`)
  return textResult(JSON.stringify(envelope('innfo-read-knowledge', doc), null, 2))
}

async function handleGetSpec(args: Record<string, unknown>): Promise<CallToolResult> {
  const url = args.url as string | undefined
  const knowledgeId = args.knowledge_id as string
  if (!url && !knowledgeId) return errorResult('Provide either url or knowledge_id')
  const root = (args.domain as string) || ROOT_DIR
  const result = await getSpec(root, { url, modelId: knowledgeId })
  if (!result.spec)
    return errorResult('Spec could not be resolved from the provided url/knowledge_id')
  return textResult(JSON.stringify(envelope('innfo-get-spec', result), null, 2))
}

async function handleGetBlueprint(args: Record<string, unknown>): Promise<CallToolResult> {
  const url = args.url as string | undefined
  const knowledgeId = args.knowledge_id as string
  const name = args.name as string
  const root = (args.domain as string) || ROOT_DIR

  let blueprint = null
  if (url) {
    blueprint = await getBlueprintFromUrl(root, url, name ?? deriveNameFromUrl(url))
  } else if (knowledgeId) {
    blueprint = await getBlueprintFromModel(root, knowledgeId)
  } else {
    return errorResult('Provide either url or knowledge_id')
  }

  if (!blueprint)
    return errorResult('Blueprint could not be resolved from the provided url/knowledge_id')
  return textResult(JSON.stringify(envelope('innfo-get-blueprint', blueprint), null, 2))
}

async function handleQueryUnits(args: Record<string, unknown>): Promise<CallToolResult> {
  const root = (args.domain as string) || ROOT_DIR
  const result = await queryUnits(root, String(args.query ?? ''), {
    max_values_chars: args.max_values_chars as number | undefined,
  })
  return textResult(JSON.stringify(envelope('innfo-query-units', result), null, 2))
}

async function handleReadLineage(args: Record<string, unknown>): Promise<CallToolResult> {
  const root = (args.domain as string) || ROOT_DIR
  let result
  try {
    result = await readLineageTool(root, {
      focus: args.focus as string | undefined,
      scope: args.scope === 'all-time' ? 'all-time' : 'live',
      section: args.section,
      limit: args.limit,
      cursor: args.cursor,
    })
  } catch (err) {
    if (!(err instanceof LineagePageError)) throw err
    return errorResult(JSON.stringify({ ok: false, code: err.code, message: err.message }, null, 2))
  }
  // Major 2: the arrays are pages, no longer the whole view (see the envelope rule above).
  return textResult(
    JSON.stringify({ version: envelopeVersion('innfo-read-lineage', 2), ...result }, null, 2),
  )
}

// Both scope tools are bound to the server's domain root: they take no `domain`
// override, because the root is what PATH_OUTSIDE_SCOPE is measured against.
async function handleResolveEffective(args: Record<string, unknown>): Promise<CallToolResult> {
  const result = await resolveEffective(ROOT_DIR, args)
  const text = JSON.stringify(envelope('innfo-resolve-effective', result), null, 2)
  return result.ok ? textResult(text) : errorResult(text)
}

async function handleExplain(args: Record<string, unknown>): Promise<CallToolResult> {
  const result = await explainEffective(ROOT_DIR, args)
  const text = JSON.stringify(envelope('innfo-explain', result), null, 2)
  return result.ok ? textResult(text) : errorResult(text)
}

export const listKnowledgeEntry: ToolEntry = {
  definition: {
    name: 'list_knowledge',
    annotations: { readOnlyHint: true },
    description:
      "Scan the knowledge directory and list every iNNfo knowledge document with its id, path, version, blueprint and storage. Pass `collection` to list one concept's members instead (it spans distributed instances and compact copies; each item then carries its placement finding, if any). The result always states the resolved `root`; when that root holds no domaiNN_NN.md or no model document the call returns ok=false with code NO_DOMAIN_ROOT or NO_MODELS instead of a bare empty list, so an empty answer never silently reads as 'the model does not exist'",
    inputSchema: {
      type: 'object',
      properties: {
        domain: { type: 'string', description: 'Optional override domain directory to scan' },
        collection: {
          type: 'string',
          description:
            'Return the members of this concept\'s collection instead of every model (e.g. "Video")',
        },
      },
    },
  },
  handler: handleListKnowledge,
}

export const readKnowledgeEntry: ToolEntry = {
  definition: {
    name: 'read_knowledge',
    annotations: { readOnlyHint: true },
    description:
      "Parse and return an iNNfo knowledge document's full structure by its id. For surgical work prefer bounded slices: pass concept (+ element) with max_lines (default 150); slices over the cap truncate with truncated=true unless override_reason records a manual override",
    inputSchema: {
      type: 'object',
      properties: {
        id: {
          type: 'string',
          description:
            'Knowledge id (filename stem, `<name>_<blueprint>`, e.g. Ghostbusters_procedures)',
        },
        domain: {
          type: 'string',
          description: 'Optional domain root directory override',
        },
        concept: {
          type: 'string',
          description: 'Optional concept slice (e.g. Models); returns only that concept',
        },
        element: {
          type: 'string',
          description: 'Optional element slice within the concept',
        },
        max_lines: {
          type: 'number',
          description: 'Line cap for the returned slice (default 150)',
        },
        override_reason: {
          type: 'string',
          description: 'Recorded reason to bypass the line cap for wide context',
        },
      },
    },
  },
  handler: handleReadKnowledge,
}

export const getSpecEntry: ToolEntry = {
  definition: {
    name: 'get_spec',
    annotations: { readOnlyHint: true },
    description:
      'Resolve the iNNfo specification (level-1) from an explicit url or from a loaded knowledge document. Provide either url or knowledge_id — the URL is never taken from an internal constant',
    inputSchema: {
      type: 'object',
      properties: {
        url: {
          type: 'string',
          description: 'Explicit spec/blueprint URL to resolve the parent chain from',
        },
        knowledge_id: {
          type: 'string',
          description: 'Knowledge id whose frontmatter parent_spec.url seeds resolution',
        },
      },
    },
  },
  handler: handleGetSpec,
}

export const getBlueprintEntry: ToolEntry = {
  definition: {
    name: 'get_blueprint',
    annotations: { readOnlyHint: true },
    description:
      'Resolve an iNNfo blueprint (level-2) from an explicit url or from a loaded knowledge document. Provide either url or knowledge_id — blueprint names/URLs are never hardcoded',
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'Explicit blueprint URL to resolve from' },
        domain: { type: 'string', description: 'Optional domain root directory override' },
        knowledge_id: {
          type: 'string',
          description: 'Knowledge id whose parent_spec.url points to its blueprint',
        },
        name: {
          type: 'string',
          description: 'Optional chain-start name; derived from the url when omitted',
        },
      },
    },
  },
  handler: handleGetBlueprint,
}

export const queryUnitsEntry: ToolEntry = {
  definition: {
    name: 'query_units',
    annotations: { readOnlyHint: true },
    description:
      'Run a read-only content query over one workspace file and return matching knowledge-unit URIs: "path?filter=value[&filter...][&projection]". Filters use exact match (trimmed, case-insensitive); a trailing bare segment projects one column/field over the matches. Capped at 100 results with truncated=true. Pass max_values_chars to cap projected value characters for slice-only surgical reads. Never writes files.',
    inputSchema: {
      type: 'object',
      properties: {
        query: {
          type: 'string',
          description: 'Query string, e.g. "sources/import/m.csv?segmento=Enterprise&mrr_usd"',
        },
        domain: {
          type: 'string',
          description: 'Optional domain root directory override (default: server root)',
        },
        max_values_chars: {
          type: 'number',
          description: 'Optional cap on total projected value characters',
        },
      },
      required: ['query'],
    },
  },
  handler: handleQueryUnits,
}

export const readLineageEntry: ToolEntry = {
  definition: {
    name: 'read_lineage',
    annotations: { readOnlyHint: true },
    description:
      'Read-only computed lineage view of the domain: {sources, models, artifacts, changes, edges, diagnostics}. Inventory comes from the filesystem; edges come from the applied changes (evidence: cited file -> model/artifact, target: unit -> owner, produced: artifact -> changeset). `scope` selects live evidence (the last applied change of each unit, default) or all-time evidence; `focus` narrows every section to refs containing it. A non-regenerable artifact with no produce_artifact change is ARTIFACT_WITHOUT_RECORD. Paginated: without `section` it returns `totals` for every section, the first page of each (`limit`, default 25) and `next_cursor` per section (null when that page holds the rest). To read more, call again with `section` and the `next_cursor` of that section as `cursor` (`limit` default 200, max 1000) until `next_cursor` is null. A page also stops early at a byte budget, so it can hold fewer than `limit` items. Order is deterministic, so cursors are stable while the domain is unchanged. Never writes files.',
    inputSchema: {
      type: 'object',
      properties: {
        focus: {
          type: 'string',
          description: 'Optional substring filter applied to every section (case-insensitive)',
        },
        scope: {
          type: 'string',
          enum: ['live', 'all-time'],
          description: 'Evidence scope: live (default) or all-time',
        },
        section: {
          type: 'string',
          enum: [...LINEAGE_SECTIONS],
          description:
            'Optional: page through one section. Omitted, the overview returns totals and the first page of every section',
        },
        limit: {
          type: 'integer',
          minimum: 1,
          maximum: LINEAGE_MAX_LIMIT,
          description: `Optional items per page: default ${LINEAGE_OVERVIEW_LIMIT} per section in the overview, ${LINEAGE_SECTION_LIMIT} with a section; at most ${LINEAGE_MAX_LIMIT}`,
        },
        cursor: {
          type: 'string',
          description:
            "Optional: the previous page's next_cursor for the same section, passed unchanged (requires section)",
        },
        domain: {
          type: 'string',
          description: 'Optional domain root directory override (default: server root)',
        },
      },
    },
  },
  handler: handleReadLineage,
}

export const resolveEffectiveEntry: ToolEntry = {
  definition: {
    name: 'resolve_effective',
    annotations: { readOnlyHint: true },
    description:
      'Read-only: the effective value of a key at a document (or at one scope element of it), folded over the scope chain with a merge strategy, plus the trace that explains it. ' +
      'Strategies: override (nearest declaration wins), union (named entries accumulate, nearer shadows farther) and none (only the target node supplies the value; ancestors and the bluepriNNt floor are reported under notInherited, never inherited). ' +
      'The floor is the single document under the defaults/ folder of the bluepriNNt package named by the innermost scope document. Returns {present, value, winner, trace}, or a structured error (NO_DOMAIN_ROOT, PATH_OUTSIDE_SCOPE, UNSUPPORTED_STRATEGY, UNKNOWN_ELEMENT, ...). Never writes files.',
    inputSchema: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description:
            'Document or scope directory, domain-relative or absolute inside the server domain root',
        },
        key: { type: 'string', description: 'Field name to resolve, e.g. music_volume' },
        strategy: {
          type: 'string',
          enum: ['override', 'union', 'none'],
          description: 'Merge strategy for the key',
        },
        target: {
          type: 'object',
          description:
            'Optional scope element of the document (declared in its scope_elements): resolves from that element instead of from the document',
          properties: {
            concept: { type: 'string', description: 'Concept of the element, e.g. Scene' },
            slug: { type: 'string', description: 'Slug of the element, e.g. 02-noticia' },
          },
          required: ['concept', 'slug'],
        },
      },
      required: ['path', 'key', 'strategy'],
    },
  },
  handler: handleResolveEffective,
}

export const explainEntry: ToolEntry = {
  definition: {
    name: 'explain',
    annotations: { readOnlyHint: true },
    description:
      'Read-only: why a key resolves the way it does at a document (or at one scope element of it). Takes the same inputs as resolve_effective and returns the same trace, plus the chain of scopes it was computed over (node ids and kinds, outermost first) and the floor supplier. Never writes files.',
    inputSchema: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description:
            'Document or scope directory, domain-relative or absolute inside the server domain root',
        },
        key: { type: 'string', description: 'Field name to explain, e.g. music_volume' },
        strategy: {
          type: 'string',
          enum: ['override', 'union', 'none'],
          description: 'Merge strategy for the key',
        },
        target: {
          type: 'object',
          description: 'Optional scope element of the document (declared in its scope_elements)',
          properties: {
            concept: { type: 'string', description: 'Concept of the element, e.g. Scene' },
            slug: { type: 'string', description: 'Slug of the element, e.g. 02-noticia' },
          },
          required: ['concept', 'slug'],
        },
      },
      required: ['path', 'key', 'strategy'],
    },
  },
  handler: handleExplain,
}
