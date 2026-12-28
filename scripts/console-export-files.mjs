/**
 * scripts/console-export-files.mjs, part of `export-console.mjs`.
 *
 * The workspace file inventory (sources, assets, evidence, artifacts, conversations).
 * Ships flat beside the CLI entry, so it imports only its siblings and Node.
 */

import { readdir, readFile, stat, open } from 'node:fs/promises'
import { createReadStream, existsSync, statSync } from 'node:fs'
import { join, relative, basename, resolve } from 'node:path'
import { createHash } from 'node:crypto'
import { StringDecoder } from 'node:string_decoder'
import { payloadHelper } from './console-export-assets.mjs'
import { writeExportWarning } from './console-export-output.mjs'
import { scanReadWarning } from './console-export-scan.mjs'

/** `<file>.<ext>_sidecar_NN.md` — detection and subject mapping come from the naming contract. */
function isSidecarRel(rel) {
  return payloadHelper && payloadHelper.isSidecarPath ? payloadHelper.isSidecarPath(rel) : false
}

/**
 * Console build outputs, sidecar documents and append-only `.jsonl` logs are not
 * workspace content: inventorying them would embed the console inside itself
 * (changing the payload on every export) or resurrect retired ledger surfaces.
 */
function isBuildOutputRel(rel) {
  const posix = String(rel || '').replace(/\\/g, '/')
  const base = posix.split('/').pop() || ''
  if (/\.(jsonl|ndjson)$/i.test(base)) return true
  if (/^domaiNN_console.*\.html$/i.test(base)) return true
  if (/\.html$/i.test(base) && /_(console|view)$/i.test(posix.split('/').slice(-2, -1)[0] || ''))
    return true
  return /^\w+_console\.html$/i.test(base)
}

// Preview budget. A preview is an EXCERPT, never a document body: it reuses the
// same cap the citation pipeline applies (EXCERPT_CHAR_CAP, 500 chars), so the
// console never embeds a source body it would not embed as a citation. The total
// preview weight is also capped because the payload is inlined in one HTML file.
const SNIPPET_TOTAL_BUDGET = 2 * 1024 * 1024

function snippetCharCap() {
  const fromHelper = payloadHelper && payloadHelper.EXCERPT_CHAR_CAP
  return Number.isFinite(fromHelper) && fromHelper > 0 ? fromHelper : 500
}

/** Streams a file through SHA-256 so multi-hundred-MB sources never load in memory. */
async function hashFileStream(filePath) {
  return new Promise((resolvePromise, reject) => {
    const hash = createHash('sha256')
    const stream = createReadStream(filePath)
    stream.on('error', reject)
    stream.on('data', (chunk) => hash.update(chunk))
    stream.on('end', () => resolvePromise(hash.digest('hex')))
  })
}

/**
 * Scans workspace files across sources/, assets/, evidence/, artifacts/ and
 * conversations/; computes hashes, metadata, sidecar states, unit citations,
 * changeset evidence links, reverse lineage for artifacts, gap stats, and the
 * origins declared by the sources catalog or recorded in sidecars.
 *
 * @param {string} workspaceRoot
 * @param {{ elements?: Array<any>, changesets?: Array<any>, onWarning?: (message: string) => void }} [options]
 */
export async function collectWorkspaceFiles(workspaceRoot, options = {}) {
  const root = resolve(workspaceRoot)
  const elements = options.elements || []
  const changesets = options.changesets || []
  // The export's warning channel by default; a caller (or a test) may pass its own.
  const onWarning = options.onWarning ?? writeExportWarning

  const scanDirs = ['sources', 'assets', 'evidence', 'artifacts', 'conversations', 'entregables']
  const inventory = []
  const artifactsList = []
  const sourceFilesList = []

  async function walk(dirAbs) {
    // An optional scan folder that does not exist is a normal workspace, not a
    // failure: nothing to report and nothing to walk.
    if (!existsSync(dirAbs)) return []
    const results = []
    try {
      const entries = await readdir(dirAbs, { withFileTypes: true })
      for (const ent of entries) {
        const full = join(dirAbs, ent.name)
        if (ent.isDirectory()) {
          if (ent.name === 'node_modules' || ent.name === '.git') continue
          const sub = await walk(full)
          results.push(...sub)
        } else if (ent.isFile()) {
          results.push(full)
        }
      }
    } catch (err) {
      // Ignoring an unreadable directory silently shrinks the domain; report it.
      const problem = scanReadWarning('read directory', dirAbs, err)
      if (problem) onWarning(problem)
    }
    return results
  }

  const allFilePaths = new Set()
  for (const d of scanDirs) {
    const p = join(root, d)
    const files = await walk(p)
    for (const f of files) allFilePaths.add(f)
  }

  // Sweep file paths recorded in NN Run Artifact or declared in NN Artifact
  const declaredArtifactPaths = new Set()
  for (const el of elements) {
    if (!el || !el.concept) continue
    const c = el.concept.toLowerCase().replace(/[\s_]+/g, '')
    if (c === 'runartifact' || c === 'artifact') {
      const f = el.fields || {}
      const candidates = [f.value, f.at, el.value, el.at]
      for (const cand of candidates) {
        if (typeof cand === 'string' && cand.trim() && !cand.includes('{')) {
          const norm = cand.trim().replace(/\\/g, '/').replace(/^\/+/, '')
          const full = join(root, norm)
          if (existsSync(full)) {
            try {
              if (statSync(full).isFile()) {
                allFilePaths.add(full)
                declaredArtifactPaths.add(norm)
              }
            } catch {
              // ignore stat error on sweep
            }
          }
        }
      }
    }
  }

  const domainConsole = join(root, 'domaiNN_console.html')
  if (existsSync(domainConsole)) {
    allFilePaths.add(domainConsole)
  }

  // Pre-index sidecars. The workspace convention is `<file>.<ext>_sidecar_NN.md`
  // (naming/contract.ts `isSidecarName`), a markdown document with YAML frontmatter.
  const sidecarFilesMap = new Map()
  for (const f of allFilePaths) {
    const rel = relative(root, f).replace(/\\/g, '/')
    if (isSidecarRel(rel)) {
      sidecarFilesMap.set(payloadHelper.sidecarSubjectPath(rel), f)
    }
  }

  // Map elements citations and changeset evidence for fast lookup. A unit cites
  // the normalized sidecar document (`<file>.<ext>_sidecar_NN.md`); the inventory
  // entry is the subject file, so both sides are normalized to that path.
  function normalizeCitationPath(raw) {
    const norm = String(raw).replace(/\\/g, '/').replace(/^\/+/, '').split('#')[0]
    return payloadHelper && payloadHelper.isSidecarPath && payloadHelper.isSidecarPath(norm)
      ? payloadHelper.sidecarSubjectPath(norm)
      : norm
  }

  const citationPaths = []
  for (const el of elements) {
    if (el.citations && typeof el.citations === 'object') {
      for (const list of Object.values(el.citations)) {
        if (Array.isArray(list)) {
          for (const cit of list) {
            const raw = cit.path || cit.href
            if (raw) {
              citationPaths.push({
                norm: normalizeCitationPath(raw),
                excerpt: cit.excerpt,
                unitId: el.id,
              })
            }
          }
        }
      }
    }
  }

  const changeEvidencePaths = []
  for (const cs of changesets) {
    if (cs.evidence) changeEvidencePaths.push(normalizeCitationPath(cs.evidence))
    if (Array.isArray(cs.changes)) {
      for (const c of cs.changes) {
        if (c.evidence) changeEvidencePaths.push(normalizeCitationPath(c.evidence))
      }
    }
  }

  // Sort paths deterministically
  const sortedFilePaths = Array.from(allFilePaths).sort()

  // A reference resolves by path first: exact, then a suffix of one another. A
  // directory-less reference has no path to compare, so it resolves by basename
  // only when that name is unique among the inventory files; two same-named files
  // in different folders must never each receive the other's citation.
  const basenameCounts = new Map()
  for (const fullPath of sortedFilePaths) {
    const rel = relative(root, fullPath).replace(/\\/g, '/')
    if (isSidecarRel(rel) || isBuildOutputRel(rel)) continue
    const name = basename(rel)
    basenameCounts.set(name, (basenameCounts.get(name) ?? 0) + 1)
  }
  function referenceMatches(norm, rel) {
    if (norm.includes('/')) {
      return norm === rel || rel.endsWith('/' + norm) || norm.endsWith('/' + rel)
    }
    if (norm === rel) return true
    return basename(rel) === norm && basenameCounts.get(norm) === 1
  }

  let snippetBudget = SNIPPET_TOTAL_BUDGET

  for (const fullPath of sortedFilePaths) {
    const rel = relative(root, fullPath).replace(/\\/g, '/')

    // A sidecar is metadata for its subject, never an inventory entry of its own.
    if (isSidecarRel(rel)) continue

    // Console outputs and feedback ledgers are not workspace content.
    if (isBuildOutputRel(rel)) continue

    let st
    try {
      st = await stat(fullPath)
    } catch (err) {
      // `walk` listed this path and it then could not be stat'ed: a read failure
      // (permissions, I/O) must be named, not silently dropped from the inventory.
      const problem = scanReadWarning('stat', fullPath, err)
      if (problem) onWarning(problem)
      continue
    }

    let sha256 = ''
    try {
      sha256 = await hashFileStream(fullPath)
    } catch (err) {
      const problem = scanReadWarning('read file', fullPath, err)
      if (problem) onWarning(problem)
      continue
    }

    const mimeType =
      payloadHelper && payloadHelper.mimeTypeFromPath
        ? payloadHelper.mimeTypeFromPath(rel)
        : 'application/octet-stream'

    let category =
      payloadHelper && payloadHelper.classifyFileCategory
        ? payloadHelper.classifyFileCategory(rel)
        : 'source'

    if (category === 'unclassified' && declaredArtifactPaths.has(rel)) {
      category = 'artifact'
    }

    const isSourceLike =
      payloadHelper && payloadHelper.isSourceLike
        ? payloadHelper.isSourceLike(category)
        : category === 'source'

    // Sidecar detection: the canonical `<rel>_sidecar_NN.md` companion.
    let sidecar = undefined
    const companionSidecarRel =
      payloadHelper && payloadHelper.sidecarPathFor
        ? payloadHelper.sidecarPathFor(rel)
        : rel + '_sidecar_NN.md'
    const companionSidecarPath = sidecarFilesMap.get(rel)
    if (companionSidecarPath) {
      let sidecarContent = ''
      try {
        sidecarContent = await readFile(companionSidecarPath, 'utf8')
      } catch {
        // unreadable
      }
      sidecar =
        payloadHelper && payloadHelper.parseAndValidateSidecar
          ? payloadHelper.parseAndValidateSidecar(sidecarContent, companionSidecarRel, sha256)
          : {
              path: companionSidecarRel,
              exists: true,
              valid: false,
              error: 'Sidecar helpers unavailable',
            }
    } else if ((isSourceLike || category === 'asset') && !payloadHelper.isMirrorFile(rel)) {
      sidecar = { path: companionSidecarRel, exists: false, valid: false }
    }

    // Cross-reference citations
    let citationsCount = 0
    let excerptCount = 0
    for (const c of citationPaths) {
      if (referenceMatches(c.norm, rel)) {
        citationsCount++
        if (c.excerpt) excerptCount++
      }
    }

    // Cross-reference changes
    let changesCount = 0
    for (const ev of changeEvidencePaths) {
      if (referenceMatches(ev, rel)) {
        changesCount++
      }
    }

    const uncited = isSourceLike && citationsCount === 0 && changesCount === 0

    // Bounded text preview: an excerpt, capped like a citation excerpt. Binaries
    // are never inlined, and the whole payload shares one preview budget.
    let snippet = undefined
    let snippetTruncated = false
    const textMime =
      payloadHelper && payloadHelper.isTextMime
        ? payloadHelper.isTextMime(mimeType)
        : mimeType.startsWith('text/')
    if (textMime && st.size > 0 && snippetBudget > 0) {
      const want = Math.min(st.size, snippetCharCap(), snippetBudget)
      try {
        const buf = Buffer.alloc(want)
        const handle = await open(fullPath, 'r')
        try {
          await handle.read(buf, 0, want, 0)
        } finally {
          await handle.close()
        }
        // StringDecoder withholds an incomplete trailing sequence, so a cut that
        // lands inside a multi-byte code point never emits U+FFFD.
        snippet = new StringDecoder('utf8').write(buf)
        snippetTruncated = want < st.size
        snippetBudget -= want
      } catch {
        // unreadable preview: keep the metadata
      }
    }

    const entry = {
      id: rel,
      path: rel,
      category,
      size: st.size,
      sha256,
      mimeType,
      mtime: st.mtime.toISOString(),
      ...(sidecar ? { sidecar } : {}),
      citationsCount,
      excerptCount,
      changesCount,
      uncited,
      ...(snippet !== undefined ? { snippet, snippetTruncated } : {}),
    }

    inventory.push(entry)

    if (category === 'artifact') {
      artifactsList.push({ id: rel, path: rel, content: snippet })
    } else if (isSourceLike) {
      sourceFilesList.push({ id: rel, path: rel })
    }
  }

  // Origins: the Synchronization elements of the sources catalog plus the origin
  // keys recorded in sidecars. A folder name never makes one.
  let synchronizations = []
  const catalogPath = join(root, 'sources', 'sources_NN.md')
  if (existsSync(catalogPath)) {
    try {
      synchronizations = payloadHelper.readSynchronizations(
        await readFile(catalogPath, 'utf8'),
      ).synchronizations
    } catch {
      // an unreadable catalog declares nothing
    }
  }
  const origins = payloadHelper.buildOrigins(synchronizations, inventory)

  // Reverse lineage
  const lineage =
    payloadHelper && payloadHelper.resolveArtifactReverseLineage
      ? payloadHelper.resolveArtifactReverseLineage(
          artifactsList,
          elements,
          changesets,
          sourceFilesList,
        )
      : {}

  // The derived Artifacts view (issue #1534): every produced file, the run and step that
  // produced it, the digest its record pinned and whether the bytes on disk still match.
  // Derived from the change log and the runs; no artifacts catalog document is read, so a
  // second export of the same domain renders the same view byte for byte.
  let derivedArtifacts = []
  if (payloadHelper && payloadHelper.buildArtifactView) {
    try {
      derivedArtifacts = payloadHelper.buildArtifactView(root, inventory)
    } catch (err) {
      const problem = scanReadWarning('read artifacts', root, err)
      if (problem) onWarning(problem)
    }
  }

  // Stats
  const stats =
    payloadHelper && payloadHelper.calculateFilesStats
      ? payloadHelper.calculateFilesStats(inventory)
      : {
          totalFiles: inventory.length,
          totalBytes: inventory.reduce((a, b) => a + (b.size || 0), 0),
          categoryCounts: { source: 0, asset: 0, evidence: 0, artifact: 0, unclassified: 0 },
          storageByCategory: { source: 0, asset: 0, evidence: 0, artifact: 0, unclassified: 0 },
          sourceCoverageRate: 1,
          uncitedSourceCount: 0,
          sidecarMissingCount: 0,
          sidecarInvalidCount: 0,
          sidecarMismatchCount: 0,
          excerptCount: 0,
        }

  return {
    inventory,
    origins,
    stats,
    lineage,
  }
}
