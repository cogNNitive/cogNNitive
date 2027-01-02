---
name: nn-procedures
description: |
  Owner of how procedures run and how they are designed. Discover the procedures visible from a scope (model, domaiNN, bluepriNNt), start and record a run with the nn-mcp runner (procedure_start, procedure_state, procedure_record, procedure_pending), hand steps to a person in the console, catch up on what a person did there (import_console, run requests), and design or validate a procedure (validate_procedure). Lists the shipped procedures and which intent each one serves. Triggers: run a procedure, ejecuta un procedimiento, procedure run, run request, resume a run, step request, procedure banner, handoff, design a procedure, validate_procedure, SOP, nn-procedures.
version: "V_0-1-0"
last_updated: 2026-12-17
license: MIT
compatibility: opencode, claude-code, cursor, any agent supporting skills
metadata:
  source_type: original
  mcp: "nn-mcp"
bundled_blueprints: []
---

# nn Procedures

The single owner of the **Procedure Run Protocol** and of **Designing a Procedure**. Every other skill (`nn`, `nn-innfo`, `nn-sources`, `nn-update`, `nn-blueprint-package`) links here and MUST NOT restate these rules.

## 0. Activation Gate

Execute the canonical activation gate defined in `nn-preflight` (session greeting + deterministic preflight integrity check). If `nn` already ran it in this session, skip the duplicate.

## 1. Scope

- **Runs.** A run is a record, never a walk by hand: the runner folds the state from recorded events. Nothing happened in the domaiNN that no `procedure_record` call recorded.
- **Two lanes.** A step belongs to the agent or to a person (§2). The person works in the console, with or without you in front of them.
- **Intent → procedure.** Before improvising a workflow, look for a shipped procedure that serves the intent (§3). A procedure run is registered, shows a banner and a console link, and survives the session.
- **Design.** Writing or editing a procedure follows §6, and ends with `validate_procedure`.

## 2. Two lanes: agent steps and person steps

| Lane | Steps | Who records |
|---|---|---|
| **Agent** | `executor: agent` (and `engine`, after the user confirms the command) | you, with `procedure_record` |
| **Person** | `executor: human` (a decision, a review, a form of `fills::`) | the person, from the console; you only consume what they filed |

### 2.1 Catch up before you act

At the start of a session, and whenever the user says they worked in the console, find out what moved without you:

1. Read the `runs` block of `node skills/nn-preflight/scripts/domain-probe.js --workspace-dir . --json` (`nn` already did): `open_count`, `paused_count`, `waiting_count` (an open run with a step waiting on a person), `pending_requests` (Step Requests nobody consumed) and `filed_run_requests` (run starts and handoffs filed under `changes/`). It is a hint read from files; `procedure_state` is the authority and the only place a `drifted` run shows.
2. Consume what the person filed: `import_console` (no `path` for the domaiNN's own saved console) and, once the user confirms, `import_console apply=true consume=true`; or by hand `procedure_pending` then `procedure_record run=<run> request=<id>` with no `action`. A run request filed under `changes/` is read by `import_console` even when no console file is attached, and importing twice starts a run once (`already_started`). When the person pasted the agent prompt instead of attaching the console, pass its changeset document to `import_console` as `changeset` (run requests and Step Requests are imported, provenance unverified; model changes in the paste, such as the `update_field`s a `fills::` step produces, are not applied and come back as `skipped_model_changes`: attach the saved console file or use `apply_change`). A paste whose `complete` request depends on those skipped fields (its step `fills::` fields are still empty) does not apply that request: it comes back as `held_requests`, neither written nor rejected, and the saved console file imported next applies the fields and completes the step in one go. The import notice gives the runner's reason for a request that was rejected, stale or failed; a run that is paused says who paused it and when (no pause reason is recorded).
3. For every run that is `open`, call `procedure_state` and say where it stands before proposing anything new.

### 2.2 What a person can do in the console without you

- **Start a run** (a `run_start` draft) and record the **handoff** of a completed run (`run_handoff`, choice `administrator` or `agent`, one per run).
- **Take their turn on a step**: complete it, answer a decision with one button per labelled edge, edit the `fills::` fields of an element artifact as typed editors (completion stays off while a filled field is empty, as `FILLS_INCOMPLETE` does), write a private file output, wait or fail the step. These are Step Requests.
- **Hand it back.** The header **Send** control opens the "Review what you send" dialog: it lists everything pending (changes and run requests), with **Send** (writes the console file for `import_console`), **Save Changes**, a copy of the changeset or of the agent prompt, and **Discard Changes**. **Save Changes** files the pending changes, including run requests, straight into the domaiNN's `changes/` (Chrome or Edge, whole-domain console). Name a control only when this console version has it; otherwise describe the outcome.
- A person's requests are **intent, never state**: a request whose step moved is `stale`, one the planner refuses is `rejected` with the reason, and none is ever deleted.

### 2.3 Design for the person's turn

A human step the person must finish in the console needs what the console renders: labelled `next::` edges (the decision buttons), `fills::` on an element artifact (the editors), an artifact `verify:: human` where a person must sign off. A human step that depends on prose the console cannot show forces a round trip through you. See §6.

## 3. The shipped procedures

These ship in the core bluepriNNts and are visible in a domaiNN that hydrates them. Use `list_blueprint_procedures` to resolve the selected document in its scope. The ids below derive from filenames and are the values `procedure_start` resolves; they can differ from the Procedure element's slug used by `call::`. When the user's intent matches one, start it with `procedure_start` instead of walking the same work by prose.

| Intent | Procedure id | Declared tools |
|---|---|---|
| Bootstrap a new domaiNN end to end (master) | `bootstrap-domain` | `@nn-mcp`, `@console`; `call::`s the procedures below |
| Choose bluepriNNts and plan the models of a domaiNN | `design-domain-structure` | `@nn-mcp`, `@console` |
| Audit and fix an existing domaiNN | `improve-domain` | `@nn-mcp`, `@console`; `call::` `changes/review-and-apply-changeset` |
| Author a custom console view or sheet | `design-console-views` | `@nn-mcp`, `@console` |
| Design a new procedure | `design-a-procedure` | `@nn-mcp`, `@console` |
| Improve a procedure from its finished runs | `improve-procedure-from-runs` | `@nn-mcp`, `@console` |
| Review and apply a proposed changeset | `review-and-apply-changeset` | `@nn-mcp`, `@console` |
| Design an artifact template | `design-an-artifact-template` | `@nn-mcp`, `@console`; `call::` `generate-document-from-template` |
| Audit source integrity and citations | `audit-source-integrity` | `@nn-mcp`, `@console` |
| Register a person who curates the domaiNN | `register-curators` | `@nn-mcp`, `@console` |
| Create a kNNowledge model from a bluepriNNt | `create-knowledge-model` | `@nn-mcp`, `@console` (the person reviews the changeset) |
| Ingest PDF, DOCX or XLSX sources | `ingest-document-sources` | `@ai-agent`, `@nn-mcp` |
| Ingest a mixed batch of media and tabular files | `import-media-and-tabular-sources` | entry procedure: `call::` the four below |
| Transcribe audio | `import-and-transcribe-audio` | `@asr-transcription-engine` (engine steps), `@nn-mcp`, `@console` |
| Process video | `import-and-process-multimodal-video` | `@media-processing-tool`, `@multimodal-extraction-engine`, `@console` |
| Structure tabular data | `import-and-structure-tabular-data` | `@tabular-data-parser`, `@console` |
| Analyze images and visual sources | `import-and-analyze-visual-source` | `@vision-analysis-engine`, `@console` |
| Generate a document from a template | `generate-document-from-template` | `@ai-agent`, `@nn-mcp`, `@console` |
| Reconcile feedback on an artifact | `reconcile-artifact-feedback` | `@pandoc-converter`, `@semantic-diff-engine`, `@nn-mcp`, `@console` |
| Document a recurring procedure as an SOP | `document-sop` | `@ai-agent`, `@nn-mcp`, `@console` |
| Upgrade a workspace or import a legacy domain | `upgrade-and-migrate-legacy-workspace` | `@ai-agent`, `@nn-mcp` |
| Package a domaiNN as a bluepriNNt package | `package-domain-as-blueprint` | `@nn-mcp`, `@ai-agent`, `@console` |
| Publish a bluepriNNt package | `publish-blueprint-package` | `@ai-agent`, `@console` |

The agent steps that ingest sources or run engine commands are performed with the matching skill (`nn-sources`, `nn-update`, `nn-blueprint-package`, `nn-skills-lifecycle`): the skill supplies the scripts, the run is the record. A step that declares an NN Tool or an embedded skill follows §5.5.

---

## 4. Discovery

Executable procedures and agent skills are content declared dynamically in models and apps (not a fixed catalog in the skill). They are discovered by calling the MCP tools `list_blueprint_procedures` and `list_blueprint_skills`, which transitively walk the `parent_spec` hierarchy and the `includes` composition tree to a depth of 10 levels, reporting a procedure that loses an `id` clash as `shadowed` (never dropped) and deduplicating skills by `name`. With a `path` (a document or scope directory) `list_blueprint_procedures` lists what is visible from that scope: selected and shadowed procedures from the scope chain, the domaiNN root `procedures/` and the bluepriNNt package, each with its slots, fork record and warnings. A skill shipped inside a package under `skills/<name>/SKILL.md` is discovered from disk and returned with `embedded: true` and an absolute `path`; it wins over a same-name frontmatter `skills:` entry.

Additionally, procedures are discovered by reading the `## NN Procedure: ...` sections of the active model and the workspace's `procedures/` folder (predicate: Level 3 documents whose `parent_spec` resolves to the procedures bluepriNNt).

The template console procedure (historically referred to as "master.html", "showroom", or "gallery") generates the canonical interactive console for a model (e.g. `business_console.html`, `procedures_console.html`). A domaiNN console aggregates every model and registered view into one self-contained `domaiNN_console.html` (see `console-architecture`). If the user asks for a "console", "master", "showroom", "gallery", or "visual framework", offer to generate the corresponding canonical console.

---

## 5. Procedure Run Protocol

Canonical owner protocol for discovering and running a procedure. Every other
skill that runs a procedure links here and MUST NOT restate these steps.

### 5.1 Trigger

Run a procedure when the user selects a discovered procedure or names one. If no
source declares the named procedure, report it as unknown — never invent one.
"Run/ejecuta <procedure>" means start a run with `procedure_start` (§5.3):
never execute the steps free-form, from memory or from the document, without a run.

### 5.2 Discovery

Discover candidate procedures from every source: (a) the active model's
`## NN Procedure:` sections, (b) bluepriNNt `procedures:` frontmatter (also via
MCP `list_blueprint_procedures`), and (c) the domaiNN root `procedures/*_NN.md` files.
Discovery does not require an executor tool. List each result with its id and
source; if none is found, say so. When the same name appears in more than one
source, resolve it by precedence: model > nearest scope > ... > root (the domaiNN
root `procedures/`) > bluepriNNt. The bluepriNNt is the floor; the domaiNN root is
more specific. A procedure that loses a clash is reported as shadowed, naming the
winner, never dropped silently. MCP `list_blueprint_procedures` with a `path`
implements this order. The listing returns shadowed entries too: a picker MUST
offer only the entries whose `status` is `selected` (show the `shadowed` ones only
as the explanation of what was replaced).

The `scope::` element field of the procedures bluepriNNt (for example `scope:: internal`)
is unrelated to the `scope: true` frontmatter flag that marks a scope document and to
`fork_of.scope`, the scope path of a forked original. The names coincide; the meanings do not.

### 5.3 Run with the runner tools

A run is recorded by the MCP runner, never walked by hand. Do not derive the step
order, the current step or the next step yourself: the runner folds them from the
run's recorded events.

1. **Start.** Call `procedure_start` with the procedure (an id visible from the
   scope or its `*_procedures_NN.md` path), its `params` (the procedure's `slots`)
   and the `actor`. A missing required slot is refused (`MISSING_REQUIRED_SLOT`):
   ask the user for it. The run is created under `runs/<run>/` and pins
   the procedure's `knowledge_version`.
2. **Read the state.** Call `procedure_state` before every step. It returns the
   current step, what it needs (executor, decision question, command with slots
   substituted, input and output artifacts), the allowed transitions and the
   `procedure_record` actions allowed now. It writes nothing. The built-in `{run}`
   slot always reads as the run id, in the state, an engine `command` and an
   artifact `verify`; never pass it as a parameter.
   **Called procedures.** When a step declares `call::` and you start the run of that procedure, pass `caller` as `<run-id>@<step-slug>` (the calling run and its step): `procedure_start` writes it once into the new run's header and never touches the calling run. Without `caller` the run is valid but unlinked.

   `procedure_state.step.call` (`{ slug, procedure }`) names what the current step calls and the id to start; `procedure_start` also accepts the call slug itself (an id wins when both match). `step.called_runs` (`[{ run, status }]`) lists the runs started with that step as `caller`, so a finished call is visible on the calling step. The runner never blocks completing a call step with no called run: it succeeds and the `procedure_record` result carries `warnings: [{ code: 'CALL_NOT_RUN', message }]` when no called run completed. `procedure_start` with a `caller` whose step already has an open (or paused) called run of the same procedure is refused with `DUPLICATE_CALLER` (continue that run, cancel it, or pass `allow_duplicate_caller: true`); a completed, cancelled or failed called run never blocks. The handoff of a person's call step follows `called_runs` (waiting on the run and whose turn it is, or finish this step) and never tells the agent to start the call. When a called run completes, its `handoff_message` tells the person to go back to a person's step, or tells you to complete an agent's step with `procedure_record`.
   **Previous step.** `procedure_state.step.previous` (additive; absent on the first step and on a step entered after a plain `call::` step, where `called_runs` is the record; a call step that also decided passes its outcome on like any step) tells you what the step before this one chose, so you never read run files to learn a person's decision: `{ step, outcome, fills, completed_by, completed_at, summary }`. `outcome` is the outcome that step reported (on a branching step without one, the target taken; absent on a step with a single way on). `fills` maps the fields that step's `fills::` completes to the value they hold now (keyed `artifact.field` only when two fills share a field name). `completed_by` is who performs that step (`human`, `agent` or `engine`) and `completed_at` comes from the change log (present in `procedure_state`, not in `procedure_record` results). `summary` is the one line to read first: `Previous step <slug>: <outcome>; filled <fields>`. After a loop's back-edge the previous step is the one the walk reaches the step from first, because the loop clears the rows it reopens.
   **Decision mismatch.** A call step that also decides, completed with an outcome other than the one its completed called run decided for itself (that run's last recorded outcome), succeeds and carries `warnings: [{ code: 'DECISION_MISMATCH', message }]` in the `procedure_record` result; the import notice repeats the message. The fact stays readable as `procedure_state.state.steps.<step>.decisionMismatch` (`{ stepOutcome, calledOutcome, calledRun }`, derived from the two runs, not stored). It only warns: check which decision is right before moving on.
   **Pause.** `procedure_record` `action: pause` takes an optional `reason`; `procedure_state.state.pause` (`{ by, at, reason? }`, null when not paused) says who paused the run, when and why, and the `RUN_PAUSED` refusal says it in one sentence.
   **Cancelled called run.** When every run a call step started was cancelled, `procedure_state.step.called_runs` shows `status: cancelled` and `step.call_hint` says what to do next: start a new called run for that step (`procedure_start` with the same `caller`) and wait for it, or cancel the calling run. A person's handoff says the same.
   **Held requests.** A step request a pasted changeset held back (`held_requests`) is not remembered by the runner: the saved console file must carry it. When a saved file brings the fields of a person's step but no request, the import notice says the step is not completed and the person presses Mark as done again.
   **Started runs.** The import notice for a run it started (`runs_started[]`, with `turn`, `step` and `console_url`) says whose turn it is once the person's requests are consumed, the person's or the agent's, and links the step to open.

3. **Record each step in one call** with `procedure_record`: do the work, then
   `complete` the step with its `outcome` (a decision step's answer) and its
   artifact facts in `artifacts` (`[{ fact: validated, field: <artifact slug>,
   value, rev }]`; `produced` and `rejected` too). A `complete` of a step that was
   not started claims it in the same changeset, so no separate `start` is needed.
   Record `input` values read as their own facts. The separate calls (`start`, then
   `artifact`, then `complete`) still work and are equivalent, one changeset each. When several transitions are allowed, the runner
   refuses `AMBIGUOUS_TRANSITION` and lists them: ask the user and pass `next`.
   Use `wait` when the step waits on a person (`start` the step first: `wait` needs
   a started step), `fail` when it fails, `pause`/`resume`
   when the user stops and returns, `cancel` to abandon the run.
   **Loops.** A decision may send the run back (a redraft that returns to its
   review): completing a step whose `next` is a step already walked reopens that
   step and every step after it on the path, in one changeset. They read `pending`
   again with their attempts kept, their outputs read `stale`, and the state's
   current step is the one the loop returned to: start it again (its attempt counts
   on). A loop is bounded by its target's `max_attempts` (3 by default): past it,
   `complete` refuses `LOOP_LIMIT` and writes nothing, already at the decision that
   would send the run back. Tell the user, then take another outcome or `fail` the
   step; never retry the same back-edge. Each pass of a step that declares a required
   output records that output again (`MISSING_OUTPUT` otherwise), even when an
   earlier step already validated it.
4. **Console requests.** A person acting from the console never writes the run: they
   record a Step Request (`start`, `wait`, `complete` or `fail` a step) or a
   `run_start` draft (a new run), and may file them under `changes/` themselves
   (§2.2), so a run can advance with no agent present. Catch up first (§2.1). A saved console arrives through `import_console`
   (`nn-innfo`, "Review is a file"), which consumes them for you with `consume=true`. To consume one request by
   hand, list the queue with `procedure_pending` and call
   `procedure_record run=<run> request=<id>` with no `action`: the request names the
   action, and the runner marks it `done`, or `stale` when its step moved since it was
   made, or `rejected` with the reason.
5. **Engine steps** (`executor: engine`) are run with `procedure_record action=run`,
   which executes the step's `command` and records its exit code and file revisions.
   Run one only after the user confirms the command.
6. **Finish.** Pass `finish: completed` on the `complete` of the last step: the same
   changeset closes the run (`close_model`), after which the run is citable evidence
   (`<run>@<event>`). When that completion does not leave the run closable the whole
   call is refused (`CANNOT_COMPLETE`) and nothing is written. A separate
   `procedure_record` `finish` once the state reports `canComplete` still works.
   A review run recorded this way is four changesets: `procedure_start`, then
   `complete` of draft (with its artifact), review (with its outcome) and publish
   (with `finish`).

A refusal writes nothing; read its code, fix the cause and call again. If the
procedure changed after the run started, the run is `drifted`: tell the user and
continue only after `rebase`. Graph diagnostics in the state (a missing slug, an
unknown `next` target, a loop with no guarded branch reported as `CYCLE`) are
reported to the user, never patched around.

### 5.4 Output routing

Write each step's output to the destination the procedure declares (write-once
under `artifacts/`); when none is declared, ask the user before writing. Record it
as an `artifact` fact on the run, and append the `produce_artifact` change that
records the artifact in the domaiNN.

### 5.5 Delegation

When a step declares an NN Tool or an embedded skill, load that skill and let it
run the step (e.g. CLI ingestion → `nn-sources`); do not inline another skill's
commands.

### 5.6 Adaptation

When execution deviates from the declared procedure, capture the deviation and
offer to update the procedure spec. A deviation that repeats, or a sequence the user
ran that no procedure declares, becomes a documented procedure through
`document-sop` (§3), never an ad hoc edit of a shipped one.

### 5.7 Active-run banner and record discipline

While a run is active, EVERY reply you send starts with the `banner` field and the
`console_url` deep link returned by the last `procedure_start`, `procedure_record` or
`procedure_state` call, before anything else you say. Put the URL in a fenced code block:
T3 clients drop the `#fragment` of a markdown file link, so a link written as markdown
opens the wrong view. Why: the maintainer may have several runs open, and the banner is the
only thing that tells them which run you are working on. A reply that cannot show the banner
(you have not called the runner yet this turn) calls `procedure_state` first.

Never claim that an action happened in the domaiNN (a step started or completed, an artifact
produced or validated, a field filled, a file written) without the `procedure_record` call
that records it. Why: a run is derived from its recorded events, so an unrecorded action did
not happen as far as the run, the console and the next agent are concerned. If a call was
refused, say so and fix the cause; never describe the step as done.

---

## 6. Designing a Procedure

Canonical owner of how to design a procedure. Other skills and blueprints link here and MUST
NOT restate these rules. They apply to every domaiNN, whatever its subject. Each rule gives
its reason and a tiny example; `validate_procedure` backs most of them with a lint.

1. **Build or update a data object across steps as an `element` artifact filled with
   `fills::`.** A profile, a config or a record that several steps complete is a kNNowledge
   element whose concept declares the fields; each step lists the fields it completes. Never
   a JSON `kind:: file` that several steps edit: the maintainer cannot edit a file in the
   console, and an element is edited field by field. Private data is fine in the domaiNN
   when its repository is private.

   ```
   ### NN Step: Configure the channel
   slug:: configure
   output:: @channel-profile
   fills:: @channel-profile.account, @channel-profile.query
   ```

2. **Every decision with more than one successor labels its branches on itself.**
   `next:: [new → @configure, existing → @export]` (`->` is accepted). The guard lives on the
   edge, never on the target step: `condition::` no longer exists. A precondition is
   `input:: @artifact`, which the runner enforces (`INPUT_NOT_VALIDATED`), never a prose
   guard. A one-line prose precondition that no artifact can express is a `Precondition:`
   sentence in the body.

3. **A one-time setup and a recurring run are two procedures.** A short entry procedure
   chooses and calls the right one with `call::`. Why: a combined procedure makes every
   recurring run walk, or skip by prose, the setup it no longer needs. Selecting among
   existing instances is a decision whose `fills::` sets the reference.

   ```
   select-channel:  pick → (existing | new)  →  call:: export-channel | call:: setup-channel
   ```

4. **Every input artifact is produced on every path that reaches the step.** Otherwise the
   step can start with nothing to read (`INPUT_NOT_ALWAYS_PRODUCED`). A step that lists the
   artifact among its own outputs is exempt; an optional input is `required:: false`.

5. **A procedure declares no inputs or outputs in its header: its steps do.** Its inputs are
   every external resource a step reads (`{slot}`, a source path or a `model@element`
   address, frozen into `Run Input` rows) plus its parameter slots; its outputs are every
   artifact a step declares as `output`, split into final outputs and intermediate
   handoffs. Add or remove an `input::` or `output::` on the step and the contract moves
   with it; never restore `inputs_required` or `outputs_expected`.

6. **`call::` names the Procedure slug of a document in the same folder** (or a `{slot}`
   that names one), never its file. The called procedure has its own run.

7. **Finish a person's step in the console.** A human step needs what the console renders:
   labelled edges for a decision, `fills::` for the fields, an artifact `verify:: human`
   for a sign-off (§2.3). Prose the console cannot show sends the person back to you.

8. **Run `validate_procedure` after every edit and fix errors AND warnings before handing
   over.** A warning is a design defect the runner will not stop. Codes:

   | Code | Severity | Meaning |
   |---|---|---|
   | `CONDITION_REMOVED` | error | The step still carries `condition::`; move it to an edge label, an `input::` or a `Precondition:` sentence |
   | `UNLABELLED_BRANCH` | error | A step with several successors has an edge with no label |
   | `INVALID_EDGE_LABEL` | error | A label is neither an outcome token nor `@artifact validated` |
   | `UNPRODUCIBLE_LABEL` | error / warning | An artifact label no step produces, or `waiting`/`failed` on an engine step (errors); a token no exit code of an engine step maps to (warning) |
   | `INPUT_NOT_ALWAYS_PRODUCED` | error | An internal input is not produced on every path that reaches the step |
   | `INVALID_FILLS` | error | A `fills::` entry is malformed or names an artifact that is not an `element` output of the step |
   | `EVENT_IS_TASK` | error | An `event` step carries work (`executor`, `command`, `output`, `call`); make it a task |
   | `DUPLICATE_FIELD` | warning | A step repeats a `key::` line; the parser keeps the last one |
   | `FILE_ARTIFACT_MANY_WRITERS` | warning | A `kind:: file` artifact is an output of three or more steps; model it as an element and use `fills::` |
   | `AMBIGUOUS_BRANCH` | warning | One outcome token leads to two different steps; the runner refuses more than one |
   | `HUMAN_STEP_WITHOUT_FORM` | warning | A person's step asks to enter or choose data (enter, fill in, upload, choose, select, pick...) but declares no `output::`/`fills::`, or its text offers a choice (approve, reject, return for correction, request correction ... or ...) with no labelled `next::` edge; a decision whose choice is an outcome label is not flagged, and a step with `call::` is excused for data entry only, never for a choice |
   | `DUPLICATE_EDGE` | warning | The same label is written twice towards one step; different outcomes may share a target, a repeated one tells the run nothing |

   Runtime refusals to expect while running: `INPUT_NOT_VALIDATED` (a step starts before an
   internal input is validated) and `FILLS_INCOMPLETE` (`complete` while a `fills::` field is
   empty).

### 6.1 Procedures over objects

When the work is about something that lives on after the run (a contract, an invoice, a client), declare it
as an object instead of an artifact. Its fields, its files and its state belong to the object, in its own
kNNowledge document; the run only records which object it works on.

```markdown
## NN Procedure: Hire a client
receives:: [client: Client]
creates:: [contract: Contract]

### NN Step: Review
step_type:: decision
executor:: human
deadline:: 14d
input:: [@contract draft, @contract.document]
output:: [approve → @contract revised, change → @contract draft]
next:: [approve → @large-amount, change → @write]
```

- **Start** with `procedure_start objects: {"client": "<model>@<element>"}`, one for each name in `receives::`.
- **Complete** the step that creates an object with `objects: {"contract": "<model>@<element>"}`, after writing it.
- The completion moves the object to the state the step leaves. `OBJECT_STATE_REFUSED` means that the
  transition needs a person: ask them to make it in the console, then complete again. Never look for
  another way to change the state.
- `OBJECT_STATE_CHANGED`, or a run `blocked` because its object moved: stop and tell the person. Do not put the
  state back.
- Record a file of an object with `record_artifact`, passing `run: <run>@<step>`. An `executor:: engine` step
  without `command` renders the template its file field declares: use `action: run`.
- A decision the data can take is `executor:: engine` with conditions as labels and `else` last. One you take
  yourself needs `reason`.
- A working file that belongs to no object (a report, a plan) is the step's `result::`. Write it at the path
  `step.result` gives before you complete; a later step reads it as `@step.result`.
- `procedure_pending` lists under `waiting` the steps that wait on somebody, and those past their `deadline::`.

`validate_procedure` refuses, as errors: `INVALID_OBJECT_DECL` (not `name: Concept`, or a name used twice),
`UNKNOWN_OBJECT`, `OBJECT_NOT_CREATED` (no step has it as output), `INVALID_OUTPUT_LABEL` (an outcome no edge has,
or two states for one outcome), `INVALID_OUTPUT_REF`, `UNKNOWN_RESULT`, `INVALID_RULE` and `INVALID_DEADLINE`.
