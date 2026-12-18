## Session Start: Load nn-dev-development (MANDATORY)

A new worktree needs a full install before `verify` can pass there; the
hydrate step only links `node_modules`:

```
npm ci
npm ci --prefix skills/nn-sources
```

Without both, `check-licenses` reports `dependency not installed` for packages
that live in the other tree (`@xmldom/xmldom` for `mammoth`, `cognnitive` for
`nn-sources-scripts`) even though `npm ci` in the root succeeded.

At the very start of every session in this repository, before any repository
operation, load the `nn-dev-development` skill via the `skill` tool and follow it:

- Skill name: `nn-dev-development`
- Path: `.agents/skills/nn-dev-development/SKILL.md`

It isolates work in a per-session `git worktree` (under T3 Code via **New worktree** or
`t3_worktree_handoff`; outside T3 via `scripts/nn-session.mjs start`), and holds the
whole development and release process: PRs to `main`, release by merge. Do not skip it,
even for read-only work. Never write to the primary checkout — it is read-only
(integration/release only) and guarded by a `PreToolUse` hook.

**Two-tier skill resolution.** The canonical content for `nn-dev-development`,
`nn-dev-issue-tracking`, `nn-dev-backlog`, `nn-dev-multimodel-review`,
`nn-dev-reduce-technical-debt`, `nn-dev-domain-verify`, `nn-dev-orchestrator`, `nn-dev-maintenance`, `nn-dev-modernize`, `nn-dev-integration`,
`nn-dev-writing-plans`, `nn-dev-test-driven`, `nn-dev-code-review-request`,
`nn-dev-scoped-re-review` and `nn-dev-subagent-driven-development` lives under
`.agents/skills/<name>/SKILL.md`, which Antigravity and Codex resolve directly.
The last six are the process skills extracted from Superpowers.
Claude Code's native `Skill` tool only resolves skills placed under
`.claude/skills/<name>/SKILL.md` (project-scoped) or the user's global
`~/.claude/skills/<name>/SKILL.md`. To make these maintainer-only skills
resolvable by name there too, thin pointer stubs exist at
`.claude/skills/<name>/SKILL.md` for all six — each one just tells the
agent to go read the real file under `.agents/skills/`. If the `Skill` tool
ever again reports "Unknown skill" for one of the `nn-dev-*` skills, do not
block the session on it: read `.agents/skills/<name>/SKILL.md` directly with
Read/Glob as a fallback and proceed.

## Session Start: Load nn-dev-integration (MANDATORY)

Right after `nn-dev-development`, and before planning or implementing anything,
load `nn-dev-integration`:

- Skill name: `nn-dev-integration`
- Path: `.agents/skills/nn-dev-integration/SKILL.md`

It is the precedence table: the backlog decides _what_, `nn-dev-development`
decides _where_, the execution skills decide _how_, and `nn-dev-orchestrator`
merges. Loading it stops a plan from duplicating a backlog entry and an execution
skill from merging.

Then route by task shape, not by habit:

| Shape                                  | Route                                                                    |
| -------------------------------------- | ------------------------------------------------------------------------ |
| One understood change, contained risk  | stay inline (`nn-dev-development` light lane)                            |
| Several independently reviewable units | `nn-dev-writing-plans` then `nn-dev-subagent-driven-development`         |
| Behaviour change with a runnable test  | `nn-dev-test-driven` (a missing import is not a RED)                     |
| After each task, before a merge        | `nn-dev-code-review-request`; a fix round uses `nn-dev-scoped-re-review` |
| Session cost or failure evidence       | AgentView, per the contract in `nn-dev-integration`                      |
| During or after a wave of big changes  | `nn-dev-maintenance` (`checkpoint` or `full` pass)                       |
| Old PR or branch to bring up to date   | `nn-dev-modernize` (decide MODERNIZE, REWORK or CLOSE first)             |

## Blocked git commands

`.claude/settings.json` registers two PreToolUse hooks:

- `.claude/hooks/block-dangerous-git.mjs` refuses the destructive git commands
  whose blast radius is the whole working tree: `reset --hard`, `clean`, `stash`,
  `branch -D`, and `checkout`/`restore` of `.`. They can erase your own
  uncommitted work in one stroke. Staging (`add -A`, `add .`, `commit -a`) is
  allowed — a session worktree only holds your own files. It also refuses a hooks
  override (`-c core.hooksPath=...`) and a forced move of `main`, `master` or `dev`
  (`checkout -B`, `switch -C`, `branch -f`, `update-ref`, `worktree add -B`): Git
  before 2.44 lets those take a branch another worktree has checked out, which
  advances that checkout's HEAD while its index and tree stay behind. Land with
  `git push origin <sha>:main` from a detached worktree.
- `.claude/hooks/guard-primary-tree.mjs` (mirrored by `.agents/hooks.json` for
  Antigravity) denies file edits and `git add`/`commit`/`stash` in the PRIMARY
  checkout, which is read-only (integration/release). Work in a session worktree.

Safe substitutes: `git reset --soft HEAD~1` to drop a commit while keeping the
tree, `cmd /c "git show HEAD:<path> > <path>"` to revert one file (never
`git checkout HEAD -- <path>` or `git restore --worktree`, which `CC Safety Net`
blocks), and `git worktree add --detach <tmp> <sha>` when you need a clean tree
for a build or a release rehearsal. Also avoid `git worktree remove --force` and
`rm -rf` outside the current working directory (`CC Safety Net` blocks both; use
`node scripts/nn-session.mjs stop --id <id>` or explicit in-cwd deletes). `git push`
is deliberately NOT blocked — it carries its own pre-push typecheck hook.

The hooks match on the command text, so a command that merely quotes one of
those patterns is refused too. Verify the rules with
`node .claude/hooks/block-dangerous-git.test.mjs` and
`node .claude/hooks/guard-primary-tree.test.mjs`.

## Canonical Vocabulary & Ubiquitous Language

All agents MUST adhere to the canonical iNNfo level nomenclature and vocabulary:

- **Level 0**: `defiNNition` (meta-specification language)
- **Level 1**: `iNNfo` (concrete specification meta-template) & `meta-bluepriNNt`
- **Level 2**: `bluepriNNt` (domain schema; `template` and `app` are deprecated aliases)
- **Level 3**: `kNNowledge` (domain data model; uncountable noun, e.g. "N kNNowledge documents")
- **Container**: `domaiNN` (workspace container; a domaiNN is itself a kNNowledge document)
- **Storage**: a concept is `compact` (its instances are elements of one document) or `distributed` (each instance is its own instance model); instance model, collection, placement rule and hierarchical id are kNNowledge-level concepts, not new levels. A title is display-only: addressing uses the hierarchical id and the element slug.

Authoritative sources:

- Machine-readable dictionary: [`iNNfo/specs/vocabulary.json`](iNNfo/specs/vocabulary.json)
- Rendered vocabulary & alias guide: [`docs/documentation/content/vocabulary.md`](docs/documentation/content/vocabulary.md)

## No archive is a contract

`openspec/specs/` no longer exists. Its specs were historical records and git keeps
them (`git log -- openspec/specs`). Anything still in force is enforced by a test, a
gate, or a published iNNfo spec under `iNNfo/specs/` — read those, and never rebuild
authority from an archived decision.
