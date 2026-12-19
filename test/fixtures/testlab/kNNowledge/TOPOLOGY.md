# Topology probes

These seven documents exist to make the Procedure tree draw shapes a normal procedure never
produces. Each one is a **separate procedure document**, because the engine reads one
document as one procedure: bundling them into a single file merges their steps into one graph
and produces a false `MULTIPLE_STARTS`.

Every probe names the shape it creates and what a correct view must show. They do no work:
the steps are labels, not instructions.

Regenerate the console after editing any of them (`nn-mcp export-console`), then open the
**Procedure tree** tab.

## The probes

| Document | Steps | Back edges | What it proves |
|---|---|---|---|
| `TestLab_topology_cycle_retry_NN.md` | 4 | `cycle-validate>cycle-open` | The plainest loop: a decision whose failure edge returns to an earlier task. |
| `TestLab_topology_multi_target_back_NN.md` | 6 | `multi-start>multi-choose` | A `next:: [a, b, c]` whose third target sits above the decision itself. |
| `TestLab_topology_order_mismatch_NN.md` | 5 | none | A step that skips the row below it: two edges land on the same join, one passing over a row it never enters. |
| `TestLab_topology_mesh_NN.md` | 8 | `mesh-join-ab>mesh-a` | Four lanes, two pairwise joins, and a join that loops back into one of its own inputs. |
| `TestLab_topology_nested_call_NN.md` | 3 | none | A step with `call::`, so the tree has a relation that is not an edge. |
| `TestLab_procedure_calls_NN.md` | 3 | none | A procedure calling three sibling procedures at once: the Graph and Tree home tabs draw the full hierarchy (one caller, three calls). |
| `procedures/TestLab_admin_*_procedures_NN.md` | 3 parent procedures | 10 nested procedures | Invoice, travel, and purchase simulations with fictitious case IDs; each parent resumes after called agent/person steps. |
| `TestLab_topology_degenerate_NN.md` | 4 | `bare-task>bare-decision` | Steps with no prose, no `decision::`, and a loop keyed off steps that carry almost nothing. |
| `TestLab_topology_single_NN.md` | 1 | none | One step and no edges: the empty case that is not an error. |

## The rule these fixtures discovered

A loop is only legal when some step on it **branches** (`next` lists more than one target)
and its edge into the loop carries a label (`next:: [repeat → @a, exit → @b]`). A cycle without that pairing
is reported as `CYCLE`, not drawn as a loop.

`TestLab_topology_degenerate_NN.md` failed this on its first draft: `bare-terminal` had a
single `next`, so no step on the cycle also branched. The fix was a second step that leaves
the loop, which is what a real procedure would need too.

## The runs they carry

`runs/` holds one run per state the view must render:

| Run | Procedure | State | What it exercises |
|---|---|---|---|
| `topology-cycle-fail` | `cycle_retry` | completed | A loop taken three times; the record ends on the back edge. |
| `topology-multi-back` | `multi_target_back` | completed | A three-way decision whose chosen outcome was the backward one. |
| `topology-mesh-running` | `mesh` | open | Two steps `active` at once and one `waiting`, so more than one lane is live. |
| `topology-order-cancelled` | `order_mismatch` | cancelled | A run stopped mid-branch, leaving `off_path` siblings. |

## Rules these fixtures protect

- A step's row is its position in its Markdown, never its position in the graph.
- An edge to a row above its source is a loop and is drawn as one, never dropped.
- A `next::` list with a backward member is a branch, not an error.
- A step with no `executor` defaults to `agent` and must not render an empty actor.
- A procedure with no runs is a definition and must still render.
- A one-step procedure renders a rail with one node and no line.
- One document is one procedure: never merge probes into one file.

## Adding a probe

Keep each probe to the smallest shape that creates its case, in its own document. Name the
step slugs after the behaviour (`order-`, `mesh-`, `cycle-`) so a failure names the shape
rather than a number. Do not add a probe for a case an existing one already covers.
