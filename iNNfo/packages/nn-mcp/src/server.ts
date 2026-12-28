#!/usr/bin/env node

/**
 * nn-mcp — MCP server wrapping @cognnitive/nn-core.
 *
 * Exposes semantic iNNfo tools over stdio transport for consumption by
 * MCP clients such as OpenCode Desktop.
 *
 * Every tool is ONE entry in `TOOL_REGISTRY` (definition + handler). The
 * ListTools result, the call dispatcher, and the tool count all derive from
 * that table — adding a tool is a single edit, with no separate switch arm or
 * count to keep in sync (see the registry section below).
 *
 * Every tool result is a versioned machine envelope: the payload keys are
 * preserved at the top level alongside a `version` field of the form
 * `innfo-<tool>@<major>`. Consumers MUST check the version before parsing;
 * optional fields may be added within a major, breaking shape or meaning
 * changes require a new major (see packages/nn-core/src/envelope.ts).
 */

import { pathToFileURL, fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { openSync, readSync, closeSync, statSync } from 'node:fs'
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { ListToolsRequestSchema, CallToolRequestSchema } from '@modelcontextprotocol/sdk/types.js'
import type { ListToolsResult, CallToolResult, Tool } from '@modelcontextprotocol/sdk/types.js'

import { createBuildReloader, bannerVersionOf, staleBuildNotice } from './build-reload.js'
import { listKnowledge, readKnowledge } from '@cognnitive/nn-core/engine/list-read'
import {
  getSpec,
  getBlueprintFromUrl,
  getBlueprintFromModel,
  deriveNameFromUrl,
  listBlueprints,
  hydrateBlueprint,
  UninstalledBlueprintError,
  BlueprintHydrationRefusedError,
  listBlueprintProcedures,
  listBlueprintSkills,
  ModelIdError,
} from '@cognnitive/nn-core/engine/spec'
import { UnsafePathError } from '@cognnitive/nn-core/engine/path-guard'
import {
  validateKnowledge,
  validateKnowledgeUrl,
  validateBlueprint,
} from '@cognnitive/nn-core/engine/validate'
import { applyChange } from '@cognnitive/nn-core/engine/apply-change'
import { validateProcedure } from './tools/validate-procedure.js'
import { withdrawChangeset, supersedeChangeset } from './tools/changeset-lifecycle.js'
import { checkDomain } from './tools/check-workspace.js'
import { queryUnits } from './tools/query-units.js'
import { cognitivizeTool } from './tools/cognitivize.js'
import { resolveSources } from './tools/resolve-sources.js'
import { syncDomainManifest } from '@cognnitive/nn-core/engine/workspace-sync'
import {
  applyWithConsole,
  regenerateConsole,
  buildNextSteps,
} from '@cognnitive/nn-core/engine/console-regeneration'
import { proposeChangeset } from '@cognnitive/nn-core/engine/propose-changeset'
import { initDomain } from './tools/init-domain.js'
import {
  LineagePageError,
  LINEAGE_SECTIONS,
  MAX_LIMIT as LINEAGE_MAX_LIMIT,
  OVERVIEW_LIMIT as LINEAGE_OVERVIEW_LIMIT,
  SECTION_LIMIT as LINEAGE_SECTION_LIMIT,
  readLineageTool,
} from './tools/read-lineage.js'
import { explainEffective, resolveEffective } from '@cognnitive/nn-core/engine/resolve-effective'
import { procedureState } from './tools/procedure-state.js'
import { procedurePending } from './tools/procedure-pending.js'
import { procedureRecord, procedureStart } from './tools/procedure-record.js'
import { withRunConsole } from './tools/procedure-console.js'
import {
  noteSynchronousRegeneration,
  workerIsLive,
  settleRecordedFailure,
  refreshFailureWarning,
  requestConsoleRefresh,
} from './tools/console-refresh.js'
import { importConsole } from './tools/import-console.js'
import { renderTemplate } from './tools/render-template.js'
import { publishRender } from './tools/publish-render.js'
import {
  CHANGE_OPS,
  envelope,
  envelopeList,
  envelopeVersion,
  findDomainRoot,
  isDomainRoot,
} from '@cognnitive/nn-core'

/**
 * Resolves the domaiNN root: `INNFO_DOMAIN_DIR` wins, else the nearest
 * `domaiNN_NN.md` found by walking up from `cwd` (so `specs/` lands inside the
 * domaiNN even when the server starts from a subdirectory), else `cwd` itself.
 * `.git` is never consulted: a domaiNN does not need a repository.
 */
export function resolveRootDir(cwd: string, env: NodeJS.ProcessEnv): string {
  return env.INNFO_DOMAIN_DIR ?? findDomainRoot(cwd) ?? cwd
}

/** Root directory for knowledge scanning and `specs/` placement. */
export const ROOT_DIR: string = resolveRootDir(process.cwd(), process.env)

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
 * Every operation an agent may propose, read from the engine's own op set
 * (`CHANGE_OPS`) so a new operation cannot stay invisible in the tool description.
 * `review_gate` is the one exception: propose_changeset refuses it, because a verdict
 * is written by the console reviewer, never derived by an agent.
 */
/**
 * The rule every runner tool repeats: while a run is active, its replies carry the procedure,
 * run and step and a console link that opens that step.
 */
const RUN_BANNER_RULE =
  "The result carries banner (one line: ▶ <Procedure title> · run <run-id> · step <n>/<total> <Step name> · <status>, with the step part dropped once the run is closed) and console_url (a file:// link that opens the run at its current step in the domain console). While a run is active, show banner and console_url at the top of EVERY reply to the person, verbatim. When a result carries handoff_message, the turn is a person's: end your reply with handoff_message verbatim and do not paraphrase or trim it. procedure_start and procedure_record do not wait for the domain console: they ask a background worker to regenerate it after the write (bursts of calls coalesce into one regeneration) and return at once with console_regenerating: true, so console_url may open the previous state for a few seconds, or minutes on a domaiNN with large sources. procedure_state reports console_fresh (true once the console on disk covers the run's current seq); until then, tell the person the console is refreshing and to reload it. When the regeneration cannot start or fails, the result or the next procedure_state carries console_warning and the write still stands (call regenerate_console to retry)."

const PROPOSABLE_CHANGE_OPS = CHANGE_OPS.filter((op) => op !== 'review_gate')

type ToolHandler = (args: Record<string, unknown>) => Promise<CallToolResult>

interface ToolEntry {
  definition: Tool
  handler: ToolHandler
}

/**
 * Single source of truth for the MCP tool surface: each entry pairs a tool's
 * JSON definition with the handler that serves it. Adding/removing a tool is a
 * one-entry change — `toolDefinitions` and the dispatcher both
 * derive from this list.
 */
const TOOL_REGISTRY: ReadonlyArray<ToolEntry> = [
  {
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
  },
  {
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
  },
  {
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
  },
  {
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
  },
  {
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
  },
  {
    definition: {
      name: 'apply_change',
      annotations: { readOnlyHint: false, destructiveHint: true },
      description:
        'Apply an intent-level change or changeset to knowledge documents and re-validate. Supports two-phase execution (validate, then persist atomically) from changes/ documents or bare intent operations. ' +
        'Every operation that mutates a Level-3 kNNowledge model (including freeze_slugs and bump_version) is synthesized into a sealed, recorded changeset; only generate_index and the Level-2 bluepriNNt authoring operations (add_concept, add_field, bump_version on a bluepriNNt) write directly. ' +
        'After an applied or partially applied changeset the domain console is regenerated in the background: the apply does not wait for it. ' +
        'The result carries console_regenerating: true (or console_warning when it could not be scheduled or an earlier regeneration failed; call regenerate_console to retry) and next_steps: you MUST relay next_steps.notice to the user.',
      inputSchema: {
        type: 'object',
        properties: {
          changeset: {
            type: 'string',
            description:
              'Path to changeset document in changes/ (e.g. changes/ws_agent_changes_NN.md)',
          },
          id: { type: 'string', description: 'Knowledge id (for bare mutation calls)' },
          domain: {
            type: 'string',
            description: 'Optional domain root override (defaults to the server root).',
          },
          dry_run: {
            type: 'boolean',
            description:
              'With changeset: validate it exactly as an apply would (preconditions in running order, transitions, mutations, post-apply validation) and write nothing. The result has status "dry_run" on success.',
          },
          op: {
            type: 'string',
            description: 'Operation to perform (for bare mutation calls)',
            enum: [
              'add_concept',
              'add_field',
              'add_element',
              'update_field',
              'remove_element',
              'rename_concept',
              'rename_element',
              'move_model',
              'remove_model',
              'update_concept_field',
              'remove_matrix',
              'add_matrix',
              'generate_index',
              'bump_version',
              'freeze_slugs',
              'update_element_text',
            ],
          },
          args: {
            type: 'object',
            description:
              'Operation-specific arguments for bare mutation calls. For update_field: { conceptName, elementName, fieldName, value }. For add_element: { conceptName, elementName, slug?, to?, parent? } (to: the initial fields {field: value}, validated like set_fields; parent: the slug or name of the element the new one nests under). For update_concept_field: { conceptName, fieldName, value, from }. For remove_matrix: { matrixName }. For add_matrix: { matrixName, source, targetConcept } (source/targetConcept are the row/column axis concepts; columns/rows are retired, axis universe is derived from concept elements). For move_model: { to } (the new instance model id; the call id is the old one). For generate_index: { taxonomy? }. For bump_version: { bump: "major" | "minor" | "patch" } (default patch). freeze_slugs takes no args. add_concept and add_field are refused on a Level-3 model (SCHEMA_OP_ON_LEVEL3).',
          },
        },
      },
    },
    handler: handleApplyChange,
  },
  {
    definition: {
      name: 'regenerate_console',
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
      description:
        'Regenerate the domain console (or one model-scoped console); pass open: true to also open it in a browser tab. Idempotent: an up-to-date console is reported as unchanged. ' +
        'Also the retry path after an apply whose console regeneration failed. The result carries console and next_steps: you MUST relay next_steps.notice to the user. ' +
        'console.origin names the copy of the domaiNN the console on disk was exported from (root, worktree primary or linked, branch, head, dirty); an unchanged console reports the stamp it already holds.',
      inputSchema: {
        type: 'object',
        properties: {
          domain: {
            type: 'string',
            description: 'Optional domain root override (defaults to the server root).',
          },
          model: {
            type: 'string',
            description:
              'Optional model id: regenerate the console scoped to this model instead of the whole domain.',
          },
          open: {
            type: 'boolean',
            description: 'Open the regenerated console in a browser tab (default false).',
          },
        },
      },
    },
    handler: handleRegenerateConsole,
  },
  {
    definition: {
      name: 'propose_changeset',
      annotations: { readOnlyHint: false, destructiveHint: false },
      description:
        'Write a sealed changeset with status proposed under changes/ from a structured list of operations, then regenerate the domain console so the user can review it (pass open: true to also open it in a browser tab). It never applies the changeset. ' +
        'You derive the operations (' +
        PROPOSABLE_CHANGE_OPS.join(', ') +
        '); each one is specified by the changes bluepriNNt, which is the source of truth for its arguments and preconditions. The tool does not interpret conversations. ' +
        'Validation runs before any write: an unknown model, an add_model on an existing model, or an operation missing required keys returns errors and writes nothing. ' +
        'An add_model of a bluepriNNt that declares a distributed concept must name it with concept (the model is then the instance of that concept alone); without it the change is refused with MIXED_INSTANCE_MODEL or DISTRIBUTED_CONCEPT_IN_COMPACT_MODEL rather than writing a model that mixes distributed concepts. ' +
        'The result carries changeset, console and next_steps: you MUST relay next_steps.notice to the user. When the user replies OK, call apply_change with next_steps.approve.changeset.',
      inputSchema: {
        type: 'object',
        properties: {
          operations: {
            type: 'array',
            description:
              "Change objects using the changeset keys: op, target, from, to, concept, name, slug, notes, evidence, base_hash, author, codes, change_ids. There is no fields key: add_element carries its initial fields in to, an object {field: value} validated like set_fields, written with the element in the same change under its one evidence; to: {} adds an element with no field of its own (a container). A child element nests under its parent with target model@<parent>/<Concept> (parent slug or name), written ### NN <Concept>: inside the parent; a missing parent or an edge the bluepriNNt does not declare is refused. A proposal is dry-applied before it is written: an undeclared state transition, a mutation the engine refuses or a model that fails validation is refused and no changeset is left. A from is checked against the running state, so a later change may guard the value an earlier change of the same proposal writes. To change an existing element use one set_fields change (target model@element, to an object {field: value}, optional from with the expected current value of some of those fields, one evidence for all; all or nothing) for the fields that share one evidence, and one update_field change (target model@element&field) per field whose evidence differs. Clearing a field removes it: an update_field whose to is the empty string, or a set_fields entry whose value is the empty string, deletes that field line from the element (to: null is refused); this is how a banned field such as a legacy sources:: is repaired. update_element_text writes the element prose body (target model@element). add_model also takes blueprint_name, blueprint_url and optional knowledge_version; initial content is add_element changes that follow it and target the new id. When the bluepriNNt declares a distributed concept, add_model must name it with concept and address the model by its hierarchical id. move_model carries the old instance model id in target and the new one in to, and requires an update_field retargeting every referrer in the same proposal. move_source carries the previous source path in target and the new one in to, moves the file on apply and records the pair, so a citation that still spells the old path keeps resolving (check_domain names the documents that still carry it); a previous path with no file on disk fails and records nothing. remove_model carries the instance model id in target and nothing else, and requires an update_field that clears or retargets every referrer in the same proposal; it is refused for a compact model (REMOVE_REQUIRES_INSTANCE) and for one whose folder still holds another model (REMOVE_MODEL_HAS_DESCENDANTS). freeze_slugs and bump_version target a bare model id; bump_version carries its level (patch, minor or major) in to. accept_warnings targets a bare model id (open, archived, closed, or missing-file) with codes (non-empty array of provenance warning codes), notes (rationale), optional change_ids (scoping change-level codes), and evidence: decision. evidence is the change's provenance: one citation string, or the literal decision / unknown. There is no sources key.",
            items: { type: 'object' },
          },
          title: { type: 'string', description: 'Title of the changeset.' },
          author: {
            type: 'string',
            description:
              'Author recorded on the changeset (default: the NN_AUTHOR environment variable, else git user.name, else the OS user).',
          },
          atomic: {
            type: 'boolean',
            description:
              'All-or-nothing apply (default true). Set false to allow partial apply of non-conflicting operations.',
          },
          domain: {
            type: 'string',
            description: 'Optional domain root override (defaults to the server root).',
          },
          open: {
            type: 'boolean',
            description: 'Open the regenerated domain console in a browser tab (default false).',
          },
        },
        required: ['operations'],
      },
    },
    handler: handleProposeChangeset,
  },
  {
    definition: {
      name: 'init_domain',
      annotations: { readOnlyHint: false, destructiveHint: false },
      description:
        'Create an empty, conformant domaiNN container in a new directory: the canonical folders (kNNowledge/, sources/import/, sources/conversations/, conversations/, artifacts/, procedures/, staging/, changes/), a .gitattributes with * -text and a domaiNN_NN.md manifest listing no models. ' +
        'It hydrates the core bluepriNNts (domaiNN, changes, sources, sidecar, artifacts, procedures, runs, blank) from the global store into specs/bluepriNNts/, each with a domaiNN lock entry, so the domain resolves with no global store and no network. If one is not installed it refuses with BLUEPRINT_NOT_INSTALLED before writing anything and names the skills-manager.js install command. ' +
        'Refuses a directory that exists and is not empty. It is not a changeset; add models afterwards with an add_model changeset (propose_changeset) applied by apply_change. ' +
        'Migration recipe: init_domain for a NEW domain, import the old domain as a source (migrate-domain.js --import-as-source), derive add_model/add_element changes whose evidence cites it, propose_changeset, review, apply_change.',
      inputSchema: {
        type: 'object',
        properties: {
          dir: {
            type: 'string',
            description: 'Directory of the new domain (must not exist or be empty).',
          },
          name: { type: 'string', description: 'Display name of the domain (the manifest title).' },
          workspace_id: {
            type: 'string',
            description:
              'Optional workspace_id recorded in the manifest and used in changeset file names (defaults to the slug of name).',
          },
        },
        required: ['dir', 'name'],
      },
    },
    handler: handleInitDomain,
  },
  {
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
  },
  {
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
  },
  {
    definition: {
      name: 'list_blueprints',
      annotations: { readOnlyHint: true },
      description:
        'List all available Level 2 spec blueprints across local domain, global environment, and installed skills. The result always states the resolved `root`; when the listing is empty and that root holds no domaiNN_NN.md the call returns ok=false with code NO_DOMAIN_ROOT instead of a bare empty list, so an empty answer never silently reads as "there is no such blueprint"',
      inputSchema: {
        type: 'object',
        properties: {
          domain: { type: 'string', description: 'Optional domain root directory override' },
        },
      },
    },
    handler: handleListBlueprints,
  },
  {
    definition: {
      name: 'hydrate_blueprint',
      annotations: { readOnlyHint: false, destructiveHint: false },
      description:
        'Copy a Level 2 blueprint package already installed by the skills-manager (global or skill store) into the flat domaiNN folder specs/bluepriNNts/<name>/ (spec_NN.md at its top) and record it in the domaiNN lock specs/bluepriNNts/.blueprint-lock.json (version, tag, commit or archive digest, distribution URL, source, per-file digests). It also writes under specs/ the meta-spec chain the blueprint pins (iNNfo_V_x, defiNNition) that the domaiNN does not carry yet, keeping any it already carries; a pinned meta-spec this installation does not ship returns ANCESTOR_NOT_AVAILABLE and writes nothing. Hydrating the version already carried changes nothing; a newer installed version replaces the folder and the lock entry, unless the copy differs from its recorded digests (BLUEPRINT_LOCALLY_MODIFIED, listing the changed files). A folder with no lock entry is owned and returns NOT_INSTALLED_COPY. Never downloads: an uninstalled blueprint returns BLUEPRINT_NOT_INSTALLED with the exact skills-manager install command. A blueprint_name that is not one plain name (a path segment, `.` or `..`) or a target_dir outside the domain root returns UNSAFE_PATH and writes nothing.',
      inputSchema: {
        type: 'object',
        properties: {
          blueprint_name: {
            type: 'string',
            description: 'Name of blueprint to hydrate (e.g. business)',
          },
          domain: { type: 'string', description: 'Optional domain root directory override' },
          target_dir: {
            type: 'string',
            description: 'Optional target directory override (defaults to ./specs/bluepriNNts/)',
          },
        },
        required: ['blueprint_name'],
      },
    },
    handler: handleHydrateBlueprint,
  },
  {
    definition: {
      name: 'sync_domain_manifest',
      annotations: { readOnlyHint: false, idempotentHint: true },
      description:
        'Reconcile the domain manifest against the documents the domain is made of. The ## NN kNNowledge section is an inventory: additively appends new entries, archives entries whose file disappeared, and reactivates tool-owned entries whose file returned. The # NN Sources, # NN Procedures and # NN Artifacts sections are single pointers: appends a tool-owned path:: entry for a discovered catalog document, never adds a status:: field, never creates a section the manifest does not declare, and reports a pointer whose catalog document is missing as missing-target without editing it. Never touches hand-authored entries lacking the <!-- nn:auto --> ownership marker. Defaults to a dry run.',
      inputSchema: {
        type: 'object',
        properties: {
          domain: { type: 'string', description: 'Optional domain root directory override' },
          dry_run: {
            type: 'boolean',
            description: 'Report computed changes/diff without writing (defaults to true)',
          },
        },
      },
    },
    handler: handleSyncDomainManifest,
  },
  {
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
  },
  {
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
  },
  {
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
  },
  {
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
  },
  {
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
  },
  {
    definition: {
      name: 'list_blueprint_procedures',
      annotations: { readOnlyHint: true },
      description:
        'List all procedures defined in a blueprint and its transitively included blueprints up to depth 10. A procedure that loses a name clash is returned with status shadowed (shadowed_by names the winner), never dropped. ' +
        "Without path it answers for a bluepriNNt (blueprint_name, url or a model's parent spec), never for the procedures a domaiNN wrote itself: a domaiNN's own procedures (its procedures/*_procedures_NN.md files) are listed with path, for example path '.'. " +
        'With path (a document or scope directory) the listing is scope-aware: the procedures visible from that scope, selected and shadowed (model > nearest scope > ... > root procedures/ > the bluepriNNt package), each with its source, slots, fork record and warnings; a path outside any domaiNN returns NO_DOMAIN_ROOT with the directories searched. The scoped listing is bound to the server domain root: path cannot be combined with domain (INVALID_ARGUMENT), and path must be a non-empty string.',
      inputSchema: {
        type: 'object',
        properties: {
          path: {
            type: 'string',
            description:
              'Optional document or scope directory, domain-relative or absolute inside the domain root: scope-aware listing',
          },
          knowledge_path: { type: 'string', description: 'Optional knowledge file path or ID' },
          knowledge_id: { type: 'string', description: 'Optional knowledge ID' },
          blueprint_name: { type: 'string', description: 'Optional blueprint name' },
          version: { type: 'string', description: 'Optional blueprint version' },
          url: { type: 'string', description: 'Optional blueprint URL' },
          domain: { type: 'string', description: 'Optional domain root directory override' },
        },
      },
    },
    handler: handleListBlueprintProcedures,
  },
  {
    definition: {
      name: 'list_blueprint_skills',
      annotations: { readOnlyHint: true },
      description:
        'List all agent skills defined in a blueprint and its transitively included blueprints up to depth 10. Skills shipped inside a package under skills/<name>/SKILL.md are returned with embedded: true and a resolved absolute path.',
      inputSchema: {
        type: 'object',
        properties: {
          knowledge_path: { type: 'string', description: 'Optional knowledge file path or ID' },
          knowledge_id: { type: 'string', description: 'Optional knowledge ID' },
          blueprint_name: { type: 'string', description: 'Optional blueprint name' },
          version: { type: 'string', description: 'Optional blueprint version' },
          url: { type: 'string', description: 'Optional blueprint URL' },
          domain: { type: 'string', description: 'Optional domain root directory override' },
        },
      },
    },
    handler: handleListBlueprintSkills,
  },
  {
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
  },
  {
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
  },
  {
    definition: {
      name: 'procedure_start',
      annotations: { readOnlyHint: false, destructiveHint: false },
      description:
        'Start a run of a procedure. Resolves the procedure with the list_blueprint_procedures precedence (an id visible from path, a domain-relative *_procedures_NN.md path, or, when no id matches, the slug a call:: step names, read in the folder of the calling run document when caller is given and refused when several procedures carry it), applies slot defaults to params and refuses a missing required slot (MISSING_REQUIRED_SLOT) or an unknown procedure (PROCEDURE_NOT_FOUND), and refuses a procedure that declares no steps (PROCEDURE_NOT_IMPLEMENTED). A run always walks a whole procedure document. ' +
        'Creates the run as a runs instance model (runs/<run>/) with its header (procedure, def_rev pinned to the procedure knowledge_version, params) and its started event, in ONE changeset applied through apply_change. ' +
        'Other codes: INVALID_ARGUMENT for a malformed caller, CALLER_NOT_FOUND (the calling run or its Step Run row does not exist; nothing is written), DUPLICATE_CALLER (the caller step already has an open called run of this procedure; pass allow_duplicate_caller to override), RUN_EXISTS, RUNS_NOT_INSTALLED (the domaiNN does not carry specs/bluepriNNts/runs/spec_NN.md; install it with hydrate_blueprint blueprint_name=runs), LEGACY_EXECUTIONS_DOMAIN, LEGACY_WORK_STEP, INVALID_ARGUMENT, APPLY_FAILED. Returns the run id and its folded state. ' +
        RUN_BANNER_RULE,
      inputSchema: {
        type: 'object',
        properties: {
          procedure: {
            type: 'string',
            description: 'Procedure id (e.g. review) or domain-relative procedure document path',
          },
          params: { type: 'object', description: 'Run parameters: slot name -> value' },
          run: {
            type: 'string',
            description: 'Optional run id, a lowercase slug (default <procedure>-<UTC stamp>)',
          },
          actor: { type: 'string', description: 'Who starts the run (default agent)' },
          caller: {
            type: 'string',
            description:
              'Optional <run-id>@<step-slug>: the Step Run row of the run whose step called this procedure. Written to the new run header only; the calling run is never written. Refused with DUPLICATE_CALLER while that step already has an open called run of the same procedure.',
          },
          allow_duplicate_caller: {
            type: 'boolean',
            description:
              'Start the run even though the caller step already has an open called run of this procedure (default false: DUPLICATE_CALLER).',
          },
          path: {
            type: 'string',
            description:
              'Optional scope the procedure id is resolved from (default the domain root)',
          },
          domain: { type: 'string', description: 'Optional domain root override' },
        },
        required: ['procedure'],
      },
    },
    handler: handleProcedureStart,
  },
  {
    definition: {
      name: 'procedure_state',
      annotations: { readOnlyHint: true },
      description:
        'Read-only: the state of a procedure run, folded from its recorded events (nothing is stored). Returns the run header, the RunState (status, current step, path, steps, artifacts, stale, drift, crashed, canComplete), the graph diagnostics, what the current step needs (executor, decision question and command with slots substituted, input and output artifacts), the allowed next transitions with their guards, and the procedure_record actions allowed now. A step that declares call:: carries step.call ({ slug, procedure }: the called slug and the id procedure_start takes) and step.called_runs ([{ run, status }]: the runs started with this step as their caller, so a finished call is visible here). Completing a call step that has no completed called run succeeds and carries warnings [{ code: CALL_NOT_RUN, message }] in the procedure_record result. A call step that decided (it has outcome edges) and was completed with an outcome different from the one its completed called run decided for itself also succeeds and carries a warning DECISION_MISMATCH; the same fact stays readable as state.steps.<step>.decisionMismatch ({ stepOutcome, calledOutcome, calledRun }). A paused run carries state.pause ({ by, at, reason? }: who paused it, when and why; null otherwise). When every run a call step started was cancelled, step.call_hint says what to do next: start a new called run for the step (procedure_start with the same caller) and wait for it, or cancel the calling run. step.previous, when the step was entered from a completed step of the same run (absent on the first step and after a plain call step; a call step that also decided passes its outcome on), names what that step chose: { step, outcome (the outcome it reported, or the target taken on a branching step), fills ({ field: value } of its fills:: fields that hold a value), completed_by (human, agent or engine), completed_at (from the change log; procedure_state only), summary (one line: Previous step <slug>: <outcome>; filled <fields>) }. state.attempts lists every attempt of every step, oldest first, rebuilt from the change log of the run model: its number, the input revisions it consumed, its failure and its actor (procedure_record responses leave it empty). When a person chose what to do with a completed run (import_console records it), "handoff" carries the choice, who recorded it and when. ' +
        'The actions are exactly the ones procedure_record accepts: a drifted run advertises only rebase, input, pause or resume, cancel and finish, because drift refuses step and artifact facts until rebase. ' +
        'An active engine step is reported as crashed when its holder pid on this host is gone or outlived the longest step timeout, or, for another host, when claimed_at + timeout_ms + grace has passed. Never writes files. Codes: RUN_NOT_FOUND, PROCEDURE_NOT_FOUND, INVALID_ARGUMENT. ' +
        RUN_BANNER_RULE,
      inputSchema: {
        type: 'object',
        properties: {
          run: { type: 'string', description: 'Run id (the runs instance model id)' },
          domain: { type: 'string', description: 'Optional domain root override' },
        },
        required: ['run'],
      },
    },
    handler: handleProcedureState,
  },
  {
    definition: {
      name: 'procedure_record',
      annotations: { readOnlyHint: false, destructiveHint: false },
      description:
        'Record one fact of a procedure run as ONE changeset applied through apply_change (author_kind agent; engine for action run). Actions: start (step_started, attempt and frozen input revs computed), wait (value; only from a started step), complete (outcome; next is taken when one transition holds, else AMBIGUOUS_TRANSITION with the allowed transitions; a current step that is pending, failed or reopened is claimed first, with the same checks and claim facts as start, in the same changeset), fail (value), artifact (fact produced|validated|rejected, field = artifact slug, value, rev; only from a step that already started), input (field, value, rev), pause, resume, rebase (accept the current definition revision), cancel, finish (outcome completed, only when the walk can complete, or failed), and run (execute the engine step command with slots substituted, verify its file: artifacts by sha256, record the exit code). ' +
        'Every changeset guards the run header seq, so two callers that fold the same state cannot both apply: the second is refused with RUN_BUSY (also returned while another apply holds the domain write lock) and writes nothing. action=run claims the step before it spawns the command, so concurrent runs spawn it once; the claim names this server until the child exists, then the child pid. ' +
        'A Step Request a person recorded in the console (see procedure_pending) is consumed by giving its id as request instead of an action: the request names the action, step, outcome or value, and the same changeset that records the action marks it done. A complete request may carry requested_outputs, the same map as the outputs argument; outputs given together with a request are refused (INVALID_ARGUMENT), since the deliverable of a request is the one the person attached. A request made at an older base_seq whose step moved since is marked stale, and one the planner refuses is marked rejected with the reason; both marks are their own changeset and record nothing else. ' +
        'A complete may carry outputs, the private deliverables of the step: { "<artifact slug>": { "name"?: string, "text": string } }, as an object or its JSON text. Every slug must be a file output of the step being completed and every text a string of at most 256 KiB of UTF-8 (a binary output, base64 with binary: true, 1 MiB; INNFO_MAX_OUTPUT_BYTES and INNFO_MAX_BINARY_OUTPUT_BYTES in the server environment raise them), else INVALID_OUTPUT, whose detail tells the person how to go on, checked before anything is written. Each text is written to runs/<run>/outputs/<slug>/<name> (name reduced to a basename of A-Z a-z 0-9 . _ -, default <slug>.md) right before the commit and removed if it does not apply, and the same atomic changeset records the artifact validated with that path as value, its sha256 as rev and the step, so the MISSING_OUTPUT gate counts it. Nothing is written outside runs/<run>/ and changes/. ' +
        'Compact form (recommended): a run needs no separate start, artifact or finish call. complete claims a step that was not started; complete may carry artifacts, an array of { fact, field, value?, rev?, step? } planned exactly as action artifact (UNKNOWN_ARTIFACT, INVALID_ARGUMENT, STEP_NOT_STARTED and the rest refuse the whole call) and recorded before the completion so MISSING_OUTPUT sees them; and the last complete may carry finish (true or completed, or failed), which closes the run in the same changeset and refuses the whole call with CANNOT_COMPLETE or MISSING_OUTPUT when that completion does not leave the run closable. artifacts and finish travel only with a direct complete (INVALID_ARGUMENT with any other action or a request). A review run is then procedure_start, complete(draft, artifacts), complete(review, outcome), complete(publish, finish): four changesets. The separate start, artifact and finish calls keep working unchanged. ' +
        'A terminal event and close_model go in the same changeset. Refusals write nothing: INVALID_ACTION, INVALID_ARGUMENT, RUN_NOT_FOUND, REQUEST_NOT_FOUND, REQUEST_NOT_PENDING, REQUEST_STALE, RUN_BUSY, RUN_CLOSED, RUN_DRIFTED, RUN_PAUSED, NOT_PAUSED, NOT_DRIFTED, UNKNOWN_STEP, STEP_NOT_CURRENT, STEP_NOT_STARTED, STEP_ALREADY_STARTED, UNKNOWN_ARTIFACT, INVALID_TRANSITION, AMBIGUOUS_TRANSITION, CANNOT_COMPLETE, MISSING_OUTPUT, INVALID_OUTPUT, NOT_ENGINE_STEP; APPLY_FAILED reports an apply refusal. Returns what was recorded and the new state. ' +
        RUN_BANNER_RULE,
      inputSchema: {
        type: 'object',
        properties: {
          run: { type: 'string', description: 'Run id' },
          request: {
            type: 'string',
            description:
              'Id of a pending Step Request to consume (from procedure_pending); give it instead of action, never both',
          },
          action: {
            type: 'string',
            description: 'The fact to record; required unless request is given',
            enum: [
              'start',
              'run',
              'wait',
              'complete',
              'fail',
              'artifact',
              'input',
              'pause',
              'resume',
              'rebase',
              'cancel',
              'finish',
            ],
          },
          step: { type: 'string', description: 'Optional step slug; must be the current step' },
          outcome: {
            type: 'string',
            description: 'complete: the answer (a decision token); finish: completed or failed',
          },
          next: { type: 'string', description: 'complete: slug of the step taken' },
          fact: {
            type: 'string',
            enum: ['produced', 'validated', 'rejected'],
            description: 'artifact: which fact',
          },
          field: {
            type: 'string',
            description: 'artifact: artifact slug; input: field name or address',
          },
          value: {
            type: 'string',
            description:
              'wait: what it waits on; fail: reason; artifact/input: value; rebase: new revision',
          },
          rev: { type: 'string', description: 'artifact/input: revision of the value' },
          reason: {
            type: 'string',
            description:
              "pause: why the run is paused. Stored with the pause (who and when are the change log's) and shown by procedure_state in state.pause and in the RUN_PAUSED refusal",
          },
          outputs: {
            type: 'object',
            description:
              'complete: the step file outputs a person wrote, { "<artifact slug>": { "name"?: string, "text": string } } (its JSON text is accepted too); each text at most 256 KiB, kept private under runs/<run>/outputs/',
          },
          artifacts: {
            type: 'array',
            items: { type: 'object' },
            description:
              'complete: artifact facts recorded in the same changeset before the completion, each { fact: produced|validated|rejected, field: artifact slug, value?, rev?, step? } with the same checks as action artifact (its JSON text is accepted too)',
          },
          finish: {
            description:
              'complete: close the run in the same changeset; true or "completed" (only when this completion lets the walk complete, else CANNOT_COMPLETE and nothing is written) or "failed"',
            oneOf: [{ type: 'boolean' }, { type: 'string', enum: ['completed', 'failed'] }],
          },
          actor: {
            type: 'string',
            description: 'Who records the fact (default agent, or engine for run)',
          },
          timeout_ms: {
            type: 'number',
            description: 'run: command timeout (default 60000, clamped to 1000..300000)',
          },
          domain: { type: 'string', description: 'Optional domain root override' },
        },
        required: ['run'],
      },
    },
    handler: handleProcedureRecord,
  },
  {
    definition: {
      name: 'procedure_pending',
      annotations: { readOnlyHint: true },
      description:
        'Read-only: the queue of Step Request rows a person recorded in the console (runs spec, "Requests, not writes"). A request is intent, never state: it names an action (start, wait, complete or fail), the step, the run seq it was asked at (base_seq) and an optional outcome or value. Only procedure_record consumes one, and it marks it done, stale or rejected. Without a run id it lists every run of the domaiNN. Returns each request with its id, run, step, action, base_seq, status and reason, plus how many are still pending. Never writes files. Codes: INVALID_ARGUMENT, RUN_NOT_FOUND, LEGACY_EXECUTIONS_DOMAIN.',
      inputSchema: {
        type: 'object',
        properties: {
          run: {
            type: 'string',
            description: 'Optional run id; omitted lists every run in the domaiNN',
          },
          domain: { type: 'string', description: 'Optional domain root override' },
        },
      },
    },
    handler: handleProcedurePending,
  },
  {
    definition: {
      name: 'render_template',
      annotations: { readOnlyHint: false, destructiveHint: false },
      description:
        "Render the template a run names against the instance it was started on, write the bytes to the run's private output, and record the result as the Run Artifact the step declares, all in ONE changeset applied through apply_change, so a failed commit leaves no file behind. This is a step tip, not a shell: it never spawns a command, because an engine step would refuse a template path and a DOCX is binary. The step names the file output the render lands in. " +
        'Returns the run, step and artifact, the private path, the artifact rev, the context revision the render consumed, the byte count and the changeset path. The run must be open (RUN_CLOSED refuses a closed one). Codes: INVALID_ARGUMENT, RUN_NOT_FOUND, RUN_CLOSED, UNKNOWN_STEP, TEMPLATE_NOT_FOUND, APPLY_FAILED.',
      inputSchema: {
        type: 'object',
        properties: {
          run: { type: 'string', description: 'Run id (the runs instance model id)' },
          step: {
            type: 'string',
            description: 'Slug of the step that declares the rendered output',
          },
          domain: { type: 'string', description: 'Optional domain root override' },
        },
        required: ['run', 'step'],
      },
    },
    handler: handleRenderTemplate,
  },
  {
    definition: {
      name: 'publish_render',
      annotations: { readOnlyHint: false, destructiveHint: false },
      description:
        "Publish the render a CLOSED run had approved: copy the private file its review froze to the Artifact's `at` under the next `_V_x-y-z` name, and record it with a produce_artifact change whose evidence cites the run and the template. Approval alone copies nothing; publish is the explicit action. A closed run is the citable record: it freezes the instance address, the render sha256 and the approval, while the instance stays editable. " +
        'Returns the run, artifact, published path, version and changeset. The run must be closed first (RUN_OPEN refuses an open one). Codes: INVALID_ARGUMENT, RUN_NOT_FOUND, RUN_OPEN, ARTIFACT_NOT_FOUND, APPLY_FAILED.',
      inputSchema: {
        type: 'object',
        properties: {
          run: { type: 'string', description: 'Run id (the runs instance model id)' },
          path: {
            type: 'string',
            description: 'Optional private render to publish (default the one the review approved)',
          },
          bump: {
            type: 'string',
            enum: ['patch', 'minor', 'major'],
            description: 'Version bump for the published name (default patch)',
          },
          domain: { type: 'string', description: 'Optional domain root override' },
        },
        required: ['run'],
      },
    },
    handler: handlePublishRender,
  },
  {
    definition: {
      name: 'import_console',
      annotations: { readOnlyHint: false, destructiveHint: false },
      description:
        'Import a console HTML a person sent with the console "Send" action into this domaiNN. Sending writes the console file the person opened, in place, so the path the conversation already knows stays valid; without a path this reads the domaiNN\'s own domaiNN_console.html, and a console saved anywhere else (for example an e-mail attachment) still passes its path. ' +
        'Importing is repeatable: a Step Request the run already holds with the same content is reported as duplicate and not written again (a pending one that nobody consumed yet is consumed now), a name that exists with other content refuses the whole import with REQUEST_CONFLICT, and a run_start draft without a run id derives one from the draft, so the same saved file starts its run once (reported as already_started). Drafts of kind run_handoff ({ kind: "run_handoff", run, choice: "administrator" | "agent" }) are the final choice of the person for a COMPLETED run: with apply the choice is recorded once beside the run (runs/<run>/handoff.json, read back by procedure_state as handoff) and nothing is added to the models of the domaiNN; a run that is not completed or does not exist is refused alone (RUN_NOT_COMPLETED, RUN_NOT_FOUND), and a run already handed off differently refuses the whole import with HANDOFF_CONFLICT. ' +
        "Reads its nn-drafts slot and turns the drafts into the changeset the console runtime composes for one file (the bytes match the review dialog's change document) and writes it to changes/. " +
        'Without apply it writes only that changeset and reports the runs the person asked for (drafts of kind run_start: { kind: "run_start", procedure, params, run?, path? }). With apply it starts runs needed by their Step Requests first, applies the changeset through apply_change, and starts any other requested runs through procedure_start with the reviewer as actor. With consume it also consumes every Step Request the changeset added through procedure_record request=, reporting each as done, stale, rejected or failed. A complete request carrying requested_outputs (the deliverable a person wrote for a file output of the step) writes it privately to runs/<run>/outputs/<slug>/ and records it with the completion; a deliverable for a slug the step does not produce, a non-file output or a text over 256 KiB marks the request rejected with INVALID_OUTPUT. Duplicate detection compares requested_outputs too. The domain console is regenerated in the background once at the end, never awaited: the result carries console_regenerating: true while the worker is on it, and console_warning when an earlier background regeneration failed or none could be started. ' +
        "Instead of a file, changeset takes the pasted _changes_NN.md text of an agent prompt (NN Run Requests and Step Request additions are imported; any model change it carries is not applied and comes back as skipped_model_changes, to apply with the saved console file or apply_change; an op that is not a changeset op is INVALID_DRAFT; provenance unverified); it is read against the domaiNN's own console and is mutually exclusive with path. " +
        'The file must be a console of THIS domaiNN (its meta.domainId). Refusals write nothing: INVALID_ARGUMENT, CONSOLE_NOT_FOUND, NOT_A_CONSOLE, DOMAIN_MISMATCH, REVIEWER_REQUIRED (the file names no reviewer and no author was given), INVALID_DRAFT, REQUEST_CONFLICT, HANDOFF_CONFLICT, EXPORT_REFUSED, CHANGESET_EXISTS, CONSOLE_ASSETS_NOT_FOUND; APPLY_FAILED reports an apply refusal of the written changeset. Closing a run is never a request: ready_to_finish names each run the consumed requests brought to its end, for the agent to record procedure_record action=finish before its person can choose the handoff. Returns the changeset path, applied count, duplicates, requests consumed, runs started, handoffs, ready_to_finish and next_steps.',
      inputSchema: {
        type: 'object',
        properties: {
          path: {
            type: 'string',
            description:
              "The saved console HTML, absolute (anywhere on disk) or relative to the domain root. Omitted reads the domaiNN's own domaiNN_console.html, where a console saved in place writes.",
          },
          changeset: {
            type: 'string',
            description:
              'The pasted _changes_NN.md Markdown of a console agent prompt, instead of path (not both).',
          },
          author: {
            type: 'string',
            description:
              'Who signs the changes (default the reviewer the saved console names, or the pasted changeset author)',
          },
          apply: {
            type: 'boolean',
            description: 'Apply the changeset and start the requested runs (default false)',
          },
          consume: {
            type: 'boolean',
            description: 'With apply: consume the Step Requests it added (default false)',
          },
          domain: { type: 'string', description: 'Optional domain root override' },
        },
      },
    },
    handler: handleImportConsole,
  },
  {
    definition: {
      name: 'validate_procedure',
      annotations: { readOnlyHint: true },
      description:
        'Read-only: validate a Level-3 procedures document against both its procedures blueprint and the procedure engine graph (single Procedure header, nested Step steps, explicit slugs, transitions, cycles, start/terminal steps, and declared slots). Provide path, id, or content.',
      inputSchema: {
        type: 'object',
        properties: {
          path: {
            type: 'string',
            description: 'Domain-relative or absolute path inside domain root',
          },
          id: { type: 'string', description: 'Procedure knowledge id (reads from disk)' },
          content: { type: 'string', description: 'Raw procedure markdown content (inline)' },
          blueprint_url: {
            type: 'string',
            description: 'Optional explicit procedures blueprint URL',
          },
          domain: { type: 'string', description: 'Optional domain root directory override' },
        },
      },
    },
    handler: handleValidateProcedure,
  },
  {
    definition: {
      name: 'withdraw_changeset',
      annotations: { readOnlyHint: false, destructiveHint: false },
      description:
        'Transition a proposed or conflict changeset to status withdrawn without mutating any model. Refuses applied, partially_applied, rejected, withdrawn, or superseded changesets (CHANGESET_NOT_RETRACTABLE).',
      inputSchema: {
        type: 'object',
        properties: {
          changeset: { type: 'string', description: 'Changeset path relative to domain root' },
          reason: {
            type: 'string',
            description: 'Optional reason recorded in frontmatter.resolution',
          },
          domain: { type: 'string', description: 'Optional domain root directory override' },
          open: { type: 'boolean', description: 'Open regenerated domain console (default false)' },
        },
        required: ['changeset'],
      },
    },
    handler: handleWithdrawChangeset,
  },
  {
    definition: {
      name: 'supersede_changeset',
      annotations: { readOnlyHint: false, destructiveHint: false },
      description:
        'Transition a proposed or conflict changeset to status superseded pointing at a replacement changeset (`by` path, or a newly proposed replacement from `operations`) without mutating models. Refuses applied, partially_applied, rejected, withdrawn, or superseded changesets.',
      inputSchema: {
        type: 'object',
        properties: {
          changeset: {
            type: 'string',
            description: 'Existing changeset path relative to domain root',
          },
          by: {
            type: 'string',
            description: 'Existing replacement changeset path relative to domain root',
          },
          operations: {
            type: 'array',
            description: 'Optional replacement operations to propose cleanly before superseding',
            items: { type: 'object' },
          },
          title: {
            type: 'string',
            description: 'Title for new replacement proposal when passing operations',
          },
          author: {
            type: 'string',
            description: 'Author for new replacement proposal when passing operations',
          },
          atomic: {
            type: 'boolean',
            description: 'All-or-nothing apply for replacement proposal (default true)',
          },
          reason: {
            type: 'string',
            description: 'Optional reason recorded in frontmatter.resolution',
          },
          domain: { type: 'string', description: 'Optional domain root directory override' },
          open: { type: 'boolean', description: 'Open regenerated domain console (default false)' },
        },
        required: ['changeset'],
      },
    },
    handler: handleSupersedeChangeset,
  },
]

/** Tool definitions advertised by ListTools — derived from the registry. */
export const toolDefinitions: Tool[] = TOOL_REGISTRY.map((entry) => entry.definition)

/* ── Tool call dispatcher ────────────────────────────────────── */

const handlersByName = new Map<string, ToolHandler>(
  TOOL_REGISTRY.map((entry) => [entry.definition.name, entry.handler]),
)

/**
 * `resolveRootDir` falls back to `cwd` when it finds no domaiNN, so a server booted
 * in a directory that is not a domaiNN (the report saw `~/.agents/mcp`, and
 * `~/.agents` is a legitimate read source for bluepriNNts) would write into its own
 * working directory. Reads already refuse that root with `NO_DOMAIN_ROOT`; a write
 * refuses it here, before the handler runs, so nothing is created anywhere.
 *
 * `init_domain` is the one mutating tool that must run without a root: it creates one.
 */
/** A mutating call whose resolved root is not a domaiNN; carried to `dispatchTool`. */
class NoDomainRootError extends Error {
  readonly payload: Record<string, unknown>

  constructor(root: string, tool: string) {
    const domain =
      `${root} holds no domaiNN_NN.md, so it is not a domaiNN and a mutating tool ` +
      `never writes there. Point the server at a domaiNN (or pass domain) before "${tool}" writes.`
    super(`NO_DOMAIN_ROOT: ${domain}`)
    this.name = 'NoDomainRootError'
    this.payload = { ok: false, code: 'NO_DOMAIN_ROOT', root, tool, detail: domain }
  }
}

/** Throws when a mutating tool resolved a root that is not a domaiNN. */
export function assertDomainRootForWrite(tool: string, root: string): void {
  if (!isDomainRoot(root)) throw new NoDomainRootError(root, tool)
}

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

/* ── Handlers ────────────────────────────────────────────────── */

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

async function handleApplyChange(args: Record<string, unknown>): Promise<CallToolResult> {
  const changesetPath = args.changeset as string
  const id = args.id as string
  const op = args.op as string | undefined
  const opArgs = (args.args as Record<string, unknown>) || {}

  // changeset-review-gate: a verdict is a human console statement. An agent tool
  // never synthesizes one; a console-downloaded human changeset file still applies.
  if (!changesetPath && op === 'review_gate') {
    return verdictRefusedResult(
      'Pass the console changeset file with `changeset`; apply_change applies it after the human-origin check.',
    )
  }

  // freeze_slugs takes no args and bump_version defaults to patch: neither needs the key.
  const argsOptional = op === 'freeze_slugs' || op === 'bump_version'
  if (!changesetPath && (!id || !op || (!args.args && !argsOptional))) {
    return errorResult('Missing required arguments: id, op, args')
  }

  const root = (args.domain as string) || ROOT_DIR
  assertDomainRootForWrite('apply_change', root)

  if (changesetPath && args.dry_run === true) {
    const checked = await applyChange(root, changesetPath, undefined, undefined, { dryRun: true })
    return textResult(JSON.stringify(envelope('innfo-apply-change', { ...checked }), null, 2))
  }
  const run = () =>
    changesetPath ? applyChange(root, changesetPath) : applyChange(root, id!, op!, opArgs)
  // The console is regenerated by the background worker, never awaited: an apply answers as
  // soon as it has committed. A failure the worker recorded earlier rides on this result.
  const applied = await applyWithConsole(root, run, {
    requestRefresh: (dir) => requestConsoleRefresh(dir),
  })
  const payload: Record<string, unknown> = { ...applied }
  const earlier = refreshFailureWarning(root)
  if (earlier && payload.console_warning === undefined) {
    payload.console_warning = earlier
    // The regenerating notice alone would read as all clear: say the earlier failure too.
    const steps = payload.next_steps as { notice?: string } | undefined
    if (steps && typeof steps.notice === 'string') {
      const count = steps.notice.split('\n').length
      steps.notice = `${steps.notice}\n${count + 1}. ${earlier}`
    }
  }
  return textResult(JSON.stringify(envelope('innfo-apply-change', payload), null, 2))
}

async function handleProposeChangeset(args: Record<string, unknown>): Promise<CallToolResult> {
  // changeset-review-gate: propose_changeset never produces a verdict. The refusal
  // lives in the tool handler, not in the writer (the apply engine uses that writer).
  const operations = Array.isArray(args.operations) ? args.operations : []
  const hasVerdict = operations.some(
    (operation) =>
      typeof operation === 'object' &&
      operation !== null &&
      (operation as Record<string, unknown>).op === 'review_gate',
  )
  if (hasVerdict) {
    return verdictRefusedResult(
      'A review_gate is written by the console reviewer, not proposed by an agent.',
    )
  }
  const root = (args.domain as string) || ROOT_DIR
  assertDomainRootForWrite('propose_changeset', root)
  const open = args.open === undefined ? false : Boolean(args.open)
  const lockWasLive = workerIsLive(root)
  const result = await proposeChangeset(root, {
    operations: args.operations,
    title: typeof args.title === 'string' ? args.title : undefined,
    author: typeof args.author === 'string' ? args.author : undefined,
    atomic: typeof args.atomic === 'boolean' ? args.atomic : undefined,
    open,
  })
  settleRecordedFailure(root, (result as { console?: { status?: string } }).console?.status)
  noteSynchronousRegeneration(root, {}, lockWasLive)
  const warning = refreshFailureWarning(root)
  const text = JSON.stringify(
    envelope('innfo-propose-changeset', warning ? { ...result, console_warning: warning } : result),
    null,
    2,
  )
  return result.success ? textResult(text) : errorResult(text)
}

async function handleInitDomain(args: Record<string, unknown>): Promise<CallToolResult> {
  const dir = typeof args.dir === 'string' ? args.dir : ''
  const name = typeof args.name === 'string' ? args.name : ''
  if (!dir || !name) return errorResult('Missing required arguments: dir, name')
  // `init_domain` CREATES a domaiNN, so there is no domaiNN root to require: it is the
  // one mutating tool that must work in a directory no domaiNN resolves from.
  const workspaceId = typeof args.workspace_id === 'string' ? args.workspace_id : undefined
  const result = await initDomain(dir, name, workspaceId)
  const text = JSON.stringify(envelope('innfo-init-domain', result), null, 2)
  return result.success ? textResult(text) : errorResult(text)
}

async function handleRegenerateConsole(args: Record<string, unknown>): Promise<CallToolResult> {
  const root = (args.domain as string) || ROOT_DIR
  assertDomainRootForWrite('regenerate_console', root)
  const model = typeof args.model === 'string' && args.model !== '' ? args.model : undefined
  const open = args.open === undefined ? false : Boolean(args.open)
  const lockWasLive = workerIsLive(root)
  const outcome = await regenerateConsole(root, { scope: model ? { model } : 'domain', open })
  // Only a whole-domain regeneration says anything about domaiNN_console.html and the worker's
  // export of it; a model-scoped console is a different file.
  if (!model) {
    settleRecordedFailure(root, outcome.status)
    noteSynchronousRegeneration(root, {}, lockWasLive)
  }
  const warning = refreshFailureWarning(root)
  const payload = {
    success: outcome.status !== 'failed',
    console: outcome,
    ...(warning ? { console_warning: warning } : {}),
    next_steps: buildNextSteps('regenerate', { console: outcome }),
  }
  return textResult(JSON.stringify(envelope('innfo-regenerate-console', payload), null, 2))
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

async function handleListBlueprints(args: Record<string, unknown>): Promise<CallToolResult> {
  const root = resolve((args.domain as string) || ROOT_DIR)
  const blueprints = await listBlueprints(root)
  const list = envelopeList('innfo-list-blueprints', 'blueprints', blueprints)

  // The listing aggregates the domain, the global environment and the installed skills, so
  // an empty answer is meaningful only when the root is a domain; elsewhere it says nothing
  // about which blueprints exist and the caller must not read it as "there are none".
  if (blueprints.length === 0 && !isDomainRoot(root)) {
    return errorResult(
      JSON.stringify(
        {
          ...list,
          ok: false,
          code: 'NO_DOMAIN_ROOT',
          root,
          detail: `${root} holds no domaiNN_NN.md, so it is not a domaiNN and this empty listing proves nothing about any blueprint; point the server at a domaiNN (or pass domain) before concluding a blueprint is absent.`,
        },
        null,
        2,
      ),
    )
  }

  return textResult(JSON.stringify({ ...list, ok: true, root }, null, 2))
}

async function handleHydrateBlueprint(args: Record<string, unknown>): Promise<CallToolResult> {
  const blueprintName = args.blueprint_name as string
  if (!blueprintName) return errorResult('Missing required argument: blueprint_name')
  const root = (args.domain as string) || ROOT_DIR
  assertDomainRootForWrite('hydrate_blueprint', root)
  const targetDir = args.target_dir as string | undefined
  try {
    const result = await hydrateBlueprint(root, blueprintName, { targetDir })
    return textResult(JSON.stringify(envelope('innfo-hydrate-blueprint', result), null, 2))
  } catch (err) {
    if (err instanceof UninstalledBlueprintError) {
      return errorResult(
        JSON.stringify(
          envelope('innfo-hydrate-blueprint', {
            ok: false,
            code: err.code,
            blueprint: err.blueprint,
            installCommand: err.installCommand,
            message: err.message,
          }),
          null,
          2,
        ),
      )
    }
    if (err instanceof BlueprintHydrationRefusedError) {
      return errorResult(
        JSON.stringify(
          envelope('innfo-hydrate-blueprint', {
            ok: false,
            code: err.code,
            blueprint: err.blueprint,
            path: err.path,
            changed: err.changed,
            message: err.message,
          }),
          null,
          2,
        ),
      )
    }
    if (err instanceof UnsafePathError) {
      return errorResult(
        JSON.stringify(
          envelope('innfo-hydrate-blueprint', {
            ok: false,
            code: err.code,
            field: err.what,
            message: err.message,
          }),
          null,
          2,
        ),
      )
    }
    throw err
  }
}

async function handleSyncDomainManifest(args: Record<string, unknown>): Promise<CallToolResult> {
  const root = (args.domain as string) || ROOT_DIR
  // A dry run writes nothing, so it is the one mode a non-domaiNN root may inspect:
  // refusing it would hide the diagnosis that explains why the real sync must be refused.
  const dryRun = args.dry_run !== undefined ? Boolean(args.dry_run) : true
  if (!dryRun) assertDomainRootForWrite('sync_domain_manifest', root)
  const result = await syncDomainManifest(root, { dry_run: dryRun })
  const payload: Record<string, unknown> = { ...result }
  return textResult(JSON.stringify(envelope('innfo-sync-domain-manifest', payload), null, 2))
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

async function handleQueryUnits(args: Record<string, unknown>): Promise<CallToolResult> {
  const root = (args.domain as string) || ROOT_DIR
  const result = await queryUnits(root, String(args.query ?? ''), {
    max_values_chars: args.max_values_chars as number | undefined,
  })
  return textResult(JSON.stringify(envelope('innfo-query-units', result), null, 2))
}

async function handleCognitivize(args: Record<string, unknown>): Promise<CallToolResult> {
  const root = (args.domain as string) || ROOT_DIR
  const path = String(args.path ?? '')
  if (!path) return errorResult('Missing required argument: path')
  assertDomainRootForWrite('cognitivize', root)
  const result = await cognitivizeTool(root, path)
  const text = JSON.stringify(envelope('innfo-cognitivize', result), null, 2)
  return result.status === 'rejected' ? errorResult(text) : textResult(text)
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

async function handleListBlueprintProcedures(
  args: Record<string, unknown>,
): Promise<CallToolResult> {
  if (args.path !== undefined) {
    // The scoped listing is bound to the server's domain root, like resolve_effective and explain:
    // the root is what PATH_OUTSIDE_SCOPE is measured against, so a caller cannot choose another.
    const scoped = args.domain
      ? ({
          ok: false,
          code: 'INVALID_ARGUMENT',
          detail:
            'domain cannot be combined with path: the scoped listing is bound to the server domain root',
        } as const)
      : await listBlueprintProcedures(ROOT_DIR, { path: args.path as string })
    const text = JSON.stringify(envelope('innfo-list-blueprint-procedures', scoped), null, 2)
    return scoped.ok ? textResult(text) : errorResult(text)
  }
  const root = (args.domain as string) || ROOT_DIR
  const result = await listBlueprintProcedures(root, {
    model_path: args.knowledge_path as string,
    model_id: args.knowledge_id as string,
    blueprint_name: args.blueprint_name as string,
    version: args.version as string | undefined,
    url: args.url as string | undefined,
  })
  return textResult(JSON.stringify(envelope('innfo-list-blueprint-procedures', result), null, 2))
}

async function handleListBlueprintSkills(args: Record<string, unknown>): Promise<CallToolResult> {
  const root = (args.domain as string) || ROOT_DIR
  const result = await listBlueprintSkills(root, {
    model_path: args.knowledge_path as string,
    model_id: args.knowledge_id as string,
    blueprint_name: args.blueprint_name as string,
    version: args.version as string | undefined,
    url: args.url as string | undefined,
  })
  return textResult(JSON.stringify(envelope('innfo-list-blueprint-skills', result), null, 2))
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

// The procedure runner tools: one envelope each; a refusal is an isError result carrying its code.
async function runnerResult(
  kind: string,
  call: (root: string, args: Record<string, unknown>) => Promise<{ ok: boolean }>,
  args: Record<string, unknown>,
  /** Set for the writers of this family: a run or a handoff is written beside the domaiNN. */
  mutates = false,
): Promise<CallToolResult> {
  const root = (args.domain as string) || ROOT_DIR
  if (mutates) assertDomainRootForWrite(kind.replace('innfo-', ''), root)
  const result = await call(root, args)
  const text = JSON.stringify(envelope(kind, result as Record<string, unknown>), null, 2)
  return result.ok ? textResult(text) : errorResult(text)
}

function handleProcedureStart(args: Record<string, unknown>): Promise<CallToolResult> {
  return runnerResult(
    'innfo-procedure-start',
    async (root, a) => withRunConsole(root, await procedureStart(root, a)),
    args,
    true,
  )
}

function handleProcedureState(args: Record<string, unknown>): Promise<CallToolResult> {
  return runnerResult('innfo-procedure-state', procedureState, args)
}

function handleProcedureRecord(args: Record<string, unknown>): Promise<CallToolResult> {
  return runnerResult(
    'innfo-procedure-record',
    async (root, a) => withRunConsole(root, await procedureRecord(root, a)),
    args,
    true,
  )
}

function handleProcedurePending(args: Record<string, unknown>): Promise<CallToolResult> {
  return runnerResult('innfo-procedure-pending', procedurePending, args)
}

function handleRenderTemplate(args: Record<string, unknown>): Promise<CallToolResult> {
  return runnerResult('innfo-render-template', renderTemplate, args, true)
}

function handlePublishRender(args: Record<string, unknown>): Promise<CallToolResult> {
  return runnerResult('innfo-publish-render', publishRender, args, true)
}

function handleImportConsole(args: Record<string, unknown>): Promise<CallToolResult> {
  return runnerResult('innfo-import-console', (root, a) => importConsole(root, a), args, true)
}

async function handleValidateProcedure(args: Record<string, unknown>): Promise<CallToolResult> {
  const root = (args.domain as string) || ROOT_DIR
  const result = await validateProcedure(root, {
    id: typeof args.id === 'string' ? args.id : undefined,
    path: typeof args.path === 'string' ? args.path : undefined,
    content: typeof args.content === 'string' ? args.content : undefined,
    blueprint_url: typeof args.blueprint_url === 'string' ? args.blueprint_url : undefined,
  })
  const text = JSON.stringify(envelope('innfo-validate-procedure', { ...result }), null, 2)
  return result.ok ? textResult(text) : errorResult(text)
}

async function handleWithdrawChangeset(args: Record<string, unknown>): Promise<CallToolResult> {
  const root = (args.domain as string) || ROOT_DIR
  assertDomainRootForWrite('withdraw_changeset', root)
  const result = await withdrawChangeset(root, {
    changeset: typeof args.changeset === 'string' ? args.changeset : '',
    reason: typeof args.reason === 'string' ? args.reason : undefined,
    open: typeof args.open === 'boolean' ? args.open : undefined,
  })
  const text = JSON.stringify(envelope('innfo-withdraw-changeset', { ...result }), null, 2)
  return result.success ? textResult(text) : errorResult(text)
}

async function handleSupersedeChangeset(args: Record<string, unknown>): Promise<CallToolResult> {
  const root = (args.domain as string) || ROOT_DIR
  assertDomainRootForWrite('supersede_changeset', root)
  const result = await supersedeChangeset(root, {
    changeset: typeof args.changeset === 'string' ? args.changeset : '',
    by: typeof args.by === 'string' ? args.by : undefined,
    operations: args.operations,
    title: typeof args.title === 'string' ? args.title : undefined,
    author: typeof args.author === 'string' ? args.author : undefined,
    atomic: typeof args.atomic === 'boolean' ? args.atomic : undefined,
    reason: typeof args.reason === 'string' ? args.reason : undefined,
    open: typeof args.open === 'boolean' ? args.open : undefined,
  })
  const text = JSON.stringify(envelope('innfo-supersede-changeset', { ...result }), null, 2)
  return result.success ? textResult(text) : errorResult(text)
}

/* ── Response helpers ────────────────────────────────────────── */

function textResult(text: string): CallToolResult {
  return { content: [{ type: 'text', text }] }
}

function errorResult(text: string): CallToolResult {
  return { content: [{ type: 'text', text }], isError: true }
}

/** changeset-review-gate: the one refusal an agent-facing tool returns for a verdict. */
const GATE_VERDICT_REFUSED = 'GATE_VERDICT_REFUSED'

function verdictRefusedResult(detail: string): CallToolResult {
  return errorResult(
    JSON.stringify({
      ok: false,
      code: GATE_VERDICT_REFUSED,
      message: `${GATE_VERDICT_REFUSED}: a review_gate is a human verdict written by the console. ${detail}`,
    }),
  )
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
