# nn-dev-maintenance: session briefs

Fill in `<anchor>`, `<date>`, the repo paths and `<orchestrator-thread>`. Every brief keeps
the common block, so a session never merges and never writes to a primary checkout. Reports
are posted as GitHub issues; repository changes land through a PR.

## Common block (paste at the end of every brief)

```
An orchestrator thread (<orchestrator-thread>) coordinates this pass and is the only place
PRs get merged. DO NOT MERGE.
Load `nn-dev-development` and `nn-dev-integration` first. Work in your own worktree;
never write to a primary checkout. Commit with no AI attribution. Run
`node scripts/nn-session.mjs hydrate --build` before pushing so the pre-push gate passes.
Commit only what `node scripts/regen.js --must-commit` lists for derived files.
If the brief names an output issue, post the report there and commit nothing. Otherwise
open a PR to main with `owner-thread` in the body.
Report back: issue or PR URL (with head SHA and check state for a PR) and a short summary.
DO NOT MERGE.
```

## AgentView sweep (Sonnet)

```
Analyse the AgentView sessions since <anchor> for this repo and its domaiNN repo.
Find:
A. features the maintainer approved that are not on origin/main;
B. live issues that are neither fixed nor reported (search open issues in both repos).
Follow the AgentView contract in `nn-dev-integration`. Page list_sessions to the end; state
how many sessions you listed, screened and read turn by turn, and what your search could
miss. Exclude the YAGNI-rejected ideas (the `latestAppliedAt` shortcut,
no console regeneration per apply, graded console history). Each finding cites the session and the
commit or issue that proves it is or is not done.
Output: GitHub issue "Maintenance <date>: AgentView pending".
```

## Coherence and refactor review (Opus, high effort)

```
Review the changes on origin/main since <anchor> for coherence across specs, core
behaviour and distribution, and find refactoring opportunities. Follow
`nn-dev-reduce-technical-debt` (its four classes and evidence rule). Pay special attention
to code left behind by features that were cut, and to backwards-compatibility code that no
current user needs. Rate each opportunity by ease, value and effort, and add a "Keep, and
why" table for what looks removable but is not.
Output: GitHub issue "Maintenance <date>: refactor opportunities".
```

## Real-user update and nn update (Sonnet, in the domaiNN repo)

```
1. Update the local cogNNitive installation the way a real user does (the `nn` skill:
   skills-manager status first, then the published manifest), never from this repo. Wait
   for main's release jobs if one is running. Report each component's installed version
   against the manifest, and say if running nn-mcp sessions need a restart.
2. Pick the N (default 10) domaiNNs with the most recent commit on origin/main
   (`git log -1 --format=%cI origin/main -- <dir>`). Skip a domaiNN with a procedure run in
   progress unless the maintainer said its runs are test data. For each one, run
   `nn-update` with only non-destructive rehydrations, one commit per domaiNN. Never
   overwrite a bluepriNNt the domaiNN owns: report it under "needs decision".
3. If a console regeneration times out, say so and give its duration.
Output: one PR in the domaiNN repo with a per-domaiNN table (before → after, result).
Never touch the primary checkout: it holds the maintainer's uncommitted work.
```

## Backlog state (Sonnet, after both reports are posted)

```
Load `nn-dev-backlog` and `nn-dev-issue-tracking`. Inputs: the AgentView and refactor
reports for <date>, plus the pending items the orchestrator lists here: <items>.
For each finding worth doing, check whether an issue exists in either repo; file the
missing ones with acceptance criteria. Verify a finding's premise in the code before
filing it. Put anything that needs a maintainer decision under "Needs maintainer
decision", with options. Do not file the YAGNI-rejected ideas (the `latestAppliedAt` shortcut,
no console regeneration per apply, graded console history). Propose batches of
independently reviewable units, ordered by value and effort, with dependencies and file
ownership so parallel sessions do not collide.
Output: GitHub issue "Maintenance <date>: backlog state".
```
