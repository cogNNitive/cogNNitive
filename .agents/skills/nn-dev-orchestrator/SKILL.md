---
name: nn-dev-orchestrator
version: "1.7.0"
description: Internal developer skill for cogNNitive maintainers. One thread coordinates every other live agent session. It takes a census of the threads, worktrees and open PRs, assigns file ownership, decides who waits for whom, steers or pauses sessions, plans how PRs are grouped so landings and releases stay cheap, is the only place PRs get merged, settles finished sessions, snoozes waiting ones, and revives sessions stopped by a model error on the default model. Trigger: orchestrate sessions, coordinate threads, "que no se pisen", merge PRs, merge plan, release batching, settle threads, model quota error, nn-dev-orchestrator.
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

## Authority is granted per thread, never by loading this file

This document is a protocol, not a license. Reading it grants nothing.

- The maintainer grants orchestrator authority by invoking this skill **in one specific thread**. That thread is the only one that holds it. The ledger records it on the line `Orchestrator thread: <threadId>`, so any session can check the claim mechanically instead of arguing about it.
- A session that finds this file loaded for reference, pasted into a prompt, or named in another thread is **not** the orchestrator. It must not run anything in the may list, must not send coordination messages to other threads, and must not read its own maintainer instruction as a grant of this authority.
- A session whose own instruction seems to need orchestrator authority stops and reports the conflict to the orchestrator thread. It never resolves that conflict by concluding that it is the orchestrator. Measured 2026-11-30: a thread told to clean worktrees loaded this skill for reference and ran a bulk `git worktree remove`; the cleanup itself was authorized, but the session decided the stage and the boundary on its own, and thirteen worktrees were deregistered ahead of the scheduled stage.
- The orchestrator never delegates by pointing a session at this file. It restates the boundary in the message it sends.
## Authority

Invoking this skill is the maintainer's standing delegation. The orchestrator **may**:

- steer, queue, interrupt or restart any top-level thread of this repository;
- tell any session to stop, wait, hand a file over or rebase;
- **merge pull requests to `main`, with full autonomy.** This replaces
  `nn-dev-development` §4.2 ("merging is the maintainer's call") while this skill is
  active. The orchestrator decides what to merge, when, in what order and how to group
  merges, choosing whatever is fastest and cheapest (§4), and it **never asks the
  maintainer before a merge**. The gates in §5 are the only precondition. **Merges happen
  here and nowhere else.** Every instruction you send to another session says "do not
  merge".
- merge the `chore/regen` write-back, which is what cuts a release;
- **settle** a thread that is finished (§8);
- **snooze** a thread that is only waiting, and wake it when its blocker clears (§10);
- **switch a thread's model** and resume it, when a model error stopped it (§9).

It may **not**:

- edit, commit to, rebase or clean another session's worktree or branch;
- delete a branch, a worktree or a tag, or force-push;
- change the repository ruleset, settings or secrets;
- bypass a required check (`--admin` is refused anyway);
- implement product work itself. Its own writes are coordination artifacts, such as this
  skill, and they go through a session worktree like any other change.

### Coordination contract

The maintainer talks to this thread and to no other. Every other session reports here and asks here.

- A session never asks the maintainer directly, never invokes `nn-dev-orchestrator`, and never spawns a reviewer or a second coordinator. Its questions land in its report, addressed to the orchestrator.
- The orchestrator answers everything technical or operational: which surface a change owns, how to test it, whether it collides, who waits for whom, when to rebase, what to drop.
- Everything that changes product behaviour, a contract others consume, a release shape, a guard or a doctrine goes to the maintainer as two to four options with a recommendation, never as a sentence buried in a report.
- When the report of a session contradicts its brief, the brief loses. Its verification against the current code is evidence; the brief is a guess written earlier. Measured 2026-11-30: a brief asked for four tests `79ba7a944` had already written and named two paths that do not exist. The session stopped, proved both, and was right.
- **Check the brief against `main` before dispatching, not after.** In the same batch as the census, fetch and confirm the outcome the brief asks for is still missing: `git log origin/main --oneline -20`, then `git grep` or `bash -c 'git show origin/main:<path>'` for the exact symbol, message or file the brief changes. A brief written from a stale tracker row dispatches work `main` already carries. Measured 2026-12-01: at least five sessions were dispatched for work already merged, and produced tracker-only PRs — one spent 75 minutes to add 13 lines. A session that finds its own brief already landed reports the commit that landed it and closes; it never opens a tracker-only PR to record the discovery.
- **A handoff carries the identity of the session it comes from.** When the orchestrator launches a new session from an existing one, or asks a session to continue another's work, the message names the source session id, its transcript path, and - for procedure work - the run and step being continued. Measured 2026-12-15: a session handed off without them could not find its predecessor in the session index and searched the disk for the transcript by hand.

## 1. Census

Work out who is alive before you rule on anything. Run these in one batch:

1. `t3_thread_list` with `allProjects: true` and the statuses `running`, `waiting`,
   `starting`, `queued` and `preparing`, plus `failed` and `interrupted` (candidates for
   §9). Also look at unsettled `completed` threads: the ones that own an open PR are idle
   but still owners, and the rest are candidates for §8.
2. `t3_thread_read` on each thread of this repository (limit about 4, `maxCharsPerItem`
   about 1500). Take its `branch` and `worktreePath`, its last user request, and the
   **plan it has announced**. A thread whose project has a different `workspaceRoot` is
   another repository and cannot collide here. Note it and skip it.
   **Landing rule, any repository:** land by `git push origin <sha>:main` from a detached
   worktree. Never move a branch another worktree has checked out (`checkout -B`,
   `switch -C`, `branch -f`, `update-ref` on `main`/`dev`): its HEAD advances while its
   index and tree stay behind. Never commit in a worktree another live session owns. Never
   pass `-c core.hooksPath=`.
3. `node scripts/nn-session.mjs status` gives the dirty files, the last write, and the open PR
   for every worktree (it calls `gh` itself; no `temp/prs.json` export is needed).

**Attribute a PR by branch and worktree, never by author.** Every session in this
repository pushes under the maintainer's single GitHub account, so `--author "@me"`
returns *every* session's PRs to *every* session, and an author filter cannot tell them
apart. `t3_thread_list` gives each thread its `branch` and `worktreePath`; match those
against `headRefName` and the worktree list. When a handoff names a session as the owner
of something, this is the only check that settles it.

Observed 2026-11-29: a PR was handed to the wrong session twice, both times because the
author looked like the recipient's. The receiving session was right to refuse; it held
`git worktree list` evidence that the branch belonged to another worktree. When two
sessions disagree about ownership, the worktree list and the PR's `headRefName` are the
tiebreakers, and the referee should say so before asking anyone to act.

The announced plan matters as much as the diff. Collisions start before a PR exists. Two
sessions that both plan to edit `verify.js` will collide, even if neither has pushed yet.

4. **Ground truth, not the session's account of it.** Anything a session claims — that a
   skill exists, that a file changed, that a requirement landed — is a claim about
   `origin/main` until you verify it there. Never settle a thread, never rule a collision
   resolved, and never report an item finished from a thread's own description or from a
   tracker document it wrote. §8 is where that rule gets enforced.

**A search that finds nothing here has not proved absence.** `.agents/`, `.claude/` and
`temp/` are hidden, and `ripgrep` and a `hidden: false` glob both skip them without saying
so. Ask git instead:

```powershell
git ls-tree -r --name-only origin/main          # every path, hidden ones included
git grep -n "<pattern>" origin/main -- <path>   # reliable; Select-String "dir\*.ts" does not recurse
```

Observed 2026-11-29: a skill was reported missing because the search ran without `--hidden`
while the working tree sat 457 commits behind `origin/main`. Neither fact announced itself.

### 1.1 Pending work lives in GitHub Issues (plus open delta specs)

A repository can have no open PR, every check green and nothing running, and still carry
unfinished work. "0 open PRs" is not "no work", and reporting a repository idle from the
PR list alone schedules cleanup while real work sits unattended.

Before calling anything idle, inventory the pending queue in the same batch as the PR census:

```powershell
gh issue list --state open --limit 50 --json number,title,labels
git ls-tree --name-only origin/main -- openspec/changes/   # unarchived delta specs
```

GitHub Issues is the primary pending queue (legacy `odd/tasks/*.md` rows were migrated
there; check `odd/tasks/` only when verifying an old reference). Verify each open item
against `origin/main` before dispatching, because blockers and trackers rot fast.

Order follows the queue, not the mess. Cleanup, branch deletion, a release with nothing
to release and any other chore come **after** the pending queue, unless the maintainer
says otherwise.

One session per coherent area is the natural unit, not one per issue: items sharing a
surface share a session and a worktree, while disjoint areas run in parallel.
## 2. Collision map

For every pair of live work items (open PRs plus announced plans), classify each file
they share:

| Shared file | Verdict | Ruling |
|---|---|---|
| Hand-written source (console, `canonical-registry.ts`, `server.ts`, `apply-change.ts`, `verify.js`, `ci.yml`, a SKILL.md) | **BLOCKING** | One owner. The other session waits, or joins the owner's branch |
| Gated artifact (`nn-console.bundle.js`, the testlab fixture, `skills-manager.js`, `nn-mcp.bundle.js`) | **SERIAL** | Any order. Whoever lands second rebases and rebuilds it last |
| Regen-only metadata (`catalog.json`, `package.json` versions, manifest render) | **MECHANICAL** | Ignore. `regen` handles it after the merge |
| Repo-wide mechanical change (formatter, EOL, mass rename) | **EXCLUSIVE** | Only with 0 other open PRs and no live writer. Land it last, alone |

`node scripts/pr-overlap.mjs --branch <head>` answers the question
for one PR against the others (exit 1 = BLOCKING). Plans have no diff yet, so classify
them by hand from the files the thread names.

### 2.1 `pr-overlap` is not the census

`pr-overlap` compares **open PRs only**. Three live writers are invisible to it, and each
of them can be the one holding the file you are about to claim:

- a worktree with **uncommitted** work — no PR exists yet, so there is nothing to compare;
- a PR that **merged minutes ago** — its changes are on `main` but it is no longer open, so
  your branch can collide with code that already landed;
- a **conflicted** PR — GitHub creates no `pull_request` run when it cannot build the test
  merge commit, so there is no CI and no visible signal at all.

So run `node scripts/nn-session.mjs status` **before** `pr-overlap`,
and treat a dirty worktree as a live writer with the same BLOCKING weight as an open PR.
"Clean" from `pr-overlap` means "no open PR shares this file", never "nobody is writing
it".

The same blindness makes **your own branch state** unreliable as evidence about other
sessions. A file you committed on your own branch is not another session's uncommitted
work, and a SHA shared with another worktree does not imply shared content. When a handoff
or a report names someone as the owner of a dirty file, confirm it with
`git -C <worktree> status --short -- <path>` across the census before acting on it. If no
worktree reports it dirty, the premise is wrong and the message should be corrected rather
than relayed.

### 2.2 One hot file, two sessions: compare the intent, not the diff

When two sessions genuinely own the same hand-written file, a conflict is not a merge
problem to resolve mechanically — it is a signal that the two wrote different answers to
the same question. Resolve it by intent:

1. Read what each side set out to change, from its commit message and the thread report.
2. Decide which version the file should carry. Often the later one already covers the
   earlier one's ground.
3. Rebase the loser rather than merging, then re-apply **only the parts the winner does
   not already cover**. Delete the duplicated prose instead of both versions coexisting.

Measured 2026-11-29: two sessions independently hardened §8 of this skill against
unverified settle claims, from the same incident, within the same hour. A mechanical
conflict resolution would have left the same rule stated twice in two voices. Rebasing and
diffing the intent kept one statement of the rule and only the genuinely new material.

## 3. Rulings

Write the rulings down before you send them:

- **Ownership table:** file or glob → owning thread. Each hand-written hot file gets
  exactly one owner.
- **Landing order:** for each BLOCKING pair, decide who lands first. The first one is the
  PR that is closest to green on its exact head and costs the other side the smallest
  rebase. Between equals, the smaller diff goes first.
- **Blocked items:** the items in a session's plan that must wait, and what unblocks
  them, such as "after #N merges" or "after an explicit go-ahead".

Then write the ruling to the ledger **before** you send it (§6). The ledger line is the
order; the message is the notification:

- a running thread gets `t3_thread_send` with `mode: "steer"`;
- an idle thread gets `mode: "queue"` only when it has work to do now. Otherwise leave it
  idle and send nothing;
- **when the send is refused, the order still stands.** A refusal never changes the ruling
  and never becomes the reason to ask the maintainer for permission again. Follow §6.1:
  record the delivery as `undelivered`, say so in one line, and let the worker pick the
  order up from the ledger on its next turn.

Every message starts with
`[Orchestrator <threadId> — the maintainer gave me authority to coordinate all open sessions.]`
(using your own `threadId`, so every worker knows the exact active orchestrator thread) and
contains, in English:

1. the live neighbours and what they touch;
2. the files this session OWNS, and the files it must NOT touch, with who owns them;
3. the items it must defer, and the event that unblocks them;
4. the standing rules: run `pr-overlap` before every push and stop on BLOCKING; never run
   `npm ci` through a `node_modules` junction to the primary; **do not merge, report the
   PR number and head SHA when green**;
5. the coordination boundary: **do not invoke `nn-dev-orchestrator` and do not spawn a
   reviewer or a second coordinator.** Coordination and review arrive from this thread and
   from nowhere else. A session that orchestrates or reviews its own work duplicates a seat
   this thread already fills, and its verdict counts for nothing.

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
   release. Measured 2026-12-10 (#1445): merging `chore/regen` (#1444) immediately after
   #1441 while #1440 and #1437 were still open shipped partial work, forced both open PRs
   to pay a second rebase of the same generated artifacts, and skewed `nn-console.bundle.js`
   between `0.88.1` (#1440) and `0.96.0` (#1437). `scripts/pr-ready.mjs` enforces this as
   the `wave-clear` assertion on `chore/regen`.
4. **Contracts first.** When two sessions must agree on a contract, land the contract PR
   first and start both sides from that commit.
5. **Behind is fine when disjoint.** The ruleset does not require branches to be up to
   date (`strict_required_status_checks_policy: false`). Requiring 0 behind would force
   a rebase and a new CI run on every PR after every merge, and that cost is exactly what
   waves exist to avoid. A PR that is behind `main` can still merge when **none** of the
   files it changes was changed on `main` since its merge base (the §5 disjointness
   check). If they overlap, the PR gets a "merge origin/main and push" instruction through
   its own session and merges on the new green head. The orchestrator never updates the
   branch itself (`allow_update_branch` is false anyway).

Before you merge a wave, write the plan as a table with the order, PR, head SHA, gate
state and what each merge unblocks. Then execute it straight away, without waiting for
confirmation: the table is a record, not a request. A single PR that is green and
unblocks nothing else may also land on its own when waiting for a wave would only delay
it.

## 5. Merge protocol (one PR)

Run all of this again right before each merge:

```powershell
gh pr view <n> --json headRefOid,mergeable,mergeStateStatus,isDraft
gh pr checks <n>                                     # verify, quality, site, spec-integrity, ui-smoke: all pass
git fetch origin; $mb = git merge-base origin/main origin/<head>
git diff --name-only $mb origin/main   # files main changed since the base
git diff --name-only $mb origin/<head> # files the PR changes; the two lists must not intersect
gh pr merge <n> --merge --match-head-commit <full 40-char head sha>
gh pr view <n> --json state,mergeCommit
```

- The PR must be ready, not a draft, `CLEAN`/`MERGEABLE`, with all five required checks
  `pass` **on that exact head**, either 0 commits behind or disjoint from everything that
  landed since its base (§4.5), and its owning session must not be pushing right now. A
  PR that moves a gated artifact (the console bundle, the testlab fixture,
  `skills-manager.js`, the mcp bundle) must be 0 behind whenever another PR moved the
  same artifact since its base. A head that moved during your check means you start over.
- Always use `--merge`, never `--squash` or `--rebase`. The ruleset allows only merge, and
  `nn-session sweep` needs the branch to be an ancestor of `main`.
- `chore/regen` is opened with `REGEN_PR_TOKEN` and gets a real `pull_request` run; run
  `node scripts/pr-ready.mjs --pr <n>` and merge it only once its five required checks pass
  on its exact head **and** `wave-clear` passes (no open feature PR still touches a gated
  artifact; §4.3). If a legacy bot-authored write-back PR exists, close it once — never push
  an empty `ci:` commit.
- Record and report the PR, the head SHA, the merge commit, and after a write-back merge,
  the release legs. Merged, tagged and published are three separate states.

## 6. Keep the ledger

Save the current ownership table, landing order and blocked items with `mem_save`, topic
`orchestration/<yyyy-mm-dd>-sessions`, and update the same topic after each ruling or
wave. That record is what lets a later orchestrator turn, or another session after
compaction, resume without re-deriving the map. Start it with its own identity, so a turn
that finds it knows what it is holding:

```
# Orchestrator ledger
Orchestrator thread: <threadId>

## Orders
| # | thread | ruling | delivery |
| --- | --- | --- | --- |
| 1 | <threadId or title> | <what it must do, and the event that unblocks it> | undelivered |
```

**The orders table is the emission channel, not a copy of it.** That table is what makes a
ruling survive a refused send: a worker reads its own row on its next turn, so an
undelivered order still arrives, only later. Three rules follow from it:

- **Write the order before you send it**, and leave it undelivered until a send comes back
  success. A refused send changes only the delivery column; it never rewrites the ruling
  and never becomes a reason to ask the maintainer for permission again.
- **A worker reads the ledger before its first action of a turn.** One search on
  orchestration/ and one read of the full topic. A row naming its thread that it has not
  acted on is an instruction, not a suggestion. If the message also arrives, the two say
  the same thing.
- **The ledger is not a chat.** A worker writes back one line, done or blocked, with the
  order number, and nothing else; anything longer is the ordinary report.

**Resume before you re-derive.** On the first turn of a session, and on every turn after a
compaction, look for the ledger *before* running the census:

```
mem_search(query: "orchestration/", project: "<project>")
mem_get_observation(id)          # the full ledger, never the search preview
```

A ledger that exists is the map: read it, run the census only to refresh the parts it
names, and say what changed since it was written. A ledger that is absent means you derive
the map once and the first thing you write is the new one. Never rebuild the map from
memory — after a compaction the ledger and `git log` are the two things still true, and
your recollection of the rulings is not one of them.

## 6.1 Emission channel: one run per send

Sending is not a property of this skill or of a title. `t3_thread_send`, `t3_thread_launch`,
`t3_thread_organize`, `link_pull_request`, `delegate_task` and `settle` all require that the
calling provider owns an **active run of its own thread at the instant of the call**. When
it does not, the server answers:

```
parent_not_active - "The calling provider no longer owns an active thread run."
```

Read it literally. It does not say "the target is closed". It says **the caller has no live
run right now**, and the target is irrelevant. Two facts follow, both mechanical:

- **You can only speak while you are generating.** The end of your turn closes the channel:
  the next send, in a later turn, is refused until something starts a run in this thread.
- **Any run in this thread opens the channel, and its end closes it.** If another session
  works in this thread (a subagent, a delegated continuation), its run keeps the channel
  open while it lasts; when that run finishes while the thread is not answering, the
  channel is gone. That is why a channel that "worked a minute ago" is refused now: the
  run that made it work belonged to somebody else.

What the server actually checks (read from the T3 Code server bundle, unchanged since
2026-12-10): `assertLiveCaller` passes only when the caller shell has `archivedAt === null`,
a matching `providerInstanceId`, and `activeRunId !== null` or a pending background task
that belongs to that provider. **`currentThreadId` is not part of that test.** Blaming it is
the wrong diagnosis and has cost whole sessions: on 2026-12-13 the orchestrator reported a
"rotating owner thread" while its own traces showed every send accepted.

### The rules

1. **Write the order to the ledger, then try to send it** (§6). A refused send downgrades
   the delivery to `undelivered`; it never rewrites the ruling and never becomes a reason to
   ask the maintainer for permission again.
2. **Never loop on `parent_not_active`.** A retry inside the same turn cannot create a run.
   Do the listing and the sending in one run, and send before you report: a message emitted
   after `turn.complete` is a lost message.
3. **Diagnose with evidence, not from memory.** Before you explain a refusal, run
   `node scripts/t3-channel.mjs` (or `--all`). It reads the server trace logs, read-only,
   and says which emissions were refused, when, and how the last one ended. A `clean`
   verdict with successful sends is proof the channel worked; `no-emissions` proves nothing
   either way and must be reported as such.
4. **Tell the worker through the ledger.** An `undelivered` order still arrives: the worker
   reads its row on its next turn. State the refusal in one line, name the threads it holds,
   and stop. Never read the ruling in a later turn as if the worker had received it.
5. **Keep emission separate from decision.** Authority is granted per thread (see "Authority
   is granted per thread"), but *emission* may be handed to a second thread when the first
   loses its turn:
   - the thread the maintainer invoked holds the authority, the ledger and the rulings;
   - when it loses emission it records the ledger line
     `Emission channel: <threadId> (from <threadId>, since <yyyy-mm-dd>)` and keeps
     deciding and reading;
   - the emission thread only forwards messages and reports "delivered" or "refused". It
     never makes rulings, never merges and never edits the ledger;
   - when the original thread regains its turn it takes emission back and deletes the line.
     Two live emission channels is the same failure as two orchestrators.
6. **Probes and subagents are born outside the orchestrator process.** Creating one from
   the orchestrator thread is what moves work off it. Never let a probe own coordination
   work.
7. **One orchestrator thread per project.** Two threads holding coordination lost two
   deliveries on 2026-12-04 because each assumed the other had sent it. When you find a
   second one, the ledger decides which is real; the other becomes a mirror that reports
   and does not send.
8. **The maintainer is the cheapest reset.** A message from the maintainer in the
   orchestrator thread starts a run and restores the channel. Ask for it once, in one line,
   when nothing else can carry the order; do not make it the default reaction to the first
   refusal.

### What this is not

It is not permission to spawn a second coordinator, and it is not a reason to restart the
T3 server. A restart drops every live session and its in-memory state, and it is not the
fix: the message you type afterwards is. When someone says a restart helped, the cause was
the run that message started, and `scripts/t3-channel.mjs` shows it.

## 7. Wait without polling

Between events, use `watch_pull_request` on the PRs you are going to merge and react to
the notifications that arrive. Do not loop with sleep or poll `gh pr checks`. Re-run the
census (§1) when a thread finishes, a PR changes state, or the maintainer asks.

## 8. Settle finished sessions
### A finished turn is never an idle thread

Every thread that ends a turn lands in exactly one state, and the orchestrator picks it:

| State | Condition | Action |
| --- | --- | --- |
| working | a live run or a queued message | nothing |
| waiting on the orchestrator | finished its turn with an open PR or an open question | review, merge or answer, then settle |
| snoozed | idle and only waiting on an event from another thread | `snooze` with the wake event |
| settled | task done, PRs merged or closed, work on `origin/main`, nothing left to say | `settle` |

A thread that sits `completed` with an open PR is not finished: it is the queue of the orchestrator, and leaving it there is the orchestrator being late, not the thread being idle. Measured 2026-11-30: three threads sat `completed` with green PRs while the orchestrator called them not settleable yet; the correct reading was that the orchestrator owed three merges.

At every census, settle (`t3_thread_organize`, `action: "settle"`) each top-level thread
of this repository that meets **all** of these conditions:

- its status is `completed` or `idle`: no active run, no queued message, no pending
  background task;
- every PR linked to it is merged or closed;
- its last assistant message asks the maintainer nothing that is still open. A question
  that a merge has already answered counts as answered;
- its worktree has no uncommitted or unpushed work (`nn-session status` shows `clean`, and
  `git log origin/main..HEAD` is empty or holds only merged commits);
- **the work it says it did is on `origin/main`.** Not "its PR is merged": check the
  requirements it claims against the merged tree, `git grep -n "<pattern>" origin/main --
  <path>` per requirement, or the PR's file list against `main` when the claim is a whole
  file (§1 has the reliable forms);
- no ruling in §3 is still waiting on it.

Do not settle:

- a pinned thread, or a thread the maintainer snoozed: those are the maintainer's choice.
  A thread the orchestrator snoozed itself (§10, recorded in the ledger) may be settled
  once it is finished;
- a thread from another project;
- this orchestrator thread while it still watches a PR.

A subagent thread is settled together with its parent, never on its own.

When the only blocker is uncommitted work, such as an analysis document or a decision
record, do not settle the thread. Queue it an instruction to commit exactly those paths,
push and open a PR, which the orchestrator then merges. Settle it after the merge.

**A merged PR is not evidence that the work is there.** Measured 2026-11-29:
`odd/tasks/code-audit-2026-11-28.md` still read `- [ ] T3 ... PR #1040, open, head
65a2ea96` after #1040 had merged as `bfbc4b19`. The line was written before the merge and
nothing rewrote it. A settle that trusted that tracker would have kept a finished thread
open; the mirror case — a tracker claiming done over work that never landed — closes a
thread that is not finished, and that one loses work instead of delaying it. Verify against
`origin/main`, never against the document that makes the claim. One pass with
`Select-String -Path "dir\*.ts"` reported three requirements missing that were present: it
does not recurse.

Report every thread you settled, by its link, in the final table.

## 9. Revive a session stopped by a model error

A thread whose last run is `failed` or `interrupted` **because of the model or provider**,
not because of its task, is revived on the default model. The signals are a quota or rate
limit (`quota reached`, `rate limit`, `429`), `overloaded`, an authentication or billing
error, `provider unavailable`, or a run that failed within seconds of starting with no
tool calls.

1. **Choose the default model.** Use the project's `defaultModelSelection`
   (`t3_project_read`) when one is set. Otherwise use **`opencode` /
   `opencode-go/deepseek-v4.1-flash`**, the model the maintainer uses for recovery. Pick it
   from `orchestrator_capabilities`, and never pick the provider that just failed.
2. **Clear the dead queue.** If a run is still queued on the failed provider, interrupt
   it before switching (`t3_thread_interrupt`), so it cannot fire against the exhausted
   quota.
3. **Switch** with `t3_thread_configure` and `modelSelection: { provider/instanceId,
   model }`. Permission modes stay as they are.
4. **Resume** with `t3_thread_send` and `mode: "queue"`. Start the message with the
   orchestrator header, then say: "The previous model stopped on `<error>`. You are now on
   `<model>`. Re-read your last plan and the git state of your worktree, then continue
   from the last verified step. Repeat nothing that already landed." Add the thread's
   current rulings from §3.
5. **One attempt per incident.** If the thread fails again on the default model, do not
   rotate through other models. Leave it stopped and report the thread, both errors and
   the last good step to the maintainer.

A task failure is a different case: red tests, a refused command, or a hook denial. It
is never fixed by switching the model. Handle it through the ordinary rulings.

## 9a. When the orchestrator itself is refused with `parent_not_active`

`parent_not_active` ("The calling provider no longer owns an active thread run") is not a
task failure and not a model error. It means the orchestrator thread has no live run of its
own at that instant, so `t3_thread_send`, `create_threads`, `delegate_task`,
`link_pull_request` and `settle` are refused for a reason that has nothing to do with the
work being dispatched. The full model is §6.1; this section is the sequence to follow when it
already happened.

- **Never probe the API by creating threads.** Use `t3_thread_list` (read-only) to read
  state; a probe thread strands itself in `preparing` or `interrupted` with nobody to
  settle it. Measured 2026-12-10: `probe3`, `probe6` and a launch that never started were
  all created this way.
- **Confirm with traces, not with a theory.** Run `node scripts/t3-channel.mjs --all`
  before writing the report. This is what separates "the last send was refused because this
  thread had no live run" from "the target is closed" and from "the server is broken"; the
  third one was reported on 2026-12-13 and the traces did not support it.
- **Record, do not re-decide.** The orders already in the ledger stand. Mark the refused
  ones `undelivered` and move on: the workers pick them up from the ledger on their next
  turn, so a refusal costs latency, never a lost ruling.
- **Keep the dispatch inside one run.** Do the listing, then the sending, and send before
  you report. Do not end the turn between deciding and sending to narrate progress.
- **Ask for a message only as the last resort.** One line, naming what is blocked and which
  threads hold it. Do not ask a second time, and never open a new thread or restart the
  server to restore the channel (§6.1, "What this is not").
- **Re-dispatch in that same run.** When the maintainer does write, send from the new run
  before replying again; do not answer the unblocking message with a report of the refusal
  you just hit.
- **Hand the orphans over once.** Probes left behind by earlier attempts are the
  maintainer to delete; name them and stop retrying.

## 10. Snooze waiting sessions

A thread that is idle and **only waiting** can be snoozed (`t3_thread_organize`,
`action: "snooze"`, `snoozedUntil` as an ISO timestamp) when that keeps the maintainer's
inbox clear. Typical cases: a session queued behind another PR (§3), or one that has
finished its part and is waiting for a dependency to land.

- Snooze only threads with no active run and nothing queued. Never snooze a thread that
  is running, that holds the only copy of uncommitted work, or whose last message asks
  the maintainer a question that only the maintainer can answer. Leave that question
  visible in the inbox.
- Set `snoozedUntil` to your estimate of when the blocker clears, and never more than
  about 12 hours ahead. Record the snooze and its blocker in the ledger (§6).
- **Wake on the event, not on the clock.** When the blocker clears, `unsnooze` the thread
  and send it its unblock instruction (§3) at once.
- Never unsnooze, re-snooze or settle a thread the maintainer snoozed or pinned.

## 11. Ask the maintainer for a decision

Any time a ruling needs a human product decision — an item blocked until someone decides,
a new task that appeared mid-run, a contract change, a scope question — **present it as a
decision, not as a status line.** Writing "needs your decision" in a report is a way of
dropping it: the maintainer cannot act on a sentence, only on options.

1. **Name the decision in one sentence.** What is blocked and what about it is the
   maintainer's to choose. If you cannot say it in one sentence, it is two decisions.
2. **State what you already know**, so the choice is informed rather than a quiz: what the
   blocker was, whether it still holds, and what you verified. A decision resting on a
   stale premise is worse than no decision.
3. **Give 2 to 4 options.** Put the one you would pick first and say why in the label, for
   example "Release it now (recommended)". Each option gets a description of its
   consequence, not a restatement of its name.
4. **Say what each option costs.** More work in parallel is more risk of two sessions
   colliding; doing nothing is a cost too, and should be phrased as such.
5. **Batch independent decisions** into one prompt rather than a sequence of them. Use
   whatever structured choice the runtime offers; fall back to plain text with the options
   numbered when it offers none.
6. **Never fold a decision into a report and move on.** If the answer is not yours to give
   and nothing else can be done meanwhile, that prompt is the turn's output.

The same rule governs new tasks that surface from a run: a list of leftovers with no
owner is a decision about where each one goes, so present the list with options — open a
session, file an issue, or defer — rather than leaving it as prose.

A thread's own request for a ruling gets the same treatment. When a session reports a
blocker and asks whether to proceed, a verdict is a decision: answer it with what you
verified and what it should do next, not with silence or with "continue".

## 12. Release the deferrals before you settle

§8 requires the work a session *claims* to exist on `origin/main`. This section covers the
complement: the work it said it **could not do**. A merged PR proves the session's own
commits landed; it proves nothing about what the session was told not to touch.

1. **Collect.** Grep the final assistant message for the deferral markers: `Skipped`,
   `Deferred`, `not done`, `didn't`, `could not`, `blocked`, `out of scope`, `pending`,
   `left`, `still needs`, plus any "X is unchanged because Y" line.
2. **Classify each one.** Either someone else's unit did it, an existing gate already
   covers it, or **nobody owns it**. Decide which by checking the tree, not the prose (§1).
3. **Route it.** Send an unowned item to the thread that owns that surface (§3). When no
   thread can own it, open one issue that groups the residue with its evidence, and link
   it in the ledger. Do not settle while an item is unclassified.
4. **Then settle**, and name in the report where each deferral went.

Settling a thread whose deferrals were never released is how work disappears: the thread
looks finished, the PR is merged, and the leftover belongs to nobody.

Measured 2026-11-29: four audit threads were settled on a green-PR checklist. Two had
reported leftovers in their final message and both left items with no owner — a source
comment citing two deleted files, a guard listing a file that no longer exists, and a
compatibility alias the audit was meant to remove. All three survived on `main` because
the threads looked finished.

## Report to the maintainer

Keep it short: one table with each session and what it was told, the merges done
(PR → merge commit), the threads settled, snoozed and revived (old model → new model),
what is waiting and on what, and at most one question for a genuine human decision.

A settled thread's row also carries its released deferrals and where each one went (§12),
or "none" when there were no deferrals. That column is what makes a settlement auditable
later than the turn that performed it.

Do not report "everything is done" on the strength of merges. Report the merges, then the
deferrals and their owners, then the open decisions. A repository with no open PR but a non-empty tracker queue is
not finished: report the queue first, then the merges. A batch with three unowned items is
more honestly reported as "landed, with three leftovers that need a home" than as
"finished".
