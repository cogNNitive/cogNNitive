/**
 * scripts/lib/skills-commands/install-blueprint.js
 *
 * `install --blueprint` (catalog, file and URL forms) and its declared dependencies.
 */

const fs = require('fs')
const os = require('os')
const path = require('path')
const { extractTarball } = require('../atomic-fs.js')
const {
  installBlueprintFromFile,
  installBlueprintFromUrl,
  URL_INSTALL_NOTICE,
} = require('../blueprint-file-install.js')
const { resolveRef } = require('../github-client.js')
const {
  readBlueprintManifest,
  readLock,
  distributionUrlParts,
} = require('../blueprint-provenance.js')
const { loadChannels, resolveBlueprintInChannels } = require('../blueprint-channels.js')
const {
  declaredDependencies,
  planDependencyInstall,
  findDependencyCycle,
  satisfiesRange: satisfiesVersionRange,
} = require('../blueprint-dependencies.js')
const {
  assertBlueprintCompatibility,
  DEFAULT_SKILLS_DIR,
  DEFAULT_BLUEPRINTS_DIR,
  loadState,
  saveState,
  findRepoRoot,
  fetchRepoCommitTarball,
  readDependsOn,
  installEmbeddedSkills,
  installBlueprintAtCommit,
  consentOrAbort,
  DEFAULT_BLUEPRINT_REPO,
  DEFAULT_CATALOG_PATH,
  loadBlueprintCatalog,
  findCatalogEntry,
} = require('./shared.js')
const { projectSkillsToAgents } = require('./projection.js')

/**
 * The short pin a resolved channel entry is reported by, for a summary line.
 *
 * A commit-pinned entry names its commit; a digest-pinned one has no commit at all, so it names
 * the digest it was verified against. Assuming `commit` here is what threw `reading 'slice'`
 * on every digest-pinned hit (issue #1119).
 *
 * @param {{ commit?: string, digest?: string }} entry
 * @returns {string}
 */
function pinPrefix(entry) {
  const commit = typeof entry.commit === 'string' ? entry.commit : ''
  if (commit !== '') return commit.slice(0, 7)
  // `sha256:<hex>` — the hex is what identifies the bytes; the algorithm adds nothing to a label.
  const digest = typeof entry.digest === 'string' ? entry.digest.replace(/^sha256:/i, '') : ''
  return digest === '' ? 'unknown' : digest.slice(0, 7)
}

/**
 * Fetches + extracts a blueprint package once and summarizes what installing it
 * would bring (embedded skills, npm deps, CLI, env, binaries), for one consent
 * menu. Best-effort: returns null on failure so the caller falls back to the
 * catalog-derived menu.
 * @param {object} template
 * @returns {Promise<{ skills: string[], npmDeps: string[], cli: string[], env: string[], binaries: string[], dependencies: Array<{ name: string, version: string }> } | null>}
 */
async function describeBlueprintPackage(template) {
  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'actioNN-bp-menu-'))
  try {
    const tarball = await fetchRepoCommitTarball(template)
    const extractDir = path.join(tmpRoot, 'x')
    extractTarball(tarball, extractDir)
    const repoRoot = findRepoRoot(extractDir)
    const pkgDir = path.join(repoRoot, path.dirname(template.path))
    const out = { skills: [], npmDeps: [], cli: [], env: [], binaries: [], dependencies: [] }
    // The package's own declarations: the dependency resolver reads them before anything is
    // written, so a cycle or an out-of-range pin is refused while the disk is still untouched.
    try {
      out.dependencies = declaredDependencies(
        JSON.parse(fs.readFileSync(path.join(pkgDir, 'blueprint.json'), 'utf8')),
      )
    } catch (_) {
      // no readable blueprint.json: the install itself reports it
    }
    const skillsDir = path.join(pkgDir, 'skills')
    if (fs.existsSync(skillsDir)) {
      for (const entry of fs.readdirSync(skillsDir, { withFileTypes: true })) {
        if (!entry.isDirectory() || entry.name.startsWith('.')) continue
        const skillFile = path.join(skillsDir, entry.name, 'SKILL.md')
        if (!fs.existsSync(skillFile)) continue
        out.skills.push(entry.name)
        const dep = readDependsOn(fs.readFileSync(skillFile, 'utf8'))
        if (dep) {
          for (const c of dep.cli || []) if (c && c.name) out.cli.push(c.name)
          for (const e of dep.env || []) if (e && e.name) out.env.push(e.name)
          for (const b of dep.binaries || []) out.binaries.push(b)
          const pkgJsonPath = path.join(skillsDir, entry.name, 'package.json')
          if (fs.existsSync(pkgJsonPath)) {
            try {
              out.npmDeps.push(
                ...Object.keys(JSON.parse(fs.readFileSync(pkgJsonPath, 'utf8')).dependencies || {}),
              )
            } catch (_) {
              // ignore an unreadable package.json
            }
          }
        }
      }
    }
    return out
  } catch (_) {
    return null
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true })
  }
}

/**
 * The two steps every archive install shares with the catalog path, as hooks for the package
 * installer: the compatibility contract (`requires.engine`, `format_version`) runs after
 * verification and before the unit is placed, and the skills a package embeds are projected
 * after it is placed and before its provenance is recorded — the order
 * `installBlueprintAtCommit` keeps.
 *
 * @param {{ skillsDir?: string, stateFile: string }} args
 */
function packageInstallHooks(args) {
  const skillsDir = args.skillsDir || DEFAULT_SKILLS_DIR
  const state = loadState(args.stateFile)
  return {
    state,
    skillsDir,
    /** @param {string} name @param {string} dir */
    checkCompatible: (name, dir) => assertBlueprintCompatibility(name, dir),
    /** @param {string} name @param {string} dir */
    afterPlace: (name, dir) => ({
      projected: installEmbeddedSkills(dir, skillsDir, { name, commit: null }, state),
    }),
  }
}

/**
 * Registers projected skills with the agents and persists state, as the catalog path does.
 * @param {{ agent?: string, scope?: string, stateFile: string }} args
 * @param {ReturnType<typeof packageInstallHooks>} hooks
 * @param {string[]} projected
 * @returns {string} the summary suffix for the install line
 */
function finishPackageInstall(args, hooks, projected) {
  if (!projected || projected.length === 0) return ''
  projectSkillsToAgents({
    canonicalSkillsDir: hooks.skillsDir,
    targetAgent: args.agent,
    scope: args.scope,
    state: hooks.state,
    skillNames: projected,
  })
  saveState(args.stateFile, hooks.state)
  return ` and projected ${projected.length} skill(s): ${projected.join(', ')}`
}

/**
 * Installs one blueprint package delivered as a local archive.
 *
 * This is the offline door: a package that arrived by e-mail, in a repository, or behind a
 * paywall has no distribution_url, so nothing can check it for updates. The label says that
 * instead of pretending the package is simply up to date.
 *
 * @param {{ blueprintFile: string, blueprintsDir?: string, skillsDir?: string, stateFile: string, replace?: boolean, agent?: string, scope?: string }} args
 */
async function cmdInstallBlueprintFile(args) {
  const file = args.blueprintFile
  if (!file) throw new Error('install --blueprint-file requires a path to an archive')
  const blueprintsDir = args.blueprintsDir || DEFAULT_BLUEPRINTS_DIR
  const hooks = packageInstallHooks(args)
  const result = await installBlueprintFromFile({
    file,
    blueprintsDir,
    replace: args.replace === true,
    checkCompatible: hooks.checkCompatible,
    afterPlace: hooks.afterPlace,
  })
  if (!result.ok) {
    throw new Error(result.code + ': ' + result.detail)
  }
  const projectedLine = finishPackageInstall(args, hooks, result.projected)
  console.log(
    '  installed blueprint ' +
      result.name +
      ' ' +
      result.version +
      ' from file (' +
      result.files +
      ' file(s) verified)' +
      projectedLine,
  )
  console.log('  status: installed from file, no update source')
  return result
}

/**
 * Installs one blueprint package fetched from a URL (T6).
 *
 * The maintainer's own case: an agent reads someone's landing page, resolves the package
 * address it publishes, and installs it. Everything the file path promises still holds —
 * the archive is verified against its `digest` and `contents[]` before any write, naming the
 * file that failed. What a URL adds is honesty: it is printed that the package is not ours, and
 * `status` says so too.
 *
 * Verification by commit is deliberately not part of this: it belongs to the curated
 * catalog, and a loose URL is "at your own risk", never "verified" (S18).
 *
 * @param {{ blueprintUrl: string, blueprintsDir?: string, skillsDir?: string, stateFile: string, replace?: boolean, agent?: string, scope?: string }} args
 */
async function cmdInstallBlueprintUrl(args) {
  const url = args.blueprintUrl
  if (!url) throw new Error('install --blueprint-url requires an http(s) URL to an archive')
  const blueprintsDir = args.blueprintsDir || DEFAULT_BLUEPRINTS_DIR
  const hooks = packageInstallHooks(args)
  const result = await installBlueprintFromUrl({
    url,
    blueprintsDir,
    replace: args.replace === true,
    checkCompatible: hooks.checkCompatible,
    afterPlace: hooks.afterPlace,
  })
  if (result.ok !== true) {
    throw new Error(result.code + ': ' + result.detail)
  }
  const projectedLine = finishPackageInstall(args, hooks, result.projected)
  console.log(
    '  installed blueprint ' +
      result.name +
      ' ' +
      result.version +
      ' from ' +
      url +
      ' (' +
      result.files +
      ' file(s) verified)' +
      projectedLine,
  )
  console.log('  warning: ' + URL_INSTALL_NOTICE)
  console.log(
    '  status: installed from URL, unofficial; update re-fetches ' +
      url +
      ' and compares its digest',
  )
  await installDeclaredDependencies({ ...args, name: result.name })
  return result
}

/**
 * One dependency the resolver decided to install.
 * @typedef {{ name: string, range: string, requiredBy: string, status: 'missing' | 'unsatisfied', installedVersion?: string | null, peeked: boolean }} DependencyNode
 * @typedef {{ root: string, declared: Map<string, Array<{ name: string, version: string }>>, nodes: Map<string, DependencyNode>, order: string[] }} DependencyGraph
 */

/**
 * Wraps a failure with what is already on disk, so a half-finished install is never silent.
 * @param {any} err
 * @param {string[]} written
 */
function dependencyFailure(err, written) {
  const message = err && err.message ? err.message : String(err)
  return new Error(
    written.length > 0 ? `${message}; already installed: ${written.join(', ')}` : message,
  )
}

/** @param {DependencyGraph} graph */
function assertNoDependencyCycle(graph) {
  const cycle = findDependencyCycle(graph.root, (name) => graph.declared.get(name) || [])
  if (cycle) throw new Error(`dependency cycle: ${cycle.join(' -> ')}`)
}

/**
 * Walks the declarations of `fromName` and adds every dependency that must be installed to the
 * graph. Reads only: the lock, the catalog or channels, and the archive's own `blueprint.json`.
 * Nothing is written, so a cycle or an unsatisfiable range fails here with the disk untouched.
 *
 * A unit published as a digest-pinned archive has no manifest to read before it is installed; its
 * own declarations (`peeked: false`) are resolved by the installer right after it lands.
 *
 * @param {any} args
 * @param {DependencyGraph} graph
 * @param {string} fromName
 * @param {{ blueprints: Record<string, any> }} lock
 */
async function expandDependencyGraph(args, graph, fromName, lock) {
  const declared = graph.declared.get(fromName) || []
  const plan = planDependencyInstall({ manifest: { dependencies: declared }, lock })
  for (const step of plan.steps) {
    if (step.status === 'present' || graph.nodes.has(step.name) || step.name === graph.root)
      continue
    if (step.status === 'unsatisfied' && args.force !== true) {
      throw new Error(
        `dependency '${step.name}' is installed at ${step.installedVersion}, which does not ` +
          `satisfy ${step.version}; pass --force to replace it`,
      )
    }
    const resolved = await resolveBlueprintPlan(args, step.name)
    const pinned = resolved.plan.template.version
    if (!satisfiesVersionRange(pinned, step.version)) {
      throw new Error(
        `dependency '${step.name}' resolves to ${pinned}, which does not satisfy ` +
          `${step.version} declared by '${fromName}'`,
      )
    }
    /** @type {DependencyNode} */
    const node = {
      name: step.name,
      range: step.version,
      requiredBy: fromName,
      status: step.status === 'unsatisfied' ? 'unsatisfied' : 'missing',
      installedVersion: step.installedVersion,
      peeked: false,
    }
    graph.nodes.set(step.name, node)
    graph.order.push(step.name)
    const summary = resolved.digestPinned
      ? null
      : await describeBlueprintPackage(resolved.plan.template)
    if (summary) {
      node.peeked = true
      graph.declared.set(step.name, summary.dependencies)
      assertNoDependencyCycle(graph)
      await expandDependencyGraph(args, graph, step.name, lock)
    }
  }
}

/**
 * Resolves the full set of units a package needs, before the first write.
 *
 * @param {any} args
 * @param {string} rootName
 * @param {Array<{ name: string, version: string }>} rootDeclared
 * @param {{ blueprints: Record<string, any> }} lock
 * @returns {Promise<DependencyGraph>}
 */
async function resolveDependencyGraph(args, rootName, rootDeclared, lock) {
  /** @type {DependencyGraph} */
  const graph = {
    root: rootName,
    declared: new Map([[rootName, rootDeclared]]),
    nodes: new Map(),
    order: [],
  }
  assertNoDependencyCycle(graph)
  await expandDependencyGraph(args, graph, rootName, lock)
  return graph
}

/**
 * Installs a resolved graph, the single place that owns dependency recursion. Every install is
 * a plain one (`skipDependencies`), and the lock is re-read after each so a unit that landed
 * outside its declared range is refused rather than accepted silently, `--force` included.
 *
 * @param {any} args
 * @param {DependencyGraph} graph
 * @param {string[]} written units already on disk, named in any failure
 * @returns {Promise<string[]>} every unit installed, nested ones included, in install order
 */
async function installDependencyGraph(args, graph, written) {
  const blueprintsDir = args.blueprintsDir || DEFAULT_BLUEPRINTS_DIR
  /** @type {string[]} */
  const installed = []
  // `graph.order` can grow while it is walked: a unit without a readable manifest up front
  // declares its own dependencies only once it is on disk.
  for (let i = 0; i < graph.order.length; i++) {
    const name = graph.order[i]
    const node = /** @type {DependencyNode} */ (graph.nodes.get(name))
    try {
      if (node.status === 'unsatisfied') {
        console.log(`  replacing ${name} at ${node.installedVersion}: --force`)
      }
      await cmdInstallBlueprint(
        /** @type {any} */ ({
          ...args,
          blueprint: name,
          // A dependency install asks its own consent: the menu the user answered was for the
          // package they named, not for everything it pulls in. `--force` is the same kind of
          // consent, so it is not inherited either.
          yes: args.yes === true,
          force: false,
          skipDependencies: true,
        }),
      )
      const lock = readLock(blueprintsDir)
      const entry = lock.ok ? lock.blueprints[name] : null
      const version = entry && typeof entry.version === 'string' ? entry.version : null
      if (!version || !satisfiesVersionRange(version, node.range)) {
        throw new Error(
          `dependency '${name}' was installed at ${version || 'an unknown version'}, which ` +
            `does not satisfy ${node.range} declared by '${node.requiredBy}'`,
        )
      }
      installed.push(name)
      if (!node.peeked) {
        const manifest = readBlueprintManifest(path.join(blueprintsDir, name))
        graph.declared.set(name, manifest.ok ? declaredDependencies(manifest.value) : [])
        assertNoDependencyCycle(graph)
        await expandDependencyGraph(args, graph, name, lock)
      }
    } catch (err) {
      throw dependencyFailure(err, [...written, ...installed])
    }
  }
  if (installed.length > 0) {
    console.log(`  dependencies installed: ${installed.join(', ')}`)
  }
  return installed
}

/**
 * Installs the units a package already on disk declares it needs (delta
 * `blueprint-package-resolution`), for the installs whose manifest is only readable after they
 * landed: a URL install and a digest-pinned channel archive. A catalog or commit-pinned install
 * resolves its graph before the first write instead (see `cmdInstallBlueprint`).
 *
 * Here the declaring unit is already written, so a failure cannot leave the disk untouched. The
 * graph is still resolved completely before the first dependency is installed, and every error
 * names the units that are installed, the declaring unit included.
 *
 * The lock is the only truth about what is installed: a unit whose lock entry satisfies the range
 * is left untouched, a unit the lock does not record is installed, and a unit recorded outside
 * the range fails the install naming it unless `--force` replaces it.
 *
 * @param {{ name: string, blueprintsDir?: string, skillsDir?: string, stateFile?: string, yes?: boolean, thirdParty?: boolean, force?: boolean, repo?: string, catalogPath?: string, channelsPath?: string, home?: string, fetchString?: (url: string) => Promise<string>, agent?: string, scope?: string }} args
 * @returns {Promise<string[]>} the names installed, in the order they were installed
 */
async function installDeclaredDependencies(args) {
  const blueprintsDir = args.blueprintsDir || DEFAULT_BLUEPRINTS_DIR
  const lock = readLock(blueprintsDir)
  if (!lock.ok)
    throw dependencyFailure(new Error(lock.reason || 'blueprint lock is unreadable'), [args.name])
  const manifest = readBlueprintManifest(path.join(blueprintsDir, args.name))
  if (!manifest.ok) return []
  const declared = declaredDependencies(manifest.value)
  if (declared.length === 0) return []
  /** @type {DependencyGraph} */
  let graph
  try {
    graph = await resolveDependencyGraph(args, args.name, declared, lock)
  } catch (err) {
    throw dependencyFailure(err, [args.name])
  }
  return installDependencyGraph(args, graph, [args.name])
}

/**
 * What a finished root install owes its dependencies: install the graph resolved before the root
 * was written, or resolve and install it now when the manifest was not readable up front.
 *
 * @param {any} args
 * @param {string} rootName
 * @param {DependencyGraph | null} graph
 */
async function finishRootDependencies(args, rootName, graph) {
  if (args.skipDependencies === true) return
  if (graph) {
    await installDependencyGraph(args, graph, [rootName])
    return
  }
  await installDeclaredDependencies({ ...args, name: rootName })
}

/**
 * Resolves a blueprint name to an install plan (catalog first, then channels) without writing
 * anything. Shared by the install command and the dependency resolver so a dependency is looked
 * up exactly like a named install.
 * @param {any} args
 * @param {string} name
 * @returns {Promise<{ plan: any, entry: any, digestPinned: boolean }>}
 */
async function resolveBlueprintPlan(args, name) {
  const catalogPath = args.catalogPath

  // Catalog first, unchanged. Then channels (plan P2): "not in the catalog" stops being
  // terminal, and it covers an unreachable catalog too — a transient network failure
  // must not be reported as "this blueprint does not exist" when a channel carries it.
  let entry = null
  let catalogError = null
  try {
    const catalog = await loadBlueprintCatalog(catalogPath)
    entry = findCatalogEntry(catalog, name)
  } catch (err) {
    catalogError = err
  }

  /** @type {{ template: object, header: string[], channel?: object, distribution_url?: string, hit?: any }} */
  let plan
  // Set only on the channel path; a digest-pinned hit is installed from the archive, not a tree.
  let digestPinned = false
  // A catalog entry without a release_tag is not a verdict that nobody published the unit:
  // `catalog.json` is restamped at publish time, so the copy an install reads can lag the
  // tag and the channel behind it. Falling through to the channels below asks the publisher
  // itself, and their answer — or the list of channels that were tried — is the report.
  if (entry && entry.release_tag) {
    const repo = args.repo || DEFAULT_BLUEPRINT_REPO
    const ref = entry.release_tag
    const version = entry.adopted
    const entryName = entry.name || name

    // codeload accepts a tag as the archive ref; reuse the (repo, ref) tarball
    // cache and the standard blueprint install path for extraction + projection.
    // A tag is not a commit, so resolve it: provenance must name an immutable tree
    // (S3). When resolution fails the tag is still recorded, and the lock records
    // `commit: null` rather than a tag in a commit field.
    let resolvedCommit = ref
    try {
      const resolved = await resolveRef(repo, ref)
      if (resolved && 'sha' in resolved && resolved.sha) resolvedCommit = resolved.sha
    } catch (_) {
      /* offline or rate-limited: the tag still fetches the archive */
    }

    plan = {
      template: {
        name: entryName,
        repo,
        path: `iNNfo/specs/bluepriNNts/${entryName}/spec_NN.md`,
        version,
        tag: ref,
        ref,
        commit: resolvedCommit,
      },
      header: [
        'Optional catalog blueprint (on demand):',
        `  - ${entryName} (${version}) from ${repo} @ ${ref}`,
        `  tier: ${entry.tier || 'free'} · access: ${entry.access || 'public'}`,
      ],
    }
  }
  if (!plan) {
    // A channel answers "does someone publish this name, and at which commit". The
    // commit comes from the publisher's own versions.json and is verified by reading
    // that commit's blueprint.json (C3), so the install fetches an immutable tree and
    // never a branch or a tag list.
    const loaded = await loadChannels({
      file: args.channelsPath,
      home: args.home,
      env: process.env,
    })
    // A third-party channel is asked only with explicit consent: `--third-party` (S5). `--yes`
    // answers the install menu; it never stands in for trusting a publisher.
    const resolved = await resolveBlueprintInChannels(
      { name, channels: loaded.channels, consentThirdParty: args.thirdParty === true },
      { fetchString: args.fetchString },
    )
    if (!resolved.ok) {
      const tried = resolved.tried.map((t) => `${t.channel}: ${t.reason}`).join('; ')
      // The catalog entry is named when it exists, because "the catalog has no tag yet"
      // is useful context — but it is a reason the catalog could not answer, never proof
      // that the unit is unpublished. What was actually tried is the report.
      const why =
        entry && !entry.release_tag
          ? `blueprint '${name}' has no release_tag in the catalog (${catalogPath || DEFAULT_CATALOG_PATH}) and no channel carries it.`
          : `blueprint '${name}' is not in the catalog ` +
            (catalogError
              ? `(${catalogError.message})`
              : `(${catalogPath || DEFAULT_CATALOG_PATH})`) +
            ` and no channel carries it.`
      throw new Error(`${why} channels (${loaded.source}): ${tried}`)
    }
    // The failure branch above establishes the invariant; the resolver returns nulls
    // instead of a discriminated union so `checkJs` can narrow it here in one place.
    const hit =
      /** @type {{ channel: { name: string, distribution_url: string }, distribution_url: string, entry: { version: string, tag: string | null, commit?: string, digest?: string, file?: string }, archive?: Buffer | null, archive_url?: string | null, third_party: boolean }} */ (
        resolved
      )

    // A channels entry is `{ name, distribution_url }` — already a library (blueprint-package
    // T5). What it publishes pins either a commit or the bytes, and the two are installed by
    // different code: a commit is read out of GitHub's commit tree below, while a digest is an
    // archive beside the channel. The archive half is `installBlueprintFromUrl`'s job, not a
    // second copy of it: that path already fetches `<base>/versions.json`, hashes the archive
    // against `digest`, and hands the verified bytes to `installBlueprintFromFile`. Restating
    // it here would be a second source of truth for "are these the bytes that were published".
    // The consent gate below still runs first, because both halves install the same way.
    digestPinned = !hit.entry.commit && Boolean(hit.entry.digest)

    const parts = digestPinned ? null : distributionUrlParts(hit.distribution_url)
    if (!digestPinned && !parts) {
      throw new Error(
        `blueprint '${name}' resolved in channel '${hit.channel.name}' but ` +
          `${hit.distribution_url} cannot address a commit's tree`,
      )
    }
    plan = {
      template: {
        name,
        repo: parts ? parts.repo : null,
        path: parts ? `${parts.blueprintPath}/spec_NN.md` : null,
        version: hit.entry.version,
        tag: hit.entry.tag,
        ref: hit.entry.commit,
        commit: hit.entry.commit,
      },
      // A digest-pinned unit is installed by fetching the channel's own package address, so the
      // hit's channel and URL travel with the plan instead of being restated later.
      channel: hit.channel,
      distribution_url: hit.distribution_url,
      // The resolver already downloaded and hashed a digest-pinned archive: the install uses
      // those bytes, so the version the menu shows is the version that lands.
      hit,
      header: [
        'Optional channel blueprint (on demand):',
        // A commit-pinned hit reports its commit; a digest-pinned one has no commit to print.
        `  - ${name} (${hit.entry.version}) from ${parts ? parts.repo : hit.channel.name} @ ${pinPrefix(hit.entry)}`,
        `  channel: ${hit.channel.name} · ${hit.channel.distribution_url}` +
          (hit.third_party ? ' · third-party channel, NOT official' : ''),
      ],
    }
  }
  return { plan, entry, digestPinned }
}

/**
 * Installs a single optional catalog bluepriNNt on demand
 * (`skills-manager.js install --blueprint <name>`) from its catalog release pin
 * into the blueprints directory, projecting any embedded `<name>/skills/*` into
 * the skills directory. Consent-gated.
 * @param {{ blueprintsDir?: string, skillsDir?: string, stateFile: string, blueprint: string, repo?: string, catalogPath?: string, channelsPath?: string, home?: string, fetchString?: (url: string) => Promise<string>, yes?: boolean, thirdParty?: boolean, replace?: boolean, force?: boolean, skipDependencies?: boolean, agent?: string, scope?: string }} args
 * @returns {Promise<void>}
 */
async function cmdInstallBlueprint(args) {
  const name = args.blueprint
  if (!name) throw new Error('install --blueprint requires a blueprint name')

  const catalogPath = args.catalogPath
  const blueprintsDir = args.blueprintsDir || DEFAULT_BLUEPRINTS_DIR
  const skillsDir = args.skillsDir || DEFAULT_SKILLS_DIR
  const resolvedPlan = await resolveBlueprintPlan(args, name)
  const { plan, entry } = resolvedPlan
  const digestPinned = resolvedPlan.digestPinned

  const { template } = plan
  const entryName = template.name
  const embedded = Array.isArray(entry && entry.embedded_skills) ? entry.embedded_skills : []

  // A digest-pinned unit has no commit tree to describe: asking codeload for one would only
  // send a request for `null`.
  const summary = digestPinned ? null : await describeBlueprintPackage(template)
  const summaryMenu = summary
    ? (summary.skills.length ? `  embedded skills: ${summary.skills.join(', ')}\n` : '') +
      (summary.cli.length ? `  CLI: ${summary.cli.join(', ')} (agent skills)\n` : '') +
      (summary.npmDeps.length ? `  npm deps: ${summary.npmDeps.join(', ')}\n` : '') +
      (summary.binaries.length ? `  binaries: ${summary.binaries.join(', ')}\n` : '') +
      (summary.env.length ? `  env keys: ${summary.env.join(', ')}\n` : '')
    : embedded.length
      ? `  embedded skills: ${embedded.join(', ')}\n`
      : ''

  const menu = `${plan.header.join('\n')}\n` + summaryMenu + `\n[a] Install\n[b] Skip\n`
  const proceed = await consentOrAbort(
    `install catalog blueprint ${entryName}`,
    [`blueprint:${entryName}`],
    menu,
    args.yes,
  )
  if (!proceed) return

  // The whole dependency graph is resolved before the first write, so a cycle or a pin outside a
  // declared range refuses the install with nothing on disk. A digest-pinned archive, or a
  // package whose tree could not be read for the menu, only exposes its manifest once written:
  // `finishRootDependencies` resolves those afterwards and names what is left installed.
  /** @type {DependencyGraph | null} */
  let graph = null
  if (summary && args.skipDependencies !== true) {
    const lock = readLock(blueprintsDir)
    if (!lock.ok) throw new Error(lock.reason || 'blueprint lock is unreadable')
    graph = await resolveDependencyGraph(args, entryName, summary.dependencies, lock)
  }

  // A digest-pinned channel hit has no commit tree to read: `installBlueprintFromUrl` fetches and
  // verifies the archive the channel publishes, and records provenance the same way `install
  // --blueprint-url` does. The channel base *is* the package address, so nothing is restated.
  if (digestPinned) {
    const hooks = packageInstallHooks({ skillsDir, stateFile: args.stateFile })
    const installed = await installBlueprintFromUrl({
      url: plan.distribution_url,
      blueprintsDir,
      source: 'channel',
      expectedName: name,
      replace: args.replace === true,
      resolved: {
        entry: plan.hit.entry,
        archive: plan.hit.archive,
        archiveUrl: plan.hit.archive_url,
      },
      checkCompatible: hooks.checkCompatible,
      afterPlace: hooks.afterPlace,
    })
    if (installed.ok !== true) {
      throw new Error(installed.code + ': ' + installed.detail)
    }
    const projectedLine = finishPackageInstall(args, hooks, installed.projected)
    console.log(
      `installed blueprint ${installed.name} (${installed.version}) from channel ` +
        `'${plan.channel.name}' (${installed.files} file(s) verified)` +
        projectedLine,
    )
    if (plan.hit.third_party) {
      console.log('  warning: third-party channel: ' + URL_INSTALL_NOTICE)
    }
    console.log('  status: installed from channel, digest verified')
    await finishRootDependencies(args, installed.name, null)
    return
  }

  const state = loadState(args.stateFile)
  let projected = []
  try {
    projected = await installBlueprintAtCommit(template, blueprintsDir, state, skillsDir, {
      force: args.force === true,
    })
  } catch (err) {
    if (err.projectedSkills) projected = err.projectedSkills
    throw err
  }

  projectSkillsToAgents({
    canonicalSkillsDir: skillsDir,
    targetAgent: args.agent,
    scope: args.scope,
    state,
    skillNames: projected.length > 0 ? projected : undefined,
  })
  saveState(args.stateFile, state)
  console.log(
    `installed blueprint ${entryName} (${template.version}) @ ${template.ref}` +
      (projected.length
        ? ` and projected ${projected.length} skill(s): ${projected.join(', ')}`
        : ''),
  )
  await finishRootDependencies(args, entryName, graph)
}

module.exports = {
  cmdInstallBlueprint,
  cmdInstallBlueprintFile,
  cmdInstallBlueprintUrl,
  pinPrefix,
}
