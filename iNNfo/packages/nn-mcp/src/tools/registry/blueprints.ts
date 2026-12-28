/** Tools that list and hydrate bluepriNNts, their procedures and skills. */

import { resolve } from 'node:path'
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'
import {
  listBlueprints,
  hydrateBlueprint,
  UninstalledBlueprintError,
  BlueprintHydrationRefusedError,
  listBlueprintProcedures,
  listBlueprintSkills,
} from '@cognnitive/nn-core/engine/spec'
import { UnsafePathError } from '@cognnitive/nn-core/engine/path-guard'
import { envelope, envelopeList, isDomainRoot } from '@cognnitive/nn-core'
import { ROOT_DIR, assertDomainRootForWrite, textResult, errorResult } from './context.js'
import type { ToolEntry } from './context.js'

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

export const listBlueprintsEntry: ToolEntry = {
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
}

export const hydrateBlueprintEntry: ToolEntry = {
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
}

export const listBlueprintProceduresEntry: ToolEntry = {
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
}

export const listBlueprintSkillsEntry: ToolEntry = {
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
}
