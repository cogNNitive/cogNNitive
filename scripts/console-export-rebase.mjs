/**
 * scripts/console-export-rebase.mjs, part of `export-console.mjs`.
 *
 * Asset rebasing: local file values and citations made relative to the written console.
 * Ships flat beside the CLI entry, so it imports only its siblings and Node.
 */

import { existsSync, realpathSync } from 'node:fs'
import { relative, resolve, isAbsolute } from 'node:path'
import { repoRoot } from './console-export-assets.mjs'
import { injectSlots } from './console-export-page.mjs'

// Image fields hold asset paths relative to the domain (or repo) root, but a
// console is written at a different depth: the domain console sits at the root,
// a stamped console under artifacts/<stem>_console/. Each file therefore needs
// its own rebase, or the thumbnail 404s under file://.
const IMAGE_ASSET_RE = /\.(png|jpe?g|gif|webp|svg|avif|bmp)(?:[?#]|$)/i

// Field types whose value is a local file the console opens or plays.
const FILE_FIELD_TYPES = new Set(['image', 'video', 'audio', 'file'])

// Each path segment is percent-encoded so spaces, '#' and '?' in a file name survive
// as a URL; the '/' separators stay.
function relativeToOutDir(abs, outDirAbs) {
  const rel = relative(outDirAbs, abs)
    .split(/[\/\\]/)
    .map((seg) => encodeURIComponent(seg))
    .join('/')
  return rel.startsWith('.') ? rel : './' + rel
}

function lexicallyInside(abs, rootAbs) {
  const rel = relative(rootAbs, abs)
  return rel !== '' && !isAbsolute(rel) && !/^\.\.([\/\\]|$)/.test(rel)
}

// True when abs is inside the domain root (false across drives on Windows). An
// existing path is also checked by real path, so a link inside the root that points
// outside it does not count as inside.
export function isInsideRoot(abs, rootAbs) {
  if (!lexicallyInside(abs, rootAbs)) return false
  if (!existsSync(abs)) return true
  try {
    return lexicallyInside(realpathSync(abs), realpathSync(rootAbs))
  } catch {
    return false
  }
}

// A declared file value that is not on disk is only rebased when it reads like a
// path: a file extension or an explicit relative prefix. Free text such as TBD or
// n/a stays untouched.
function looksLikePath(s) {
  return /\.[A-Za-z0-9]{1,8}$/.test(s) || /^\.{1,2}[\/\\]/.test(s)
}

// Element-relative values (e.g. a visual-catalog `image`) live under
// <modelDir>/assets/<element-slug>/; those bases are tried before the root ones.
function elementAssetBases(el, rootAbs) {
  const slug = el && (el.slug || (el.fields && el.fields.slug))
  if (!slug) return []
  const dirs = el.modelDir != null ? [String(el.modelDir)] : []
  dirs.push('kNNowledge', 'models')
  return dirs.map((d) => resolve(rootAbs, d, 'assets', String(slug)))
}

// `declared` is true for a field declared image/video/audio/file: any local value is
// rebased (to the domain root when no candidate exists on disk); undeclared values
// keep the image-shaped, must-exist rule.
function rebaseAssetValue(value, outDirAbs, rootAbs, declared = false, el = null) {
  if (typeof value !== 'string') return value
  const trimmed = value.trim()
  if (!trimmed || /^(data:|blob:|https?:|file:)/i.test(trimmed)) return value
  if (declared && (trimmed.startsWith('[[') || /^[a-z][a-z0-9+.-]*:/i.test(trimmed))) return value
  if (!declared && !IMAGE_ASSET_RE.test(trimmed)) return value
  const elementBases = declared ? elementAssetBases(el, rootAbs) : []
  for (const base of [...elementBases, rootAbs, repoRoot, process.cwd()]) {
    const abs = resolve(base, trimmed)
    if (existsSync(abs) && isInsideRoot(abs, rootAbs)) return relativeToOutDir(abs, outDirAbs)
  }
  if (!declared || !looksLikePath(trimmed)) return value
  const fallback = resolve(rootAbs, trimmed)
  return isInsideRoot(fallback, rootAbs) ? relativeToOutDir(fallback, outDirAbs) : value
}

// Citation entries keep their domain-relative `path`; a resolved one (a path and no
// error) gains an `href` to the source file, relative to the console file.
function withCitationHrefs(citations, outDirAbs, rootAbs) {
  if (!citations || typeof citations !== 'object') return citations
  const next = {}
  for (const [field, list] of Object.entries(citations)) {
    next[field] = Array.isArray(list)
      ? list.map((c) =>
          c &&
          c.path &&
          !c.error &&
          !/^[a-z][a-z0-9+.-]*:/i.test(String(c.path)) &&
          isInsideRoot(resolve(rootAbs, String(c.path)), rootAbs)
            ? { ...c, href: relativeToOutDir(resolve(rootAbs, String(c.path)), outDirAbs) }
            : c,
        )
      : list
  }
  return next
}

function rebaseModelAssets(model, outDirAbs, rootAbs, schema) {
  if (!model || !Array.isArray(model.elements)) return model
  const declaredFile = new Set()
  for (const f of Array.isArray(schema && schema.fields) ? schema.fields : []) {
    if (f && FILE_FIELD_TYPES.has(String(f.type || '').toLowerCase())) {
      declaredFile.add(`${String(f.concept).toLowerCase()}\u0000${String(f.name).toLowerCase()}`)
    }
  }
  return {
    ...model,
    elements: model.elements.map((el) => {
      if (!el) return el
      let out = el
      if (el.fields && typeof el.fields === 'object') {
        const fields = { ...el.fields }
        // The document text of every rebased value, so a draft's original still
        // matches the file (the rebased one is a display value only).
        const rawFields = {}
        let changed = false
        for (const [k, v] of Object.entries(fields)) {
          const declared = declaredFile.has(
            `${String(el.concept).toLowerCase()}\u0000${k.toLowerCase()}`,
          )
          const next = rebaseAssetValue(v, outDirAbs, rootAbs, declared, el)
          if (next !== v) {
            fields[k] = next
            rawFields[k] = v
            changed = true
          }
        }
        if (changed) out = { ...out, fields, rawFields }
      }
      if (el.citations && typeof el.citations === 'object') {
        out = { ...out, citations: withCitationHrefs(el.citations, outDirAbs, rootAbs) }
      }
      return out
    }),
  }
}

/** Console HTML for one model: the bundle name is injected so each console loads its own pinned bundle. */
export function renderConsole(shell, bundleName, config, payload, outDirAbs, rootAbs, origin) {
  const pinned = bundleName
    ? shell.replace(/\.\/(?:nn|innfo)-console\.bundle\.js/, `./${bundleName}`)
    : shell
  const model =
    outDirAbs && rootAbs
      ? rebaseModelAssets(payload.model, outDirAbs, rootAbs, payload.schema)
      : payload.model
  return injectSlots(pinned, config, payload.schema, model, payload.viewData, origin)
}
