/**
 * nn-conntent/scripts/lib/repin.mjs
 *
 * `produce --repin`: move an episode's blueprint pin to the installed coNNtent
 * version through a `repin_blueprint` changeset. The engine never patches
 * frontmatter text here: a hand edit is not a change and leaves no record, which
 * is exactly what the changes blueprint forbids.
 *
 * The package pins the unversioned family name in `parent_spec.name`
 * (`coNNtent`): one blueprint resolves one asset tree, and a versioned sibling
 * makes the console's view discovery refuse the export (VIEWS_INVALID). The
 * version lives in `blueprint_version` only. `repin_blueprint` derives the new
 * `blueprint_version` from a versioned `to`, so landing on the family takes two
 * atomic repins: to the installed versioned name, then back to the family. Both
 * are `repin_blueprint`, carry one evidence, and the second keeps the version
 * the first wrote.
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { parseKnowledgeDocument } from './knowledge-model.mjs';
import { findBlueprintPackage } from './video-scope.mjs';
import { resolveWorkspace } from './video-guard.mjs';
import { readEpisode } from './episode.mjs';
import { installedBlueprintVersion, modelIdOf, resolveEpisodePath, ProduceStop } from './pipeline.mjs';
import { parseChangeset, writeProposedChangeset } from './nn-core.generated.cjs';

/** The unversioned blueprint family every coNNtent model names. */
export const REPIN_FAMILY = 'coNNtent';
/** The evidence every generated repin carries. */
export const REPIN_EVIDENCE = 'decision';

/**
 * The `repin_blueprint` changes that move an episode to the installed pin.
 * Empty when the document already carries the installed version and the family name.
 *
 * @param {{ modelId: string, parentSpec?: { name?: string }, blueprintVersion?: string,
 *   installedVersion: string, specUrl: string, family?: string, evidence?: string }} input
 * @returns {Array<Record<string, string>>}
 */
export function buildRepinChanges({
  modelId,
  parentSpec,
  blueprintVersion,
  installedVersion,
  specUrl,
  family = REPIN_FAMILY,
  evidence = REPIN_EVIDENCE,
}) {
  const current = String(parentSpec?.name ?? '').trim();
  const version = String(installedVersion ?? '').trim();
  const versioned = version ? `${family}_${version}` : family;
  const pin = String(blueprintVersion ?? '').trim();
  // A versioned name splits the console's view trees even when its version matches, so
  // the family is the only settled state.
  if (pin === version && current === family) return [];

  const from = current ? { from: current } : {};
  const changes = [];
  if (pin !== version) {
    // A versioned `to` is the only way the op moves `blueprint_version`; the URL stays
    // the installed spec, so the pin and the parent point at one place.
    changes.push({
      op: 'repin_blueprint',
      target: modelId,
      ...from,
      to: versioned,
      blueprint_url: specUrl,
      evidence,
    });
    changes.push({
      op: 'repin_blueprint',
      target: modelId,
      from: versioned,
      to: family,
      blueprint_url: specUrl,
      evidence,
      // The pair reads like it cancels itself. It does not: the op derives
      // `blueprint_version` from a versioned `to`, so the first hop writes the version and
      // this hop only returns the name to the family, keeping it. Say so where a reviewer
      // reads the change.
      notes:
        'Two atomic repins by design: the versioned hop writes blueprint_version; this hop returns ' +
        'parent_spec.name to the family and keeps that version (one blueprint, one console view tree).',
    });
  } else {
    // The pin is already right; only the versioned name has to return to the family.
    changes.push({
      op: 'repin_blueprint',
      target: modelId,
      ...from,
      to: family,
      blueprint_url: specUrl,
      evidence,
    });
  }
  return changes;
}

/** The installed package spec URL, the `blueprint_url` every repin carries. */
function installedSpecUrl(pkgDir) {
  const model = parseKnowledgeDocument(fs.readFileSync(path.join(pkgDir, 'spec_NN.md'), 'utf8'));
  const url = String(model.frontmatter?.spec_url ?? '').trim();
  if (!url) {
    throw new ProduceStop(
      'repin-no-spec-url',
      `The installed coNNtent blueprint (${pkgDir}) declares no spec_url, so a repin has no target URL.`,
    );
  }
  return url;
}

/**
 * Proposes the repin for one episode. `dryRun` renders the sealed changeset without
 * writing anything; otherwise it is written under `<domain>/changes/` and has to be
 * applied (`produce` applies pending human changesets, or the console does).
 *
 * @param {{ episodePath: string, dryRun?: boolean, packageDir?: string }} options
 * @returns {Promise<{ status: 'written'|'already-pinned', text?: string, file?: string, message: string }>}
 */
export async function repin({ episodePath, dryRun = false, packageDir = null }) {
  const scriptPath = resolveEpisodePath(episodePath);
  const episode = readEpisode(scriptPath);
  const pkgDir = packageDir || findBlueprintPackage();
  const installedVersion = installedBlueprintVersion(pkgDir);
  if (!installedVersion) {
    throw new ProduceStop(
      'repin-no-installed-version',
      `The installed coNNtent blueprint (${pkgDir}) declares no blueprint_version to move to.`,
    );
  }
  const specUrl = installedSpecUrl(pkgDir);
  const modelId = modelIdOf(scriptPath);
  const changes = buildRepinChanges({
    modelId,
    parentSpec: episode.parentSpec,
    blueprintVersion: episode.blueprintVersion,
    installedVersion,
    specUrl,
  });
  if (changes.length === 0) {
    return {
      status: 'already-pinned',
      message:
        `${path.basename(scriptPath)} already pins ${installedVersion} with ` +
        `parent_spec.name: ${REPIN_FAMILY}; nothing to repin.`,
    };
  }

  const title = `Move the blueprint pin to ${installedVersion}`;
  // The two-hop proposal is correct but reads as a no-op; name the design at the point the
  // reader meets it, not only in the source.
  const designNote =
    changes.length === 2
      ? 'Two atomic repins by design: the versioned hop writes blueprint_version; the family hop keeps it and ' +
        'returns parent_spec.name to coNNtent (one blueprint, one console view tree).'
      : null;
  if (dryRun) {
    // Render through the same writer the real proposal uses, in a throwaway root, so the
    // printed document is the sealed one (proposal_sha included) and the domain is untouched.
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'nn-repin-dry-'));
    try {
      const written = await writeProposedChangeset(tmp, {
        title,
        author: 'produce --repin',
        workspaceId: 'repin-dry-run',
        changes,
      });
      const text = fs.readFileSync(written.absolutePath, 'utf8');
      parseChangeset(text); // refuses a document the engine could not read
      return {
        status: 'written',
        text,
        message: ['Proposed changeset (not written; apply it to move the pin):', designNote]
          .filter(Boolean)
          .join('\n'),
      };
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  }

  const root = resolveWorkspace(path.dirname(scriptPath)).root;
  const written = await writeProposedChangeset(root, { title, changes });
  const relative = path.relative(root, written.absolutePath).split(path.sep).join('/');
  return {
    status: 'written',
    file: written.absolutePath,
    message:
      `Wrote ${relative}. Apply it (the console, or the next \`produce\`: pending human changesets are applied ` +
      `on entry) to move ${modelId} to ${installedVersion}. Nothing was written to the frontmatter.` +
      (designNote ? `\n${designNote}` : ''),
  };
}
