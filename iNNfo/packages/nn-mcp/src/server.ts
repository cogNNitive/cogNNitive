#!/usr/bin/env node

/**
 * nn-mcp — MCP server wrapping @cognnitive/nn-core.
 *
 * Exposes semantic iNNfo tools over stdio transport for consumption by
 * MCP clients such as OpenCode Desktop.
 *
 * Every tool is ONE entry in `TOOL_REGISTRY` (definition + handler), declared in
 * its domain module under `tools/registry/`. The ListTools result, the call
 * dispatcher, and the tool count all derive from that table, with no separate
 * switch arm or count to keep in sync (see the registry section below).
 *
 * Every tool result is a versioned machine envelope: the payload keys are
 * preserved at the top level alongside a `version` field of the form
 * `innfo-<tool>@<major>`. Consumers MUST check the version before parsing;
 * optional fields may be added within a major, breaking shape or meaning
 * changes require a new major (see packages/nn-core/src/envelope.ts).
 */

import { pathToFileURL, fileURLToPath } from 'node:url'
import { openSync, readSync, closeSync, statSync } from 'node:fs'
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { ListToolsRequestSchema, CallToolRequestSchema } from '@modelcontextprotocol/sdk/types.js'
import type { ListToolsResult, CallToolResult, Tool } from '@modelcontextprotocol/sdk/types.js'

import { createBuildReloader, bannerVersionOf, staleBuildNotice } from './build-reload.js'
import { ModelIdError } from '@cognnitive/nn-core/engine/spec'
import {
  errorResult,
  NoDomainRootError,
  type ToolEntry,
  type ToolHandler,
} from './tools/registry/context.js'
import {
  listKnowledgeEntry,
  readKnowledgeEntry,
  getSpecEntry,
  getBlueprintEntry,
  queryUnitsEntry,
  readLineageEntry,
  resolveEffectiveEntry,
  explainEntry,
} from './tools/registry/read.js'
import {
  validateKnowledgeEntry,
  validateKnowledgeUrlEntry,
  validateBlueprintEntry,
  checkDomainEntry,
} from './tools/registry/validation.js'
import {
  applyChangeEntry,
  proposeChangesetEntry,
  withdrawChangesetEntry,
  supersedeChangesetEntry,
} from './tools/registry/changesets.js'
import { regenerateConsoleEntry, importConsoleEntry } from './tools/registry/console.js'
import { initDomainEntry, syncDomainManifestEntry } from './tools/registry/domain.js'
import {
  listBlueprintsEntry,
  hydrateBlueprintEntry,
  listBlueprintProceduresEntry,
  listBlueprintSkillsEntry,
} from './tools/registry/blueprints.js'
import { cognitivizeEntry, resolveSourcesEntry } from './tools/registry/sources.js'
import {
  procedureStartEntry,
  procedureStateEntry,
  procedureRecordEntry,
  procedurePendingEntry,
  validateProcedureEntry,
} from './tools/registry/procedures.js'
import {
  renderTemplateEntry,
  publishRenderEntry,
  recordArtifactEntry,
} from './tools/registry/templates.js'

export { resolveRootDir, ROOT_DIR, assertDomainRootForWrite } from './tools/registry/context.js'

// MCP server version: injected at build time by tsup via `define`, so the
// standalone bundle (bin/nn-mcp.bundle.js) stays self-contained when
// installed flat (e.g. ~/.agents/mcp/) — it never reads a sibling
// package.json at boot.
declare const __INNFO_MCP_VERSION__: string

/**
 * What every client is told at `initialize`, before it sees a single tool.
 *
 * nn-mcp writes to the caller's workspace on their behalf, so the honest thing
 * to send ahead of the tool list is who owns the consequences: the agent
 * proposes, a human reviews, and the data is the caller's to back up. The MCP
 * spec carries this as server `instructions`; per-tool hints (annotations)
 * describe one call and cannot state it.
 *
 * Kept short on purpose: it is context in the model's window on every session,
 * not a licence agreement. The legal disclaimer lives in LICENSE (MIT, "AS IS").
 */
export const serverOptions = {
  // listChanged: a process that switches to a newer installed build tells the client.
  capabilities: { tools: { listChanged: true } },
  instructions: [
    'nn-mcp reads and writes a cogNNitive domaiNN: plain Markdown knowledge documents under a workspace directory.',
    '',
    'Writes change the workspace on disk. A tool marked readOnlyHint never writes; any other tool may create,',
    'move or replace files. Nothing is deleted without an explicit changeset you propose and a human applies,',
    'but the workspace is yours to review and yours to back up.',
    '',
    'Review the diff before you apply it. Keep a copy of the workspace (a snapshot, or a commit) before a',
    'change you cannot undo, and keep the cogNNitive version that wrote it so the copy restores faithfully.',
    '',
    'This software is provided "AS IS", without warranty of any kind, under the MIT licence: the outcome of a',
    "change you approve is yours, not the authors'.",
  ].join('\n'),
} as const

export const server = new Server(
  {
    name: 'nn-mcp',
    version: typeof __INNFO_MCP_VERSION__ !== 'undefined' ? __INNFO_MCP_VERSION__ : '0.32.0',
  },
  serverOptions,
)

/* ── Tool registry ───────────────────────────────────────────── */

/**
 * Single source of truth for the MCP tool surface: each entry pairs a tool's
 * JSON definition with the handler that serves it. The entries live by domain in
 * `tools/registry/`; this list sets the order ListTools advertises. Adding a tool
 * is one entry in its domain module plus one line here.
 */
const TOOL_REGISTRY: ReadonlyArray<ToolEntry> = [
  listKnowledgeEntry,
  readKnowledgeEntry,
  getSpecEntry,
  getBlueprintEntry,
  validateKnowledgeEntry,
  applyChangeEntry,
  regenerateConsoleEntry,
  proposeChangesetEntry,
  initDomainEntry,
  validateKnowledgeUrlEntry,
  validateBlueprintEntry,
  listBlueprintsEntry,
  hydrateBlueprintEntry,
  syncDomainManifestEntry,
  checkDomainEntry,
  queryUnitsEntry,
  cognitivizeEntry,
  readLineageEntry,
  resolveSourcesEntry,
  listBlueprintProceduresEntry,
  listBlueprintSkillsEntry,
  resolveEffectiveEntry,
  explainEntry,
  procedureStartEntry,
  procedureStateEntry,
  procedureRecordEntry,
  procedurePendingEntry,
  renderTemplateEntry,
  publishRenderEntry,
  recordArtifactEntry,
  importConsoleEntry,
  validateProcedureEntry,
  withdrawChangesetEntry,
  supersedeChangesetEntry,
]

/** Tool definitions advertised by ListTools — derived from the registry. */
export const toolDefinitions: Tool[] = TOOL_REGISTRY.map((entry) => entry.definition)

/* ── Tool call dispatcher ────────────────────────────────────── */

const handlersByName = new Map<string, ToolHandler>(
  TOOL_REGISTRY.map((entry) => [entry.definition.name, entry.handler]),
)

/**
 * Distinguishes "no notice injected" from an injected `null`, which means
 * "this call carries nothing to say".
 */
const NO_NOTICE_INJECTED = Symbol('no-notice-injected')

export async function dispatchTool(
  name: string,
  args: Record<string, unknown>,
  staleNotice: string | null | typeof NO_NOTICE_INJECTED = NO_NOTICE_INJECTED,
): Promise<CallToolResult> {
  try {
    const handler = handlersByName.get(name)
    if (!handler) return errorResult(`Unknown tool: ${name}`)
    // A process serving an older build than the installed bundle refuses before the
    // handler runs: its answer (an empty procedures list, a missing feature) would read
    // as a product bug, and a write from old code is worse.
    const notice = staleNotice === NO_NOTICE_INJECTED ? currentStaleBuildNotice() : staleNotice
    if (notice) return restartRequiredResult(notice)
    return await handler(args)
  } catch (err) {
    if (err instanceof NoDomainRootError) {
      return errorResult(JSON.stringify(err.payload, null, 2))
    }
    if (err instanceof ModelIdError) {
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                ok: false,
                code: err.code,
                id: err.id,
                candidates: err.candidates,
                message: err.message,
              },
              null,
              2,
            ),
          },
        ],
        isError: true,
      }
    }
    return errorResult(String(err))
  }
}

/* ── Stale build notice ──────────────────────────────────────── */

/**
 * A package update replaces the bundle on disk while the process that is
 * serving it keeps the bytes it booted from. Every symptom of that mismatch
 * reads as a product bug ("the fix is not there", an empty `procedures: []`),
 * so every call compares the version baked into this process with the version
 * baked into the file it was loaded from and, when they differ, refuses with
 * RESTART_REQUIRED instead of answering from the old build.
 *
 * The file is the only usable source: the flat install
 * (`~/.agents/mcp/`) has no sibling `package.json` that tracks the bundle —
 * the one it ships declares `0.0.0` — so reading it would report every
 * install as stale.
 */

/** Running build version, injected by tsup `define`; absent when imported from source. */
const RUNNING_VERSION: string | null =
  typeof __INNFO_MCP_VERSION__ !== 'undefined' ? __INNFO_MCP_VERSION__ : null

export { bannerVersionOf, staleBuildNotice }

/** The build version this module was compiled as; `null` from source. */
export const BUILD_VERSION: string | null = RUNNING_VERSION

/** First 2 KB of the file this process runs from — enough for the banner, never the bundle. */
function readRunningFileHead(): string | null {
  try {
    const fd = openSync(fileURLToPath(import.meta.url), 'r')
    try {
      const head = Buffer.alloc(2048)
      const read = readSync(fd, head, 0, head.length, 0)
      return head.subarray(0, read).toString('utf8')
    } finally {
      closeSync(fd)
    }
  } catch {
    return null
  }
}

/**
 * Re-read on every call: the install that makes this process stale happens after it
 * started, and a 2 KB head read is cheap next to any tool.
 */
function currentStaleBuildNotice(): string | null {
  const head = readRunningFileHead()
  return head === null ? null : staleBuildNotice(RUNNING_VERSION, bannerVersionOf(head))
}

const buildReloader = createBuildReloader({
  runningVersion: RUNNING_VERSION,
  baseUrl: import.meta.url,
  readHead: readRunningFileHead,
  stat: () => {
    try {
      const s = statSync(fileURLToPath(import.meta.url))
      return { mtimeMs: s.mtimeMs, size: s.size }
    } catch {
      return null
    }
  },
  importBuild: (url) => import(/* @vite-ignore */ url),
  notifyToolsChanged: () => server.sendToolListChanged(),
})

const RESTART_REQUIRED = 'RESTART_REQUIRED'

function restartRequiredResult(notice: string): CallToolResult {
  return errorResult(
    JSON.stringify({
      ok: false,
      code: RESTART_REQUIRED,
      message: `${RESTART_REQUIRED}: ${notice}`,
    }),
  )
}

/* ── Handlers ────────────────────────────────────────────────── */

server.setRequestHandler(ListToolsRequestSchema, async (): Promise<ListToolsResult> => {
  const served = await buildReloader.resolve()
  return { tools: served.kind === 'delegate' ? served.build.toolDefinitions : toolDefinitions }
})

server.setRequestHandler(CallToolRequestSchema, async (request): Promise<CallToolResult> => {
  const { name, arguments: args } = request.params
  const input = (args ?? {}) as Record<string, unknown>
  const served = await buildReloader.resolve()
  // A newer installed build answers for itself; one that could not be loaded keeps the
  // RESTART_REQUIRED refusal rather than answering from the old build.
  if (served.kind === 'delegate') return served.build.dispatchTool(name, input, null)
  if (served.kind === 'stale') return dispatchTool(name, input, served.notice)
  return dispatchTool(name, input)
})

/* ── Start ──────────────────────────────────────────────────── */

/**
 * True when `metaUrl` is the entry file itself. A URL with a search or hash part is the
 * same file imported for delegation (`?v=<version>`), never the entry: it must not start
 * a second stdio server.
 */
export function isDirectRunOf(metaUrl: string, argv1: string | undefined): boolean {
  if (argv1 === undefined) return false
  const url = new URL(metaUrl)
  if (url.search !== '' || url.hash !== '') return false
  return url.href === pathToFileURL(argv1).href
}

async function main() {
  const transport = new StdioServerTransport()
  await server.connect(transport)
}

// Only auto-start the stdio transport when this file is run directly
// (e.g. `node dist/server.js`), never when imported by tests or other modules.
const isDirectRun = isDirectRunOf(import.meta.url, process.argv[1])

if (isDirectRun) {
  main().catch((err) => {
    console.error('Fatal error starting nn-mcp:', err)
    process.exit(1)
  })
}
