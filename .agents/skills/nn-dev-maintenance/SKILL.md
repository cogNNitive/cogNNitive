---
name: nn-dev-maintenance
version: "0.1.0"
description: Internal developer skill for cogNNitive maintainers. Conducts a maintenance pass across the cogNNitive repos during or after a wave of big changes. It runs a census, merges and releases, settles sessions and cleans up, then launches analysis sessions, checks a real-user update, refreshes the backlog and walks the maintainer through the open decisions. It delegates every phase to the skill that owns it. Trigger: NN maintenance, nn-dev-maintenance, mantenimiento, revisión general, maintenance pass, after a wave of changes, checkpoint de cambios.
---

# nn-dev-maintenance

## Greeting (once per conversation)

```
🧹 You're using skill: nn-dev-maintenance
```

## 1. What this skill is

A **conductor**. Every phase below names the skill that owns it. Load that skill and apply
the named section; never restate its rules here. The pass is coordination work, so the
thread that runs it is the orchestrator thread for its duration (`nn-dev-orchestrator`
§Authority applies, merges included).

It owns only what no other skill does:

- the **anchor**: the window since the last pass (§3);
- the **session plan**: which analysis sessions, which model, how many at once (§6);
- the **trash protocol**: deletions the hooks block (§5);
- the **decision walk**: open decisions, in blocking order (§9);
- the **pass report**: a GitHub issue titled `Maintenance <date>: pass report` (§10).

## 2. Two modes

| Mode | When | Phases | Launches sessions |
|---|---|---|---|
| `checkpoint` | a wave of big changes is **in progress** | 0, 1, 2, 4, then a short delta report | no |
| `full` | a wave has **landed**, or the maintainer asks for a full pass | 0–10 | yes, at most 3 in parallel |

If the maintainer does not say which, ask once. If one lane is still churning (open feature
PRs on hot files), propose `checkpoint`.

`checkpoint` never deletes anything, never runs `nn update` and never opens backlog
issues. It merges what is ready, settles what is finished and lists what changed since the
last pass.

## 3. Phase 0: plan and anchor

1. Read the newest pass report issue
   (`gh issue list --state all --search "\"pass report\" in:title"`). Its date is the
   **anchor**: the AgentView window, the refactor window and "what changed" all start
   there. With no previous report, use 10 days for AgentView and 15 for the refactor
   review.
2. Restate the maintainer's request as a numbered plan. Name the mode, the sessions (§6),
   the model per session and what needs the maintainer. Ask the questions that change the
   plan **before** starting, all at once:
   - repo paths that are not obvious;
   - where reports go (default: GitHub issues, §7);
   - whether the maintainer will be away (then deletions go to trash, §5);
   - **whether historical runs and test data in the domaiNNs matter**. Asking late cost a
     whole session in the 2026-12-18 pass.
3. The repo set comes from `nn-repo-state`'s `repos.json` plus the maintainer's private
   domaiNN repo. A repo that is only on GitHub (for example cogNNitive-web) is checked
   remotely and reported as "not cloned".

## 4. Phases 1–2: census, merge, release, settle

| Step | Owner | Section |
|---|---|---|
| Local state of every repo: branch, ahead/behind, dirty files, worktrees | `nn-repo-state` | Run it |
| Threads, worktrees, open PRs, collisions | `nn-dev-orchestrator` | §1 Census, §2 Collision map |
| Merge what is ready, cheapest landing order | `nn-dev-orchestrator` | §4, §5 |
| Release watch: the `chore/regen` PR, tags, publish | `nn-dev-orchestrator` | §4 |
| Settle finished threads, revive stopped ones | `nn-dev-orchestrator` | §8, §9 |
| Sync the primary and sweep merged session worktrees | `nn-dev-development` | `nn-session.mjs sync-primary`, `sweep` |

Add these checks, which none of the owners run:

- **CI freshness per repo.** `gh run list --branch main --limit 1` on every repo. A `main`
  that has not run CI since the last pass hides drift until the next PR touches it (on
  2026-12-18 a showcase broke this way in cogNNitive_blueprints).
- **Security.** `gh api repos/<owner>/<repo>/dependabot/alerts?state=open` for every repo.
  Report runtime and development alerts separately.
- **Writes outside a worktree.** Dirty files in a primary checkout that a thread with no
  worktree produced. Report them to the maintainer and never revert them on your own.
- **Late notifications.** A wake about a thread or PR you already handled is answered in
  one line, with no new work.

## 5. Phase 3: cleanup and the trash protocol

The hooks (`block-dangerous-git`, CC Safety Net) refuse `push --delete`, `branch -D`,
`worktree remove --force` and `rm -rf` outside the working directory. **Never route around
them**, not even by wrapping the command in a script you run yourself.

1. Delete what the hooks allow:
   - merged session worktrees through `nn-session.mjs sweep` / `stop`;
   - clean merged worktrees with a plain `git worktree remove`;
   - merged local branches with `branch -d`.
2. Move everything else to a `_trash-<date>/` folder next to the repos (on the
   maintainer's machine: `D:\Users\lucas\Documents\_trash-<date>\`):
   - `seguro/`: junk that is clearly safe to delete (temp, logs, empty orphans);
   - `dudoso/`: anything with uncommitted work, unmerged commits or unknown ownership,
     plus patches of uncommitted changes recovered from worktrees before they are removed.
3. Write `_trash-<date>/delete-merged-remote-branches.sh` with every blocked deletion:
   - remote branches;
   - `branch -D`;
   - forced worktree removals;
   - the final `rm -rf` of the trash folder itself.

   It runs without `set -e`, so one missing branch does not stop the rest, and it ends by
   printing `cleanup finished`.
4. Before handing it over, re-check that every branch in the script still exists
   (`git rev-parse --verify refs/remotes/origin/<b>`), and add the branches merged during
   the pass.
5. Hand the maintainer the exact command, for Git Bash and for PowerShell. **Never touch
   the maintainer's uncommitted work**: list it under "doubtful" in the report.

## 6. Phases 4–6: the analysis sessions (`full` only)

Launch them as top-level threads (`t3_thread_launch`, worktree from `origin/main`), with
the briefs in `references/briefs.md`. At most **3 at once**: the 2026-12-18 pass hit the
5-hour usage limit with five parallel sessions.

| Session | Owner skill | Model | Output |
|---|---|---|---|
| AgentView sweep since the anchor: approved but unbuilt work, live issues nobody reported | `nn-dev-integration` (AgentView contract) | Sonnet | issue `Maintenance <date>: AgentView pending` |
| Coherence and refactor review since the anchor | `nn-dev-reduce-technical-debt` | Opus, high effort | issue `Maintenance <date>: refactor opportunities` |
| Real-user update and `nn update` of the N most recently changed domaiNNs | `nn`, `nn-update`, `nn-dev-domain-verify` | Sonnet | PR in the domaiNN repo plus an installation verdict |
| Backlog state (after the two reports are posted) | `nn-dev-backlog`, `nn-dev-issue-tracking` | Sonnet | issues plus issue `Maintenance <date>: backlog state` |

Rules for every session:

- **Do not merge.** The brief says so; this thread merges.
- **Tracking.** `notifyOnCompletion` wakes you only after the first run. Follow a session
  by watching its PR (`watch_pull_request`) or its report issue, not by waiting for more
  wakes.
- **Usage limits.** A session stopped by a usage limit is not finished: send it "continue"
  once the limit resets (`nn-dev-orchestrator` §9).
- **Verify its claims.** Check every claim that drives a decision against the code before
  you show it to the maintainer. On 2026-12-18 the backlog report built a decision on a
  channel it wrongly called dead.
- **Review lane artifacts.** Before merging, diff the session's branch
  (`git diff origin/main...HEAD --stat`). Lane-owned bundles such as `nn-mcp.bundle.js`
  must not be committed by hand, and a suite the session calls green must be rerun if its
  files were touched.

## 7. Phase 7: reports land in GitHub Issues

Each report is one issue, not a file in the repo. Read it, close it once its findings are
filed or decided, then settle the session.

## 8. Phase 8: domaiNN propagation

After merges that touch a shared bluepriNNt, follow `nn-dev-domain-verify` §3 and §4. A
domaiNN with a procedure run in progress is skipped and reported, never migrated
mid-run, unless the maintainer said in §3 that its runs are test data.

## 9. Phase 9: the decision walk

Collect every open decision:

- from the reports;
- from sessions waiting on the maintainer;
- from doubtful cleanup items;
- from anything new found during the pass.

Then:

1. **Order** them by how much they block: the number of issues or PRs waiting on each.
2. **Verify** the premise of each one before asking. Read the code, the issue and the
   domaiNN.
3. **Ask one at a time** (`AskUserQuestion`), with the recommended option first. Every
   question must stand on its own: what it is, why it matters, what each option costs.
   Before a visual decision, show the evidence (screenshots taken in a real browser) with
   `send_to_user`.
4. **Record** each answer where it lives:
   - a comment on the issue;
   - a new issue with acceptance criteria;
   - a message to the session that owns it;
   - or a line in the trash script.

   An answer that only lives in the conversation is lost.
5. Answers that unblock work are acted on immediately: merge, file, delegate.

## 10. Phase 10: the pass report

Open the issue `Maintenance <date>: pass report` and close it (it is a record, not a
work item). It holds:

1. a state table per repo: sync, CI, releases, open PRs, alerts;
2. what was merged and released;
3. which threads were settled, which stay open and why;
4. what was cleaned, what is doubtful, and the trash command;
5. the decisions taken, each with where it is recorded;
6. what is still pending, for whom, and the anchor for the next pass.

Then reply to the maintainer with the same content, short. Call `unwatch_pull_request` on
anything you still watch before handing back.

## 11. Hard rules

- Never restate another skill's procedure. Name the owner and the section.
- Never bypass a hook. Hand the blocked command over instead.
- Never touch the maintainer's uncommitted work, snoozed threads or pinned threads.
- Never present a session's claim as a decision without verifying it.
- `checkpoint` is cheap by contract: no sessions, no deletions, no `nn update`.
