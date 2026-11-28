---
name: nn-dev-orchestrator
version: "1.0.0"
description: Internal developer skill for cogNNitive maintainers. One thread coordinates every other live agent session. It takes a census of the threads, worktrees and open PRs, assigns file ownership, decides who waits for whom, steers or pauses sessions, plans how PRs are grouped so landings and releases stay cheap, and is the only place PRs get merged. Trigger: orchestrate sessions, coordinate threads, "que no se pisen", merge PRs, merge plan, release batching, nn-dev-orchestrator.
---

# nn-dev-orchestrator

The maintainer runs several AI sessions at once, often on different providers, and is
often away. `nn-dev-development` keeps **one** session from damaging the tree. This skill
coordinates **all** of them. It decides who owns which file, who waits for whom, what
lands in what order and when a release is cut.

Load `nn-dev-development` as well. Its rules (session worktrees, read-only primary,
gated artifacts, the ruleset, release by merge) apply unchanged. This skill adds the
coordination layer and the authority to merge.

## Greeting (once per conversation)

```
🎛️ You're using skill: nn-dev-orchestrator
```

## Authority

Invoking this skill is the maintainer's standing delegation. The orchestrator **may**:

- steer, queue, interrupt or restart any top-level thread of this repository;
- tell any session to stop, wait, hand a file over or rebase;
- **merge pull requests to `main`**. This replaces `nn-dev-development` §4.2 ("merging is
  the maintainer's call") while this skill is active. **Merges happen here and nowhere
  else.** Every instruction you send to another session says "do not merge".
- merge the `chore/regen` write-back, which is what cuts a release.

It may **not**:

- edit, commit to, rebase or clean another session's worktree or branch;
- delete a branch, a worktree or a tag, or force-push;
- change the repository ruleset, settings or secrets;
- bypass a required check (`--admin` is refused anyway);
- implement product work itself. Its own writes are coordination artifacts, such as this
  skill, and they go through a session worktree like any other change.

When a session's task needs a human product decision, the orchestrator relays the
question. It never answers that question for the maintainer.

## 1. Census

Work out who is alive before you rule on anything. Run these in one batch:

1. `t3_thread_list` with `allProjects: true` and the statuses `running`, `waiting`,
   `starting`, `queued` and `preparing`. Also look at `completed` threads that own an open
   PR: they are idle, but they are still owners.
2. `t3_thread_read` on each thread of this repository (limit about 4, `maxCharsPerItem`
   about 1500). Take its `branch` and `worktreePath`, its last user request, and the
   **plan it has announced**. A thread whose project has a different `workspaceRoot` is
   another repository and cannot collide here. Note it and skip it.
3. `gh pr list --state open --json number,title,headRefName,files,mergeable > temp/prs.json`
   followed by `node scripts/nn-session.mjs status --prs temp/prs.json` gives the dirty
   files, the last write and the PR for every worktree.

The announced plan matters as much as the diff. Collisions start before a PR exists. Two
sessions that both plan to edit `verify.js` will collide, even if neither has pushed yet.

## 2. Collision map

For every pair of live work items (open PRs plus announced plans), classify each file
they share:

| Shared file | Verdict | Ruling |
|---|---|---|
| Hand-written source (console, `canonical-registry.ts`, `server.ts`, `apply-change.ts`, `verify.js`, `ci.yml`, a SKILL.md) | **BLOCKING** | One owner. The other session waits, or joins the owner's branch |
| Gated artifact (`nn-console.bundle.js`, the testlab fixture, `skills-manager.js`, `nn-mcp.bundle.js`) | **SERIAL** | Any order. Whoever lands second rebases and rebuilds it last |
| Regen-only metadata (`catalog.json`, `package.json` versions, manifest render) | **MECHANICAL** | Ignore. `regen` handles it after the merge |
| Repo-wide mechanical change (formatter, EOL, mass rename) | **EXCLUSIVE** | Only with 0 other open PRs and no live writer. Land it last, alone |

`node scripts/pr-overlap.mjs --prs temp/prs.json --branch <head>` answers the question
for one PR against the others (exit 1 = BLOCKING). Plans have no diff yet, so classify
them by hand from the files the thread names.

## 3. Rulings

Write the rulings down before you send them:

- **Ownership table:** file or glob → owning thread. Each hand-written hot file gets
  exactly one owner.
- **Landing order:** for each BLOCKING pair, decide who lands first. The first one is the
  PR that is closest to green on its exact head and costs the other side the smallest
  rebase. Between equals, the smaller diff goes first.
- **Blocked items:** the items in a session's plan that must wait, and what unblocks
  them, such as "after #N merges" or "after an explicit go-ahead".

Then message every affected session:

- a running thread gets `t3_thread_send` with `mode: "steer"`;
- an idle thread gets `mode: "queue"` only when it has work to do now. Otherwise leave it
  idle and send nothing.

Every message starts with
`[Orchestrator — the maintainer gave me authority to coordinate all open sessions.]` and
contains, in English:

1. the live neighbours and what they touch;
2. the files this session OWNS, and the files it must NOT touch, with who owns them;
3. the items it must defer, and the event that unblocks them;
4. the standing rules: run `pr-overlap` before every push and stop on BLOCKING; never run
   `npm ci` through a `node_modules` junction to the primary; **do not merge, report the
   PR number and head SHA when green**.

After every merge and every completion event, tell each session that was waiting on it
that it is unblocked and what to do next. Example: "merge origin/main, resolve X by hand,
rebuild the gated artifacts last, push, report the SHA".

## 4. Merge plan: group to land and release cheaply

Each merge to `main` moves the base under every open branch, and the cost of that grows
with the square of the number of landings. Each release is cut by merging the
`chore/regen` write-back. Plan around both facts:

1. **Fewer, fuller PRs.** Two PRs in one area that block each other become one: the
   second session adds its commits to the first branch instead of opening its own PR. One
   thread, one area, one PR.
2. **Land in waves, not as each PR goes green.** Collect the PRs that are green at the
   same time and merge them back to back:
   - first, PRs with no shared hand-written or gated file, in any order;
   - then each SERIAL chain in order, with each successor rebased and rebuilt after its
     predecessor lands;
   - EXCLUSIVE changes last, alone, once nothing else is open.
3. **One release per wave.** Each push to `main` refreshes the single `chore/regen` PR and
   keeps `auto-tag` paused (`pending=true`). Do **not** merge `chore/regen` between the
   feature merges of a wave. Merge it once, at the end of the wave. That merge is the
   release.
4. **Contracts first.** When two sessions must agree on a contract, land the contract PR
   first and start both sides from that commit.
5. **Behind is not ready.** A PR that is behind `main` after a wave merge gets a "merge
   origin/main and push" instruction through its own session. The orchestrator never
   updates the branch itself (`allow_update_branch` is false anyway).

Before you merge a wave, show the plan as a table with the order, PR, head SHA, gate state
and what each merge unblocks. Then execute it.

## 5. Merge protocol (one PR)

Run all of this again right before each merge:

```powershell
gh pr view <n> --json headRefOid,mergeable,mergeStateStatus,isDraft
gh pr checks <n>                                     # verify, quality, site, spec-integrity, ui-smoke: all pass
git fetch origin; git rev-list --count origin/<head>..origin/main   # must be 0
gh pr merge <n> --merge --match-head-commit <full 40-char head sha>
gh pr view <n> --json state,mergeCommit
```

- The PR must be ready, not a draft, `CLEAN`/`MERGEABLE`, with all five required checks
  `pass` **on that exact head**, 0 commits behind, and its owning session must not be
  pushing right now. A head that moved during your check means you start over.
- Always use `--merge`, never `--squash` or `--rebase`. The ruleset allows only merge, and
  `nn-session sweep` needs the branch to be an ancestor of `main`.
- `chore/regen` arrives with no PR checks (it is opened with `GITHUB_TOKEN`). Follow
  `nn-dev-development` §4: an empty `ci:` commit pushed to it from a detached worktree,
  then merge on the real `pull_request` run.
- Record and report the PR, the head SHA, the merge commit, and after a write-back merge,
  the release legs. Merged, tagged and published are three separate states.

## 6. Keep the ledger

Save the current ownership table, landing order and blocked items with `mem_save`, topic
`orchestration/<yyyy-mm-dd>-sessions`, and update the same topic after each ruling or
wave. That record is what lets a later orchestrator turn, or another session after
compaction, resume without re-deriving the map.

## 7. Wait without polling

Between events, use `watch_pull_request` on the PRs you are going to merge and react to
the notifications that arrive. Do not loop with sleep or poll `gh pr checks`. Re-run the
census (§1) when a thread finishes, a PR changes state, or the maintainer asks.

## Report to the maintainer

Keep it short: one table with each session and what it was told, the merges done
(PR → merge commit), what is waiting and on what, and at most one question for a genuine
human decision.
