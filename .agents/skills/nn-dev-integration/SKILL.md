---
name: nn-dev-integration
version: "0.1.0"
description: Internal developer skill for cogNNitive maintainers. Holds the precedence and hard invariants that let external process skills (Superpowers and similar) coexist with the nn-dev set without duplicating work, and the evidence contract for measuring a session with AgentView. Trigger: which skill wins, precedence, Superpowers conflict, external process integration, evidence vs decision, AgentView evidence.
---

# nn-dev-integration

Use this skill whenever an external process skill (Superpowers or any future process
framework) is installed and could overlap with the maintainer's own skills.

## The one rule

> The **backlog** decides *what* and *in what order*. **`nn-dev-development`** decides
> *where* (worktree, lane, PR). **This repo's skills** decide *how, in this repo*.
> An external skill decides *how it builds one unit of work*, **inside the session
> worktree only**. **`nn-dev-orchestrator`** decides *between sessions*.

## Precedence (highest first)

| # | Layer | Decides | Never does |
|---|---|---|---|
| 1 | Backlog (`nn-dev-backlog`, OpenSpec, issues) | What, why, priority, order | Touch code |
| 2 | `nn-dev-development` | Worktree, lane, PR, release | Merge into main |
| 3 | `nn-dev-subagent-driven-development` | How to build **one** task | Edit the backlog, merge |
| 4 | `nn-dev-writing-plans` / `nn-dev-test-driven` / `nn-dev-code-review-request` / `nn-dev-scoped-re-review` | The plan, the tests, a scoped review | Replace the backlog or the merge plan |
| 5 | External process skill (Superpowers and similar) | Nothing authoritative | Create a worktree, merge, edit the backlog |
| 6 | `nn-dev-orchestrator` | Ownership across sessions, merge plan, release | Re-decide the backlog |

When two layers disagree, the higher layer wins and the disagreement is recorded as a
`Ruling: <what you decided> — <why> — <what it costs if wrong>` line in the session's
SDD ledger.

## Hard invariants

1. **One worktree**: `nn-dev-development` creates the session worktree. No external skill
   creates a parallel one (`using-git-worktrees` is never invoked as an authority).
2. **No backlog writes from an execution skill**: `nn-dev-backlog` remains the only writer
   of the three registers (OpenSpec changes, GitHub issues, the backlog document). A plan
   links to an entry; it never edits one.
3. **Merge authority**: only `nn-dev-orchestrator` merges. The code-review verdict is
   information, not permission.
4. **No primary-tree writes**: the primary-checkout guards are absolute.
5. **Repository ownership**: a domaiNN-authored bluepriNNt and its local composition
   belong to that domaiNN. Shared core behavior belongs in its canonical source
   repository; a distributed bluepriNNt belongs in its publishing repository. A copy in
   a consumer domaiNN is not evidence that the owning source was updated. Check whether
   consumers need an update, and report that propagation status; never copy every local
   change upstream by default.
6. **Evidence contract**: a *decision* lives in the backlog or Engram (`mem_save`); a
   *session transcript* lives in AgentView (immutable). A decision that references a
   session cites its id. Never ask AgentView for a decision it cannot hold, and never
   let a transcript stand in for a recorded rationale.
7. **Model etiquette**: every subagent dispatch names its model explicitly. Explorers and
   scoped re-reviews run cheap; final reviews run top tier.

## Measuring a session (AgentView)

AgentView is the evidence layer, not the planning layer. Measure the session that did
the work, not the archive:

```powershell
agentsview session list --since 24h --limit 20 --json        # find the session id
agentsview session usage <id> --json                          # token breakdown
agentsview session get <id> --json                            # health score and grade
```

Report these fields together, never one alone:

| Field | What it tells you | Trap |
|---|---|---|
| `peak_context_tokens` | how much the session had to hold | grows with every tool call, including ones you run |
| `total_output_tokens` | how much the model produced | excludes cache reads |
| `health_grade` / `health_score` | failure and retry density | falls on environmental tool errors, not only model errors |
| `tool_failure_signal_count` | failed or retried calls | a non-zero count without a named cause is not a finding |

`has_cost: false` means the model is unpriced in AgentView. In that case the unit is the
token, not the dollar, and the report must say so instead of claiming a cost.

## Reading the orchestrator ledger (every session, every turn)

An orchestrator ruling reaches a worker by one of two routes, and the worker must accept
both. The message (`t3_thread_send`) is the fast one and can be refused: the sender needs a
live run of its own at the instant of the call, which a finished turn does not have. The
ledger is the durable one, and it is the contract:

```
# one search, then the full topic (never the preview)
mem_search(query: "orchestration/", project: "<project>")
mem_get_observation(id)
```

- **Before the first action of a turn**, look for a row that names your thread. An
  `undelivered` order is still an instruction; the delivery column says how it travelled,
  not whether it counts.
- **Write back one line**, `done <#>` or `blocked <#>`, in the same topic. Nothing else.
- **A refused send is not a permission question.** If this session coordinates, a refusal
  changes nothing about the ruling: record it and move on (`nn-dev-orchestrator` §6.1).

## How to activate

Load this skill at the start of any session that has an external process skill installed.
At the moment a change is about to start, follow the precedence table: find the backlog
entry, ensure `nn-dev-development` has a worktree, then hand execution to
`nn-dev-subagent-driven-development` (or inline) with the entry linked.
