/** Tools that validate knowledge documents, bluepriNNts and the whole domaiNN. */

import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'
import {
  validateKnowledge,
  validateKnowledgeUrl,
  validateBlueprint,
} from '@cognnitive/nn-core/engine/validate'
import { checkDomain } from '../check-workspace.js'
import { envelope } from '@cognnitive/nn-core'
import { ROOT_DIR, textResult, errorResult } from './context.js'
import type { ToolEntry } from './context.js'

async function handleValidateKnowledge(args: Record<string, unknown>): Promise<CallToolResult> {
  const id = args.id as string
  const content = args.content as string | undefined
  const blueprintUrl = args.blueprint_url as string
  const domainScope = Boolean(args.scope_domain)
  if (!id && !content) return errorResult('Provide either id or content')
  const root = (args.domain as string) || ROOT_DIR
  const result = await validateKnowledge(root, id, content, blueprintUrl, domainScope, {
    baselinePath: args.baseline_path as string | undefined,
  })
  return textResult(JSON.stringify(envelope('innfo-validate-knowledge', result), null, 2))
}

async function handleValidateKnowledgeUrl(args: Record<string, unknown>): Promise<CallToolResult> {
  const knowledgeUrl = args.knowledge_url as string
  if (!knowledgeUrl) return errorResult('Missing required argument: knowledge_url')
  const blueprintUrl = args.blueprint_url as string
  const result = await validateKnowledgeUrl(ROOT_DIR, knowledgeUrl, blueprintUrl)
  return textResult(JSON.stringify(envelope('innfo-validate-knowledge-url', result), null, 2))
}

async function handleValidateBlueprint(args: Record<string, unknown>): Promise<CallToolResult> {
  const id = args.id as string
  const content = args.content as string | undefined
  const url = args.url as string | undefined
  if (!id && !content) return errorResult('Provide either id or content')
  const root = (args.domain as string) || ROOT_DIR
  const result = await validateBlueprint(root, id, content, url)
  return textResult(JSON.stringify(envelope('innfo-validate-blueprint', result), null, 2))
}

async function handleCheckDomain(args: Record<string, unknown>): Promise<CallToolResult> {
  const root = (args.domain as string) || ROOT_DIR
  const report = await checkDomain(root, {
    summaryOnly: Boolean(args.summary_only),
    offline: Boolean(args.offline),
    strict: Boolean(args.strict),
    ...(args.include_archived !== undefined
      ? { includeArchived: Boolean(args.include_archived) }
      : {}),
    fetchPublished: Boolean(args.fetch_published),
  })
  return textResult(JSON.stringify(envelope('innfo-check-domain', report), null, 2))
}

export const validateKnowledgeEntry: ToolEntry = {
  definition: {
    name: 'validate_knowledge',
    annotations: { readOnlyHint: true },
    description:
      'Validate an iNNfo knowledge document against its blueprint. Provide id (file on disk) or content (raw text). The blueprint is resolved from the knowledge parent_spec.url, or from an optional blueprint_url',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Knowledge id (reads from disk)' },
        content: { type: 'string', description: 'Raw knowledge content string (inline)' },
        domain: {
          type: 'string',
          description: 'Optional domain root directory override (used only with id mode)',
        },
        blueprint_url: {
          type: 'string',
          description:
            'Optional explicit blueprint URL when the knowledge document has no resolvable parent_spec.url',
        },
        baseline_path: {
          type: 'string',
          description:
            'Optional path to a versioned known-errors baseline (JSON): only NEW errors surface, known errors are suppressed and counted with a backlog link',
        },
        scope_domain: {
          type: 'boolean',
          description:
            'Optional domain-scope mode (default false = single-file behavior). When true, also runs cross-document reference validation across the whole domain.',
        },
      },
    },
  },
  handler: handleValidateKnowledge,
}

export const validateKnowledgeUrlEntry: ToolEntry = {
  definition: {
    name: 'validate_knowledge_url',
    annotations: { readOnlyHint: true },
    description:
      'Validate an iNNfo knowledge document fetched from a URL without writing to disk. Accepts a knowledge URL and optional blueprint_url. Returns validation results. Only http and https are fetched; a link-local or metadata host (URL_HOST_REFUSED), another scheme (URL_SCHEME_REFUSED), more than three redirects (URL_REDIRECTS) or a body over 5 MB (URL_TOO_LARGE) is reported as an error with that code, and the fetch times out after 15 s.',
    inputSchema: {
      type: 'object',
      properties: {
        knowledge_url: {
          type: 'string',
          description: 'URL pointing to the iNNfo knowledge content to validate',
        },
        blueprint_url: {
          type: 'string',
          description:
            'Optional explicit blueprint URL when the knowledge document has no resolvable parent_spec.url',
        },
      },
      required: ['knowledge_url'],
    },
  },
  handler: handleValidateKnowledgeUrl,
}

export const validateBlueprintEntry: ToolEntry = {
  definition: {
    name: 'validate_blueprint',
    annotations: { readOnlyHint: true },
    description:
      'Validate a Level 2 blueprint against its Level 1 parent spec with frontmatter level-2 auto-detection and parent resolution failure diagnostics',
    inputSchema: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Blueprint id (reads from disk)' },
        content: { type: 'string', description: 'Raw blueprint content string (inline)' },
        url: { type: 'string', description: 'Explicit parent spec URL override' },
        domain: { type: 'string', description: 'Optional domain root directory override' },
      },
    },
  },
  handler: handleValidateBlueprint,
}

export const checkDomainEntry: ToolEntry = {
  definition: {
    name: 'check_domain',
    annotations: { readOnlyHint: true },
    description:
      'Run one consolidated domain integrity pass over every Level-3 knowledge document: validate each against its blueprint and traceability, resolve each model blueprint package from the domaiNN only (a missing one is reported, never downloaded or written), report hydration state (hydration: BLUEPRINT_NOT_HYDRATED errors for blueprints models use that the domaiNN does not carry; BLUEPRINT_UPDATE_AVAILABLE information when the global store holds a newer version of a hydrated blueprint), classify each pinned blueprint version against the published catalog, check provenance (evidence warnings, drift between the applied changes and the files, and ARTIFACT_WITHOUT_RECORD; read-only), and return one report with a per-knowledge status and a domain aggregate. Non-blocking and informational - validation failures never fail the tool.',
    inputSchema: {
      type: 'object',
      properties: {
        domain: {
          type: 'string',
          description: 'Optional domain root directory override (default: server root)',
        },
        summary_only: {
          type: 'boolean',
          description:
            'Omit clean knowledge documents; return the aggregate plus failing/update-available documents only (capped at 25). Default false.',
        },
        offline: {
          type: 'boolean',
          description:
            'Skip all network: no catalog fetch, no hydration, no freshness. Default false.',
        },
        fetch_published: {
          type: 'boolean',
          description:
            "Opt in to reading each recorded unit's own `<origin>/versions.json`, so a classification can report a newer published version from the unit's origin rather than the catalog. Off by default: a routine pass makes no such call and never contacts a third-party domain. A failed read degrades to a note in degraded[] and keeps the catalog answer. Ignored when offline is true.",
        },
        strict: {
          type: 'boolean',
          description:
            'Strict provenance: rebuild each model from its add_model skeleton, replay its applied changes and compare the serialized bodies (whitespace and reordering count as drift). Default false (fold mode).',
        },
        include_archived: {
          type: 'boolean',
          description:
            'Include individual provenance diagnostics for archived (status:: archived) and closed (close_model) models instead of collapsing them into provenance.archived. Default false in fold mode; strict: true includes them unless include_archived is explicitly false.',
        },
      },
    },
  },
  handler: handleCheckDomain,
}
