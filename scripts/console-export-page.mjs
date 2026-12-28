/**
 * scripts/console-export-page.mjs, part of `export-console.mjs`.
 *
 * The console page: model slot codec, identity (domain id, secret, nonce, workspace id,
 * origin) and slot injection.
 * Ships flat beside the CLI entry, so it imports only its siblings and Node.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, relative, basename, resolve, dirname } from 'node:path'
import { createHash, randomBytes } from 'node:crypto'
import { deflateRawSync, inflateRawSync } from 'node:zlib'
import { execFileSync } from 'node:child_process'
import { payloadHelper, frontmatterOf } from './console-export-assets.mjs'

/**
 * The nn-model slot holds the payload JSON compressed with deflate-raw (level 9) and
 * encoded as base64, in a non-executable script of this type. deflate-raw, not gzip: a
 * gzip header carries an OS byte, so the same input would not give the same bytes on
 * every platform, and the "unchanged" check compares whole renders byte for byte.
 * The codec lives here because this script ships flat, without `scripts/lib`.
 */
export const CONSOLE_MODEL_SLOT_TYPE = 'application/x-nn-deflate-base64'

/** The nn-model slot of a console page, whatever its type; group 1 is its text. */
const MODEL_SLOT_RE = /<script type="[^"]*" id="(?:innfo|nn)-model">([\s\S]*?)<\/script>/

/** The nn-model slot text for `model`: deterministic deflate-raw (level 9) + base64. */
export function encodeConsoleModel(model) {
  return deflateRawSync(Buffer.from(JSON.stringify(model), 'utf8'), { level: 9 }).toString('base64')
}

/** The payload JSON text an nn-model slot holds ('' for an empty slot). Throws on corrupt data. */
export function decodeConsoleModelText(slotText) {
  const text = String(slotText ?? '').trim()
  if (text === '') return ''
  return inflateRawSync(Buffer.from(text, 'base64')).toString('utf8')
}

/** The decoded model of a console page, or null when it has no readable nn-model slot. */
export function readConsoleModel(htmlContent) {
  const match = MODEL_SLOT_RE.exec(htmlContent)
  if (!match) return null
  try {
    return JSON.parse(decodeConsoleModelText(match[1]) || '{}')
  } catch {
    return null
  }
}

export function extractModelMetaFromHtml(htmlContent) {
  // Dual read: a console exported before the `nn-` prefix migration carries
  // `id="innfo-model"`.
  return readConsoleModel(htmlContent)?.meta ?? null
}

/**
 * The nearest ancestor of `dir` (itself included) that carries a `.git` entry, which is
 * how a project root is recognised. `.git` is a directory in a clone and a file in a
 * worktree, so both count. Null when the folder is not inside a project at all.
 */
function projectRootOf(dir) {
  let current = dir
  for (;;) {
    if (existsSync(join(current, '.git'))) return current
    const parent = dirname(current)
    if (parent === current) return null
    current = parent
  }
}

/**
 * What `meta.domainId`'s short hash is derived from: the domain's path INSIDE its
 * project, never the absolute checkout path. Two differently named checkouts of the
 * same project place the same domain at the same project-relative path, so they derive
 * the same draft-store key and export byte-identical consoles; hashing the absolute path
 * made every worktree and every renamed copy a different domain (backlog
 * console-domain-id-path-hash). The remaining branches, in order: a domain that IS the
 * project root hashes `.`, so it stays distinct from a subfolder of the same name, and a
 * folder that is not inside a project falls back to its absolute path, which is the only
 * identity such a folder is guaranteed to have.
 *
 * The key is display-independent: lowercase, forward slashes, no trailing separator.
 *
 * @param {string} root - workspace root of the export
 * @returns {string}
 */
export function domainIdSourcePath(root) {
  const abs = resolve(root)
  const projectRoot = projectRootOf(abs)
  if (!projectRoot) return abs.split('\\').join('/').toLowerCase()
  const rel = relative(projectRoot, abs).split('\\').join('/')
  return (rel === '' ? '.' : rel).toLowerCase()
}

/** Where a domaiNN keeps its console secret: workspace-local state, never tracked. */
export const CONSOLE_SECRET_FILE = '.cognnitive/console-secret'

const CONSOLE_SECRET_RE = /^[0-9a-f]{64}$/

/**
 * The domaiNN's console secret: 32 CSPRNG bytes as lowercase hex, minted on the first export
 * and kept in `CONSOLE_SECRET_FILE`. It is the HMAC key the console seals human verdicts and
 * saved drafts with (nn-core `console/provenance.ts`), and `import_console` verifies against
 * this file, never against a secret a changeset or console carries. One secret per domaiNN
 * keeps a re-export byte-identical; deleting the file revokes every console exported before.
 */
export function consoleSecretOf(root) {
  const file = join(root, CONSOLE_SECRET_FILE)
  try {
    const stored = readFileSync(file, 'utf8').trim().toLowerCase()
    if (CONSOLE_SECRET_RE.test(stored)) return stored
  } catch {
    /* no secret yet: mint one below */
  }
  const secret = randomBytes(32).toString('hex')
  mkdirSync(dirname(file), { recursive: true })
  writeFileSync(file, `${secret}\n`, { encoding: 'utf8', mode: 0o600 })
  return secret
}

/**
 * The nonce a console payload carries: `sha256("nn-console-nonce:v1:<domainId>|<sorted model
 * hashes>")` cut to 32 hex chars. It must be identical to nn-core's `deriveConsoleNonce`
 * and to `nn-runtime.js`'s `deriveConsoleNonce`, and it deliberately hashes neither the
 * absolute root nor the secret, so copying a console folder keeps its identity.
 */
export function consoleRuntimeNonceOf(meta) {
  const domain = String((meta && meta.domainId) || '').trim()
  const hashes = (Array.isArray(meta && meta.models) ? meta.models : [])
    .map((m) => (m && typeof m.sha256 === 'string' ? m.sha256.trim() : ''))
    .filter(Boolean)
    .sort()
  const seed = domain ? `${domain}|${hashes.join(',')}` : 'console'
  return createHash('sha256')
    .update(`nn-console-nonce:v1:${seed}`, 'utf8')
    .digest('hex')
    .slice(0, 32)
}

/**
 * The body of the `nn-procedure-core` slot, or '' when the payload helper carries no fold.
 *
 * It ships the real `foldRun` as source rather than re-implementing it, so a console that
 * projects a run answers with the same function the exporter used. The slot is inert data:
 * `nnProcedureCore.use(...)` reads it at boot, and a view that never asks for a projection
 * costs nothing.
 */

/**
 * The body of the `nn-procedure-core` slot, or '' when the fold cannot be bundled.
 *
 * `foldRun` is not self-contained: `TERMINAL`, `ARTIFACT_STATUS`, `reachable` and `guardOf`
 * live in the same module, so shipping the function's source alone would throw on the first
 * artifact event. esbuild bundles the module instead, and the slot carries that bundle.
 *
 * Bundled once per process: `injectSlots` runs several times (the unchanged-console check
 * calls it again with a different timestamp), and re-bundling on every call would rebuild
 * the same bytes.
 */
let foldSlotCache = ''

export async function loadProcedureFoldSlot() {
  // foldRun is now included canonically in nn-console.bundle.js via nn-procedure-fold.generated.js.
  // No dynamic script injection is needed into exported consoles.
  return ''
}

/**
 * Which copy of the domaiNN wrote this console. `meta.domainId` is path-free on purpose, so
 * two copies of one domaiNN (the primary checkout and each linked worktree) export consoles
 * that cannot be told apart; this stamp is what tells them apart. `root` is the absolute
 * domain root with forward slashes. `worktree` is "primary" or "linked" (a linked worktree's
 * git dir differs from its common dir), `branch` is null when HEAD is detached, `head` is
 * the 7-character commit, `dirty` counts the uncommitted paths under the root. Outside a git
 * repo, or when git fails, the git fields are null. It never throws.
 *
 * @param {string} root
 * @returns {{ root: string, worktree: 'primary' | 'linked' | null, branch: string | null, head: string | null, dirty: number | null }}
 */
export function consoleOriginOf(root) {
  const abs = resolve(root)
  const origin = {
    root: abs.split('\\').join('/'),
    worktree: null,
    branch: null,
    head: null,
    dirty: null,
  }
  const env = { ...process.env }
  for (const key of Object.keys(env)) if (key.startsWith('GIT_')) delete env[key]
  const git = (...args) => {
    try {
      return execFileSync('git', args, {
        cwd: abs,
        env,
        encoding: 'utf8',
        timeout: 15000,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'ignore'],
      }).replace(/\r?\n$/, '')
    } catch {
      return null
    }
  }
  const dirs = git('rev-parse', '--git-dir', '--git-common-dir')
  if (dirs === null) return origin
  const [gitDir, commonDir] = dirs.split(/\r?\n/)
  if (!gitDir || !commonDir) return origin
  origin.worktree = resolve(abs, gitDir) === resolve(abs, commonDir) ? 'primary' : 'linked'
  origin.branch = git('symbolic-ref', '--short', '-q', 'HEAD') || null
  origin.head = git('rev-parse', '--short=7', 'HEAD') || null
  const status = git('status', '--porcelain', '--', '.')
  origin.dirty = status === null ? null : status.split(/\r?\n/).filter(Boolean).length
  return origin
}

const ORIGIN_SLOT_RE = /<script type="application\/json" id="nn-origin">([\s\S]*?)<\/script>/

/** The origin a console page holds, or null when it has no slot or the slot is unreadable. */
export function originOfHtml(html) {
  const m = ORIGIN_SLOT_RE.exec(html)
  if (!m) return null
  try {
    const parsed = JSON.parse(m[1])
    return parsed && typeof parsed === 'object' ? parsed : null
  } catch {
    return null
  }
}

export function injectSlots(shell, config, schema, model, viewData, origin) {
  const serialize = payloadHelper?.serializeConsoleSlot
    ? (json) => payloadHelper.serializeConsoleSlot(json)
    : (json) => JSON.stringify(json).replace(/</g, '\\u003c')
  const slot = (html, id, json) =>
    html.replace(
      new RegExp(`(<script type="application/json" id="${id}">)[\\s\\S]*?(</script>)`),
      (_m, open, close) => `${open}\n${serialize(json)}\n${close}`,
    )
  // The model is always compressed, whatever type the shell's slot declares. A fresh
  // export carries no drafts, so nn-drafts is always `{}` (added when the shell lacks it).
  const modelSlot = `<script type="${CONSOLE_MODEL_SLOT_TYPE}" id="nn-model">\n${encodeConsoleModel(model)}\n</script>`
  let html = slot(slot(shell, 'nn-config', config), 'nn-schema', schema).replace(
    /<script type="[^"]*" id="nn-model">[\s\S]*?<\/script>/,
    () => modelSlot,
  )
  // The procedure fold, for a console that projects a run from drafts it has not applied.
  // The implementation is nn-core's own (through the payload helper the exporter already
  // loads), so the browser folds exactly what the exporter folded. It stays inert unless a
  // view calls `nnProcedureCore.use(...)`, and a console that ships without it degrades to
  // the exported state.
  const foldSource = foldSlotCache || ''
  if (foldSource) {
    // The shell ships the slot empty; fill it in place so no second, empty one survives.
    const foldSlot = new RegExp(`(<script[^>]*id="nn-procedure-core"[^>]*>)[\\s\\S]*?(</script>)`)
    if (foldSlot.test(html)) {
      html = html.replace(
        foldSlot,
        () => `<script type="text/javascript" id="nn-procedure-core">\n${foldSource}\n</script>`,
      )
    } else {
      html = html.replace(
        modelSlot,
        () =>
          `${modelSlot}\n    <script type="text/javascript" id="nn-procedure-core">\n${foldSource}\n</script>`,
      )
    }
  }
  if (!html.includes('<script type="application/json" id="nn-drafts">')) {
    html = html.replace(
      modelSlot,
      () => `${modelSlot}\n    <script type="application/json" id="nn-drafts">{}</script>`,
    )
  }
  html = slot(slot(html, 'nn-drafts', {}), 'nn-view-data', viewData || {})
  if (!origin) return html
  // The stamp rides a plain JSON data island after the view data, outside the executable set
  // the CSP hashes. The shell never declares it, so it is appended, never replaced.
  return html.replace(
    /(<script type="application\/json" id="nn-view-data">[\s\S]*?<\/script>)/,
    (whole) =>
      `${whole}\n    <script type="application/json" id="nn-origin">\n${serialize(origin)}\n</script>`,
  )
}

/**
 * The `workspace_id` the domain manifest declares, or a stable fallback derived from it.
 *
 * A domaiNN whose manifest omits `workspace_id` (one created before the field existed, or
 * copied by hand) would otherwise export a console with no workspace id, and that console
 * silently loses direct save and Reload from disk: `directSaveSupport` reads the missing id
 * as a scoped view. The fallback mirrors `planDomainScaffold` (nn-core), so `init_domain`
 * and an older manifest agree on the same name. Returns '' only when there is no manifest
 * at all, where there is nothing to name.
 */
export function declaredWorkspaceId(root) {
  const manifest = join(root, 'domaiNN_NN.md')
  if (!existsSync(manifest)) return ''
  let fm = null
  try {
    fm = frontmatterOf(readFileSync(manifest, 'utf8'))
  } catch {
    return ''
  }
  // `frontmatterOf` returns null for a document with no frontmatter block: nothing to read.
  if (!fm || typeof fm !== 'object') fm = {}
  const declared = typeof fm.workspace_id === 'string' ? fm.workspace_id.trim() : ''
  if (declared) return declared
  // Same shape init_domain requires (WORKSPACE_ID_RE): letters, digits, dot, dash, underscore.
  const fromTitle = typeof fm.title === 'string' ? slugifyWorkspaceId(fm.title) : ''
  return fromTitle || slugifyWorkspaceId(basename(root))
}

/** Lowercase ASCII slug with single dashes, as `init_domain` derives it from a name. */
function slugifyWorkspaceId(text) {
  const slug = String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[-._]+|[-._]+$/g, '')
  return slug
}
