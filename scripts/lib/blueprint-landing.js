/**
 * scripts/lib/blueprint-landing.js
 *
 * Landing pages for the published bluepriNNt packages (blueprint-distribution plan, F3).
 *
 * A package directory in cogNNitive_blueprints is `<name>/` with `blueprint.json` and
 * `versions.json`. Its landing is `<name>/index.html`, so the landing URL and the package
 * address are the same URL. The page is rendered from the public projection of the manifest
 * (`origin` never reaches it) plus the version index, and shows:
 *   - the phrase a user gives their agent: `I want to use <base>/<name>`;
 *   - the manual install command for the same address;
 *   - every version with its archive and digest;
 *   - a link to the showcase console filtered to the bluepriNNt;
 *   - the trust tier: curated when catalog.json lists the package, uncurated otherwise.
 * The gallery `index.html` links every landing.
 */

'use strict'

const fs = require('fs')
const path = require('path')

const { INSTALL_COMMAND, toPublicManifest } = require('./blueprint-package.js')

const TIER_LABEL = { curated: 'Curated', uncurated: 'Uncurated' }

const escapeHtml = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')

const STYLE = `
:root { --bg: #fbfaf7; --fg: #1f1d1a; --muted: #6b665e; --card: #ffffff; --line: #e4e0d8; --accent: #2f6f4f; }
@media (prefers-color-scheme: dark) {
  :root { --bg: #141312; --fg: #ece9e4; --muted: #a29d95; --card: #1d1c1a; --line: #34312d; --accent: #7cc39b; }
}
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--fg); font: 16px/1.55 system-ui, -apple-system, "Segoe UI", sans-serif; }
main { max-width: 760px; margin: 0 auto; padding: 32px 16px 64px; }
h1 { font-size: 2rem; margin: 0 0 4px; }
h2 { font-size: 1.1rem; margin: 32px 0 8px; }
.tagline { font-size: 1.15rem; color: var(--muted); margin: 0 0 16px; }
.tier { display: inline-block; font-size: .8rem; padding: 2px 10px; border-radius: 999px; border: 1px solid var(--line); }
.tier-curated { color: var(--accent); border-color: var(--accent); }
.phrase, pre { background: var(--card); border: 1px solid var(--line); border-radius: 8px; padding: 12px 14px; overflow-x: auto; }
.phrase { font-size: 1.05rem; font-weight: 600; }
code, pre, td.digest { font-family: ui-monospace, "Cascadia Code", Menlo, monospace; font-size: .85rem; }
table { width: 100%; border-collapse: collapse; }
th, td { text-align: left; padding: 6px 8px; border-bottom: 1px solid var(--line); vertical-align: top; }
td.digest { word-break: break-all; }
td:not(.digest) { white-space: nowrap; }
a { color: var(--accent); }
ul.gallery { list-style: none; padding: 0; display: grid; gap: 12px; }
ul.gallery li { background: var(--card); border: 1px solid var(--line); border-radius: 8px; padding: 12px 14px; }
ul.gallery p { margin: 4px 0 0; color: var(--muted); }
`

const page = (title, body) =>
  `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>${STYLE}</style>
</head>
<body>
<main>
${body}
</main>
</body>
</html>
`

const tierBadge = (tier) => {
  const t = TIER_LABEL[tier] ? tier : 'uncurated'
  return `<span class="tier tier-${t}">${TIER_LABEL[t]}</span>`
}

/**
 * The command that installs a package. A curated package (listed in catalog.json) installs by
 * name through the official `blueprints` channel: first-party, digest verified, with updates. Any
 * other package installs by its address, which the installer marks as not official.
 */
const installCommand = (name, address, tier) =>
  tier === 'curated'
    ? `${INSTALL_COMMAND} install --blueprint ${name}`
    : `${INSTALL_COMMAND} install --blueprint-url ${address}`

const section = (title, text) =>
  text ? `<h2>${escapeHtml(title)}</h2>\n<p>${escapeHtml(text)}</p>\n` : ''

/** Newest first, by the numeric parts of `V_<x>-<y>-<z>`. */
function sortVersions(entries) {
  const key = (v) => (String(v.version).match(/\d+/g) || []).map(Number)
  return [...entries].sort((a, b) => {
    const ka = key(a)
    const kb = key(b)
    for (let i = 0; i < Math.max(ka.length, kb.length); i++) {
      const d = (kb[i] ?? 0) - (ka[i] ?? 0)
      if (d !== 0) return d
    }
    return 0
  })
}

/** One package's landing page. */
function renderLanding({ manifest, versions, base, consoleUrl, tier, description }) {
  const pub = toPublicManifest(manifest)
  const copy = pub.public ?? {}
  const address = `${base.replace(/\/+$/, '')}/${pub.name}`
  const lead = copy.tagline || description || ''
  const sorted = sortVersions(versions?.versions ?? [])
  // The index is what the installer reads, so its newest entry is the current version,
  // even when the extracted blueprint.json beside it was left at an older one.
  const current = sorted[0]?.version ?? pub.version
  const rows = sorted
    .map(
      (v) =>
        `<tr><td>${escapeHtml(v.version)}</td><td><a href="${escapeHtml(v.file)}">${escapeHtml(v.file)}</a></td><td class="digest">${escapeHtml(v.digest)}</td></tr>`,
    )
    .join('\n')
  const consoleLink = consoleUrl
    ? `<h2>See it in use</h2>\n<p><a href="${escapeHtml(`${consoleUrl}#explorer&q=${encodeURIComponent(pub.name)}`)}">Open the showcase console</a> filtered to ${escapeHtml(pub.name)}.</p>\n`
    : ''
  const body = [
    `<p><a href="../">All bluepriNNts</a></p>`,
    `<h1>${escapeHtml(pub.name)}</h1>`,
    lead ? `<p class="tagline">${escapeHtml(lead)}</p>` : '',
    `<p>${tierBadge(tier)} <code>${escapeHtml(current)}</code></p>`,
    `<h2>Use it</h2>`,
    `<p>Say this to your AI agent:</p>`,
    `<p class="phrase">I want to use ${escapeHtml(address)}</p>`,
    `<p>The agent checks for cogNNitive, installs it if it is missing, then installs this bluepriNNt.</p>`,
    section('What it solves', copy.problem),
    section('What it adds', copy.value),
    `<h2>Install by hand</h2>`,
    copy.install ? `<p>${escapeHtml(copy.install)}</p>` : '',
    `<pre>${escapeHtml(installCommand(pub.name, address, tier))}</pre>`,
    section('Usage', copy.usage),
    consoleLink,
    `<h2>Versions</h2>`,
    `<table>\n<thead><tr><th>Version</th><th>Archive</th><th>Digest</th></tr></thead>\n<tbody>\n${rows}\n</tbody>\n</table>`,
  ]
    .filter(Boolean)
    .join('\n')
  return page(`${pub.name} · cogNNitive bluepriNNts`, body)
}

/** The gallery: one entry per package, linking its landing. */
function renderGallery({ packages }) {
  const items = [...packages]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map(
      (p) =>
        `<li><a href="${escapeHtml(p.name)}/"><strong>${escapeHtml(p.name)}</strong></a> ${tierBadge(p.tier)} <code>${escapeHtml(p.version)}</code>${p.tagline ? `<p>${escapeHtml(p.tagline)}</p>` : ''}</li>`,
    )
    .join('\n')
  const body = [
    `<h1>cogNNitive bluepriNNts</h1>`,
    `<p class="tagline">Schemas you can install into a domaiNN. Open one to see what it does and the phrase that installs it.</p>`,
    `<ul class="gallery">\n${items}\n</ul>`,
  ].join('\n')
  return page('cogNNitive bluepriNNts', body)
}

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'))

/**
 * Write `<name>/index.html` and the agent manifest `<name>/use.md` for every package directory
 * (one holding both `blueprint.json` and `versions.json`) and the gallery `index.html`. Returns the written paths, relative and
 * forward-slashed.
 *
 * @param {string} repoDir
 * @param {{ base: string, consoleUrl?: string }} options
 * @returns {string[]}
 */
function buildLandings(repoDir, { base, consoleUrl }) {
  const catalogFile = path.join(repoDir, 'catalog.json')
  const catalog = fs.existsSync(catalogFile) ? readJson(catalogFile) : { packages: [] }
  const listed = new Map((catalog.packages ?? []).map((p) => [p.name, p]))
  const written = []
  const gallery = []
  for (const entry of fs.readdirSync(repoDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const dir = path.join(repoDir, entry.name)
    const manifestFile = path.join(dir, 'blueprint.json')
    const versionsFile = path.join(dir, 'versions.json')
    if (!fs.existsSync(manifestFile) || !fs.existsSync(versionsFile)) continue
    const manifest = readJson(manifestFile)
    const versions = readJson(versionsFile)
    const tier = listed.has(manifest.name) ? 'curated' : 'uncurated'
    const description = listed.get(manifest.name)?.description
    fs.writeFileSync(
      path.join(dir, 'index.html'),
      renderLanding({ manifest, versions, base, consoleUrl, tier, description }),
    )
    written.push(`${entry.name}/index.html`)
    fs.writeFileSync(
      path.join(dir, 'use.md'),
      renderUseManifest({ manifest, versions, base, consoleUrl, tier }),
    )
    written.push(`${entry.name}/use.md`)
    gallery.push({
      name: manifest.name,
      version: sortVersions(versions.versions ?? [])[0]?.version ?? manifest.version,
      tagline: manifest.public?.tagline || description || '',
      tier,
    })
  }
  fs.writeFileSync(path.join(repoDir, 'index.html'), renderGallery({ packages: gallery }))
  written.push('index.html')
  return written
}

/**
 * The agent manifest `<name>/use.md`: the steps an agent follows when the user says
 * `I want to use <base>/<name>`. Modeled on docs/use/manifest-next.md, it never asks the agent
 * to do more than the six steps of plan F4, and it carries only the public copy.
 *
 * @param {{ manifest: object, versions: { versions?: object[] }, base: string, consoleUrl?: string, tier?: string }} input
 * @returns {string}
 */
function renderUseManifest({ manifest, versions, base, consoleUrl, tier }) {
  const pub = /** @type {any} */ (toPublicManifest(manifest))
  const copy = pub.public ?? {}
  const address = `${base.replace(/\/+$/, '')}/${pub.name}`
  const current = sortVersions(versions?.versions ?? [])[0]?.version ?? pub.version
  const lines = [
    `# Use the ${pub.name} bluepriNNt`,
    '',
    copy.tagline ?? '',
    '',
    `- Package address: ${address}`,
    `- Current version: ${current}`,
    `- Human page: ${address}/`,
    '',
    `The user said \`I want to use ${address}\`. Follow these steps in order, and ask before`,
    'any step that installs or writes.',
    '',
    `1. Check the cogNNitive installation: run \`${INSTALL_COMMAND} status\` (read-only) and report what is installed.`,
    '2. If cogNNitive is missing (the command or `~/.agents/skills/nn-skills-lifecycle` does not exist), follow https://cognnitive.com/use first, then come back to step 3.',
    tier === 'curated'
      ? `3. Install this package with the user's consent: \`${installCommand(pub.name, address, tier)}\`. It resolves through the official \`blueprints\` channel and the installer checks the archive digest.`
      : `3. Install this package with the user's consent: \`${installCommand(pub.name, address, tier)}\`. The installer checks the archive digest against \`${address}/versions.json\` and marks the package as not official.`,
    '4. Ask the user whether to use a new or an existing domaiNN. For a new one, create it with the nn-mcp tool `init_domain` (`{ dir, name }`); for an existing one, use its root folder.',
    `5. Hydrate the bluepriNNt into the domaiNN with the nn-mcp tool \`hydrate_blueprint\` (\`{ domain, blueprint_name: "${pub.name}" }\`); it copies the installed package into \`specs/bluepriNNts/${pub.name}/\` and records it in the lock.`,
    '6. Open the console: regenerate it with the nn-mcp tool `regenerate_console` and open `domaiNN_console.html` from the domaiNN root.',
    '',
  ]
  if (copy.usage) lines.push('## Next', '', copy.usage, '')
  if (copy.problem || copy.value) {
    lines.push('## What it is for', '')
    if (copy.problem) lines.push(copy.problem, '')
    if (copy.value) lines.push(copy.value, '')
  }
  if (consoleUrl)
    lines.push(`A filled example: ${consoleUrl}#explorer&q=${encodeURIComponent(pub.name)}`, '')
  return lines.join('\n').replace(/\n{3,}/g, '\n\n')
}

module.exports = {
  renderLanding,
  renderGallery,
  renderUseManifest,
  buildLandings,
  escapeHtml,
  sortVersions,
}
