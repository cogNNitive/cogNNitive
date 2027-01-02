# Plan: procedures over objects (phase 2)

**Goal.** A procedure names the objects it works on, its steps require and leave states, and a file that
belongs to no object is a step result.

**Spec.** `openspec/changes/procedures-over-objects/specs/procedures-over-objects/spec.md`. Decision:
`openspec/decisions/object-procedure-model.md`. **Depends on** phase 1 (`object-lifecycle`).

**Architecture.** The new syntax is read by `nn-core/src/procedure/objects.ts` into optional members of the
graph, so a graph without them is byte for byte the present one. Everything that needs a live object sits in
`nn-mcp/src/tools/run-objects.ts`; the planner calls it at start and at completion.

## Global constraints

- No shipped procedure changes here. They are converted after the trial on a real domaiNN.
- `input` of one object with several states means any of them.
- Private result: `runs/<run>/outputs/<step>/<attempt>/<name>`. A `result` with a `/` is a domaiNN path.
- Built-in slots: `{run}`, `{result}`, `{<step>.result}` and `{<object>}` (its address).
- `Run Object` rows exist only for bound objects. `Step Run` gains `result`, `result_rev`, `reason`.
- An object's state changes inside the completion changeset, never in a second one.

## Review focus

1. A procedure with no objects: same graph, same rows, same answers.
2. A back-edge with an object that returns to an earlier state.
3. A refused state change leaves no changeset a person could apply later by accident.
4. An object address or a result path spliced into a shell command.
5. Two runs reaching the same target state.

## Tasks

1. **Field template.** `template` on a `type:: file` Field Definition (iNNfo V_0-12-0); `record_artifact` uses
   it when no template is given. Ships with phase 1, because that version is published there.
2. **Syntax.** `procedure/objects.ts`, `graph.ts`, `types.ts`: declarations, references, labelled outputs,
   rules, results, deadlines and their diagnostics.
3. **Rows.** `procedure/run.ts`, runs bluepriNNt: `Run Object` and the new `Step Run` fields.
4. **Start and completion.** `run-objects.ts`, `procedure-record.ts`: binding, requirements, state change,
   moved objects, results, reasons.
5. **Engine.** Rule decisions and template steps under `action=run`.
6. **Reading.** `procedure_state` shows objects, result paths and deadlines; `procedure_pending` lists what waits.
7. **Definition.** Procedures bluepriNNt, tool schemas and the nn-procedures skill.

## Not in this phase

`with`, `for_each` and child cancellation (phase 3); the console views (phase 4), where a person gives the
reason of a decision and moves the object in the same click; removal (phase 5).

## Verification

Test first per task, an end-to-end run of the contract example of D4, both package suites, the typechecks,
`check:openspec`, `regen.js --must-commit`, and a run on a copy of a real domaiNN.
