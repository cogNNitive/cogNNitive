/** Tools over raw sources and citations. */

import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'
import { cognitivizeTool } from '../cognitivize.js'
import { resolveSources } from '../resolve-sources.js'
import { envelope, envelopeList } from '@cognnitive/nn-core'
import { ROOT_DIR, assertDomainRootForWrite, textResult, errorResult } from './context.js'
import type { ToolEntry } from './context.js'

async function handleCognitivize(args: Record<string, unknown>): Promise<CallToolResult> {
  const root = (args.domain as string) || ROOT_DIR
  const path = String(args.path ?? '')
  if (!path) return errorResult('Missing required argument: path')
  assertDomainRootForWrite('cognitivize', root)
  const result = await cognitivizeTool(root, path)
  const text = JSON.stringify(envelope('innfo-cognitivize', result), null, 2)
  return result.status === 'rejected' ? errorResult(text) : textResult(text)
}

async function handleResolveSources(args: Record<string, unknown>): Promise<CallToolResult> {
  const knowledgeId = args.knowledge_id as string
  const elementId = args.elementId as string
  if (!knowledgeId || !elementId)
    return errorResult('Missing required arguments: knowledge_id, elementId')
  const root = (args.domain as string) || ROOT_DIR
  const results = await resolveSources(root, {
    model: knowledgeId,
    elementId,
    fieldName: args.fieldName as string | undefined,
    target: args.target as string | undefined,
  })
  return textResult(
    JSON.stringify(envelopeList('innfo-resolve-sources', 'citations', results), null, 2),
  )
}

export const cognitivizeEntry: ToolEntry = {
  definition: {
    name: 'cognitivize',
    annotations: { readOnlyHint: false, destructiveHint: true },
    description:
      'Create or refresh the sidecar (`<file>_sidecar_NN.md`) of one raw file in place, so it can be cited. Markdown, CSV, and JSON files are handled directly; binary formats (PDF, DOCX, XLSX, images) are converted when the environment has converter adapters available. Paths outside the workspace, sidecars, and NN documents are rejected.',
    inputSchema: {
      type: 'object',
      properties: {
        path: {
          type: 'string',
          description: 'Domain-relative path of the raw file, e.g. "sources/import/notes.md"',
        },
        domain: {
          type: 'string',
          description: 'Optional domain root directory override (default: server root)',
        },
      },
      required: ['path'],
    },
  },
  handler: handleCognitivize,
}

export const resolveSourcesEntry: ToolEntry = {
  definition: {
    name: 'resolve_sources',
    annotations: { readOnlyHint: true },
    description:
      'Read-only: resolve an element\'s citation-typed field(s) to their underlying file, anchor, and content. Returns one entry per citation reference: {path, anchor, exists, field, origin, author?, excerpt?, sha256?, version?, error?}. `origin` classifies who produced the cited content ("agent" | "human" | "document"), resolved from the `author::` of the `## NN Change:` block the citation anchors to. Omit fieldName to resolve across every citation-typed field on the element (name-based sources/source plus any schema-declared type:: citation field). Never writes files.',
    inputSchema: {
      type: 'object',
      properties: {
        knowledge_id: { type: 'string', description: 'Knowledge id (filename stem)' },
        elementId: { type: 'string', description: 'Element name within the knowledge document' },
        fieldName: {
          type: 'string',
          description: 'Optional: restrict resolution to this single field',
        },
        target: {
          type: 'string',
          description:
            'Optional unit address (`model@element&field`, `model@element&#body`, `model@matrix&row&col`). Returns the evidence of the last applied change of that unit, each entry with its changeId; superseded evidence is never returned.',
        },
        domain: {
          type: 'string',
          description: 'Optional domain root directory override (default: server root)',
        },
      },
      required: ['elementId'],
    },
  },
  handler: handleResolveSources,
}
