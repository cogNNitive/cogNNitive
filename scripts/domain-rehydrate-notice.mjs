#!/usr/bin/env node
// Tell the private _bluepriNNts repo that its domaiNN copies of shared bluepriNNts are
// stale after a merge here. Opens a `needs-rehydrate` issue there, or comments on the
// open one. Counterpart of _bluepriNNts/scripts/upstream-issue.mjs (see the
// nn-dev-domain-verify skill).
//
//   node scripts/domain-rehydrate-notice.mjs --pr <n> [--create]
//   node scripts/domain-rehydrate-notice.mjs --range <from>..<to> [--create]
//   options: --repo <owner/name> (default cogNNitive/cogNNitive)
//            --domains-repo <owner/name> (default cogNNitive/_bluepriNNts)
// Without --create it prints the issue it would post.
import { execFileSync, spawnSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const args = process.argv.slice(2)
const opt = (n) => {
  const i = args.indexOf(n)
  return i === -1 ? undefined : args[i + 1]
}
const repo = opt('--repo') || 'cogNNitive/cogNNitive'
const domainsRepo = opt('--domains-repo') || 'cogNNitive/_bluepriNNts'
const PREFIX = 'iNNfo/specs/bluepriNNts/'
const gh = (a) => spawnSync('gh', a, { encoding: 'utf8' })
const git = (a) => execFileSync('git', a, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })

let files = []
let ref = 'origin/main'
let base = null
let source = ''
let fixes = []
if (opt('--pr')) {
  const n = opt('--pr')
  const r = gh([
    'pr',
    'view',
    n,
    '--repo',
    repo,
    '--json',
    'number,title,url,files,mergeCommit,state,body,closingIssuesReferences',
  ])
  if (r.status !== 0) {
    console.error(r.stderr)
    process.exit(1)
  }
  const pr = JSON.parse(r.stdout)
  files = pr.files.map((f) => f.path)
  if (pr.mergeCommit?.oid) {
    ref = pr.mergeCommit.oid
    base = `${ref}^1`
  }
  source = `PR #${pr.number} ${pr.title} (${pr.state.toLowerCase()}) ${pr.url}`
  fixes = (pr.closingIssuesReferences || []).map((i) => i.number)
  for (const m of String(pr.body || '').matchAll(
    /(?:fix(?:e[sd])?|close[sd]?|resolve[sd]?)\s+#(\d+)/gi,
  ))
    fixes.push(Number(m[1]))
} else if (opt('--range')) {
  const range = opt('--range')
  files = git(['diff', '--name-only', range]).split('\n').filter(Boolean)
  ref = range.split('..')[1] || 'HEAD'
  base = range.split('..')[0]
  source = `commits ${range}`
} else {
  console.error('usage: domain-rehydrate-notice.mjs (--pr <n> | --range a..b) [--create]')
  process.exit(2)
}

const names = [
  ...new Set(
    files.filter((f) => f.startsWith(PREFIX)).map((f) => f.slice(PREFIX.length).split('/')[0]),
  ),
]
  .filter((n) => n && !n.includes('.'))
  .sort()
if (!names.length) {
  console.log(`${source}: no shared bluepriNNt changed; nothing to tell the domaiNNs.`)
  process.exit(0)
}
const versionAt = (at, n) => {
  if (!at) return null
  try {
    return JSON.parse(git(['show', `${at}:${PREFIX}${n}/blueprint.json`])).version || '?'
  } catch {
    return null
  }
}
const version = (n) => versionAt(ref, n) || '(removed)'
// A folder that never had a blueprint.json (the console runtime) is not a bluepriNNt.
const realNames = names.filter((n) => versionAt(ref, n) || versionAt(base, n))
names.length = 0
names.push(...realNames)
if (!names.length) {
  console.log(`${source}: no shared bluepriNNt changed; nothing to tell the domaiNNs.`)
  process.exit(0)
}
// Content changed under an unchanged version: consumers that trust the label miss it.
const unbumped = names.filter(
  (n) => base && versionAt(base, n) && versionAt(base, n) === versionAt(ref, n),
)
if (unbumped.length)
  console.warn(
    `warning: ${unbumped.join(', ')} changed content without a version bump; domaiNN copies will look current by version. Bump it, or rely on the content check (upstream-drift / lineage-audit CONTENT-STALE).`,
  )

// Which domaiNNs asked: the from-domain:<slug> labels of the issues this change fixes.
const domains = new Set()
const fixed = []
for (const n of [...new Set(fixes)]) {
  const r = gh(['issue', 'view', String(n), '--repo', repo, '--json', 'number,title,url,labels'])
  if (r.status !== 0) continue
  const i = JSON.parse(r.stdout)
  const labels = i.labels.map((l) => l.name).filter((l) => l.startsWith('from-domain:'))
  labels.forEach((l) => domains.add(l.slice('from-domain:'.length)))
  fixed.push(`- #${i.number} ${i.title}${labels.length ? ` (${labels.join(', ')})` : ''} ${i.url}`)
}

const list = names.map((n) => `${n} ${version(n)}`).join(', ')
const title = `Rehydrate domaiNN copies: ${list}`
const body = [
  '<!-- posted by cogNNitive scripts/domain-rehydrate-notice.mjs -->',
  `cogNNitive changed shared bluepriNNts in ${source}.`,
  '',
  '| bluepriNNt | before | after |',
  '|---|---|---|',
  ...names.map(
    (n) =>
      `| \`${n}\` | ${versionAt(base, n) || '-'} | ${version(n)}${unbumped.includes(n) ? ' (content changed, same version)' : ''} |`,
  ),
  '',
  fixed.length ? `Fixes these findings filed from a domaiNN:\n${fixed.join('\n')}\n` : '',
  `DomaiNNs that reported it: ${domains.size ? [...domains].map((d) => `\`${d}\``).join(', ') : 'none named; check every domaiNN carrying these bluepriNNts'}.`,
  '',
  '## In _bluepriNNts (nn-domain-upstream §4)',
  '',
  '1. Make sure the installation carries the release (the `nn` skill); `unreleased` in the drift report means it does not yet.',
  '2. `node scripts/xrepo-status.mjs`',
  '3. Per domaiNN: `node scripts/upstream-rehydrate.mjs <slug>` (dry run), then `--apply`, in a worktree.',
  '4. Commit `chore(<slug>): rehydrate ...`, merge, and close this issue with the commit.',
].join('\n')

if (!args.includes('--create')) {
  console.log(`repo:  ${domainsRepo}\nlabel: needs-rehydrate\ntitle: ${title}\n\n${body}`)
  process.exit(0)
}
gh([
  'label',
  'create',
  'needs-rehydrate',
  '--repo',
  domainsRepo,
  '--color',
  'fbca04',
  '--description',
  'cogNNitive changed a shared bluepriNNt; refresh the domaiNN copies',
  '--force',
])
const tmp = path.join(os.tmpdir(), `rehydrate-notice-${process.pid}.md`)
writeFileSync(tmp, body)
const open = gh([
  'issue',
  'list',
  '--repo',
  domainsRepo,
  '--state',
  'open',
  '--label',
  'needs-rehydrate',
  '--json',
  'number,url',
])
const existing = open.status === 0 ? JSON.parse(open.stdout)[0] : null
const r = existing
  ? gh(['issue', 'comment', String(existing.number), '--repo', domainsRepo, '--body-file', tmp])
  : gh([
      'issue',
      'create',
      '--repo',
      domainsRepo,
      '--title',
      title,
      '--body-file',
      tmp,
      '--label',
      'needs-rehydrate',
    ])
if (r.status !== 0) {
  console.error(r.stderr)
  process.exit(1)
}
console.log(existing ? `commented on ${existing.url}` : r.stdout.trim())
