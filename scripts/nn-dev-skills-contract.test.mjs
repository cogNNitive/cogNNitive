import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { join, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

const PROCESS_SKILLS = [
  'nn-dev-integration',
  'nn-dev-writing-plans',
  'nn-dev-test-driven',
  'nn-dev-code-review-request',
  'nn-dev-scoped-re-review',
  'nn-dev-subagent-driven-development',
]

function read(path) {
  return readFileSync(join(ROOT, path), 'utf8')
}

function frontmatter(source) {
  const lines = source.replace(/^\uFEFF/, '').split(/\r?\n/)
  assert.equal(lines[0].trim(), '---', 'file must start with a frontmatter fence')
  const end = lines.indexOf('---', 1)
  assert.ok(end > 0, 'frontmatter must be closed')
  const fields = {}
  for (const line of lines.slice(1, end)) {
    const match = /^([a-z]+):\s*(.*)$/.exec(line)
    if (match) fields[match[1]] = match[2].trim()
  }
  return fields
}

test('every process skill exists with valid frontmatter', () => {
  for (const name of PROCESS_SKILLS) {
    const path = `.agents/skills/${name}/SKILL.md`
    assert.ok(existsSync(join(ROOT, path)), `${path} must exist`)
    const fields = frontmatter(read(path))
    assert.equal(fields.name, name, `${path} name must match its directory`)
    assert.match(
      (fields.version ?? '').replace(/^"|"$/g, ''),
      /^\d+\.\d+\.\d+$/,
      `${path} needs a semver version`,
    )
    assert.ok(
      (fields.description ?? '').length > 60,
      `${path} needs a description long enough to trigger`,
    )
    assert.match(fields.description ?? '', /Trigger:/, `${path} description needs a Trigger:`)
  }
})

test('every process skill has a Claude pointer stub to its canonical file', () => {
  for (const name of PROCESS_SKILLS) {
    const stubPath = `.claude/skills/${name}/SKILL.md`
    assert.ok(existsSync(join(ROOT, stubPath)), `${stubPath} must exist`)
    const stub = read(stubPath)
    assert.ok(stub.includes('pointer stub'), `${stubPath} must say it is a pointer stub`)
    assert.ok(
      stub.includes(`.agents/skills/${name}/SKILL.md`),
      `${stubPath} must point at the canonical file`,
    )
    assert.equal(frontmatter(stub).name, name, `${stubPath} name must match`)
  }
})

test('the precedence table names the authority skills', () => {
  const source = read('.agents/skills/nn-dev-integration/SKILL.md')
  for (const authority of ['nn-dev-backlog', 'nn-dev-development', 'nn-dev-orchestrator']) {
    assert.ok(source.includes(authority), `nn-dev-integration must name ${authority}`)
  }
  assert.ok(source.includes('AgentView'), 'nn-dev-integration must carry the evidence contract')
})

test('no simulated RED is permitted by the extraction', () => {
  const tdd = read('.agents/skills/nn-dev-test-driven/SKILL.md')
  const sdd = read('.agents/skills/nn-dev-subagent-driven-development/SKILL.md')
  const plans = read('.agents/skills/nn-dev-writing-plans/SKILL.md')
  for (const source of [tdd, sdd, plans]) {
    assert.match(
      source,
      /simulated RED|missing import|linker error/i,
      'the RED rule must travel with the skill that needs it',
    )
  }
})

test('nn-dev-development links the extracted execution path', () => {
  const source = read('.agents/skills/nn-dev-development/SKILL.md')
  assert.ok(source.includes('nn-dev-integration'), 'step 4 must point at the precedence skill')
  assert.ok(
    source.includes('nn-dev-subagent-driven-development'),
    'step 4 must point at the subagent execution skill',
  )
})

test('development skills require an explicit blueprint ownership and propagation check', () => {
  const development = read('.agents/skills/nn-dev-development/SKILL.md')
  const integration = read('.agents/skills/nn-dev-integration/SKILL.md')

  assert.match(development, /owning repository/i)
  assert.match(development, /local composition/i)
  assert.match(development, /propagation/i)
  assert.match(integration, /repository ownership/i)
  assert.match(integration, /distributed bluepriNNt/i)
})

test('AGENTS.md registers every process skill at both tiers', () => {
  const agents = read('AGENTS.md')
  for (const name of PROCESS_SKILLS) {
    assert.ok(agents.includes(name), `AGENTS.md must register ${name}`)
  }
})

test('AGENTS.md makes nn-dev-integration a session-start skill', () => {
  const agents = read('AGENTS.md')
  assert.match(
    agents,
    /## Session Start: Load nn-dev-integration \(MANDATORY\)/,
    'nn-dev-integration needs its own mandatory session-start section',
  )
  assert.ok(
    agents.includes('.agents/skills/nn-dev-integration/SKILL.md'),
    'the session-start section must name the canonical path',
  )
})

test('session ledgers are git-ignored', () => {
  assert.match(read('.gitignore'), /^\.superpowers\/$/m, '.superpowers/ must be ignored')
})

test('nn-dev-domain-verify closes the loop with the domaiNN repo', () => {
  const path = '.agents/skills/nn-dev-domain-verify/SKILL.md'
  const fields = frontmatter(read(path))
  assert.equal(fields.name, 'nn-dev-domain-verify')
  assert.match((fields.version ?? '').replace(/^"|"$/g, ''), /^\d+\.\d+\.\d+$/)
  assert.match(fields.description ?? '', /Trigger:/)
  const body = read(path)
  assert.match(body, /from-domain:/, 'inbound issues are labelled from-domain:<slug>')
  assert.match(body, /domain-rehydrate-notice\.mjs/, 'outbound notice is named')
  const stub = read('.claude/skills/nn-dev-domain-verify/SKILL.md')
  assert.ok(stub.includes('pointer stub') && stub.includes(path))
  assert.ok(existsSync(join(ROOT, 'scripts/domain-rehydrate-notice.mjs')))
  assert.match(read('.agents/skills/nn-dev-development/SKILL.md'), /nn-dev-domain-verify/)
})

test('nn-dev-maintenance conducts the pass by delegating to the owning skills', () => {
  const path = '.agents/skills/nn-dev-maintenance/SKILL.md'
  const fields = frontmatter(read(path))
  assert.equal(fields.name, 'nn-dev-maintenance')
  assert.match((fields.version ?? '').replace(/^"|"$/g, ''), /^\d+\.\d+\.\d+$/)
  assert.match(fields.description ?? '', /Trigger:/)
  const body = read(path)
  for (const owner of [
    'nn-repo-state',
    'nn-dev-orchestrator',
    'nn-dev-development',
    'nn-dev-reduce-technical-debt',
    'nn-dev-backlog',
    'nn-dev-domain-verify',
  ]) {
    assert.ok(body.includes(owner), `nn-dev-maintenance must delegate to ${owner}`)
  }
  assert.match(body, /`checkpoint`/, 'the cheap in-wave mode must be named')
  assert.match(body, /`full`/, 'the post-wave mode must be named')
  assert.match(body, /Never bypass a hook/, 'blocked deletions are handed over, not routed around')
  assert.ok(existsSync(join(ROOT, '.agents/skills/nn-dev-maintenance/references/briefs.md')))
  const stub = read('.claude/skills/nn-dev-maintenance/SKILL.md')
  assert.ok(stub.includes('pointer stub'))
  assert.ok(stub.includes('.agents/skills/nn-dev-maintenance/SKILL.md'))
  assert.ok(read('AGENTS.md').includes('nn-dev-maintenance'), 'AGENTS.md must register it')
})

test('nn-dev-modernize decides before it pushes and leaves merging to the orchestrator', () => {
  const path = '.agents/skills/nn-dev-modernize/SKILL.md'
  const fields = frontmatter(read(path))
  assert.equal(fields.name, 'nn-dev-modernize')
  assert.match((fields.version ?? '').replace(/^"|"$/g, ''), /^\d+\.\d+\.\d+$/)
  assert.match(fields.description ?? '', /Trigger:/)
  const body = read(path)
  for (const disposition of ['MODERNIZE', 'REWORK', 'CLOSE']) {
    assert.ok(body.includes(`\`${disposition}\``), `the ${disposition} disposition must be named`)
  }
  assert.match(body, /Never merge, close, retarget or comment unasked/)
  assert.match(body, /nn-dev-orchestrator/, 'merge authority stays with the orchestrator')
  const stub = read('.claude/skills/nn-dev-modernize/SKILL.md')
  assert.ok(stub.includes('pointer stub'))
  assert.ok(stub.includes(path))
  assert.ok(read('AGENTS.md').includes('nn-dev-modernize'), 'AGENTS.md must register it')
})

test('the review-loop budget stays below the per-task cap it refers to', () => {
  const review = read('.agents/skills/nn-dev-code-review-request/SKILL.md')
  assert.match(review, /stop after 3 fix rounds/i)
  assert.match(review, /ceiling, not the default/)
  assert.match(read('.agents/skills/nn-dev-scoped-re-review/SKILL.md'), /Five rounds maximum/)
})
