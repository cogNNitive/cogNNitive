/** Tools that create a domaiNN and keep its manifest. */

import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js'
import { syncDomainManifest } from '@cognnitive/nn-core/engine/workspace-sync'
import { initDomain } from '../init-domain.js'
import { envelope } from '@cognnitive/nn-core'
import { ROOT_DIR, assertDomainRootForWrite, textResult, errorResult } from './context.js'
import type { ToolEntry } from './context.js'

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

export const initDomainEntry: ToolEntry = {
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
}

export const syncDomainManifestEntry: ToolEntry = {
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
}
