---
name: nn-usability-audit
description: |
  Repeatable usability audit of procedure runs in a domaiNN: the agent plays BOTH the agent and the person, but keeps them apart. It lists the domaiNN's procedures and asks which to simulate, runs each end to end on a throwaway copy (the agent through nn-mcp, the person by driving the real console in a real browser with Playwright), reports the friction points with evidence, and asks whether to implement improvements. Never edits the real domaiNN. Triggers: usability audit, usability test, simulate procedure, simulacro, auditoría de usabilidad, prueba de usabilidad, simular procedimiento, handoff test, user-flow simulation, nn-usability-audit.
version: "V_0-1-0"
last_updated: 2026-12-19
license: MIT
compatibility: opencode, claude-code, cursor, any agent supporting skills
metadata:
  source_type: original
  mcp: "nn-mcp"
bundled_blueprints: []
---

# nn Usability Audit

Turns the hand-run "simulacro" of a procedure (a person in the console, an agent in the chat,
handing work back and forth) into a repeatable audit. It answers one question: **could a person
who has never seen cogNNitive finish this procedure by following only what the console and the
agent tell them, without getting lost or losing work?**

Owner of the procedure protocol is `nn-procedures`; owner of deep links is `nn-navigation`. This
skill restates neither: it uses them as a tester would.

## 0. Activation Gate

Run the canonical gate of `nn-preflight` (greeting + integrity check) unless `nn` already did in
this session. Then follow the four phases below, in order. Phases 1 and 4 each end with ONE
question and a full stop.

## The four phases

| # | Phase | Ends with |
|---|---|---|
| 1 | **Pick**: list the procedures of the domaiNN in scope | one multi-select question, then **STOP** |
| 2 | **Simulate**: each chosen procedure end to end, on a throwaway copy | evidence notes (no message to the person) |
| 3 | **Report**: friction table per procedure, grouped, with a suggested fix each | the report |
| 4 | **Decide**: ask what to do with the findings | one question, then **STOP** |

Hard rules for the whole audit:

- **The first action of the audit is Phase 1.** Prepare nothing, start nothing, before the person
  has answered.
- **The person's domaiNN is read-only here.** Phase 2 works on a copy (§2.1); every nn-mcp call
  passes that copy as `domain`. Never call `procedure_start`, `procedure_record`, `import_console`
  or `regenerate_console` without the `domain` argument: the server's default domaiNN is the real one.
- **Do not narrate routine progress.** Keep notes (§2.5); the person reads the report.
- **Questions follow the person's language** (the skill text is English; ask in Spanish if they wrote in Spanish).

## 1. Phase 1: Pick (FIRST ACTION)

1. List what the domaiNN in scope offers: `list_blueprint_procedures` with `path` set to `"."`
   (the scope-aware listing: model, nearest scope, the domaiNN root `procedures/`, the bluepriNNt
   package; see `nn-procedures` §4 and §5.2). Do not combine `path` with `domain`. If the person
   named a domaiNN other than the server's, list it by reading its `procedures/*_procedures_NN.md`
   files and the `procedures/` folders under `specs/bluepriNNts/`, as `nn-procedures` §5.2 does.
2. Offer only entries whose `status` is `selected`; mention `shadowed` ones in one line. A procedure
   that another one calls with `call::` runs as part of its caller: mark it `(called by <id>)` and
   suggest picking the caller.
3. Show one line per procedure: id, title, scope badge (`[model]`, `[domain]`, `[blueprint:<name>]`),
   and, when cheap to know, how many steps are the person's and how many the agent's.
4. Ask **one** multi-select question: which procedures to simulate. Use the client's multi-select
   question tool when it exists and fits (it allows 4 options at most); otherwise print a numbered
   list and ask for the numbers, or "all". Add a recommendation (a procedure that mixes person and
   agent steps and calls another is the most revealing).

   > ES: «Estos son los procedimientos de este dominio. ¿Cuáles quieres que simule?»
   > EN: "These are the procedures in this domaiNN. Which ones should I simulate?"

5. **Stop and wait.** An empty list is a finding: say so, name where you looked, and stop.

## 2. Phase 2: Simulate

### 2.1 Build the sandbox (never the real domaiNN)

```bash
node <skill-dir>/scripts/prepare-sandbox.mjs <domaiNN folder> --out <audit dir> [--port 8899] [--serve-script <nn-navigation skill>/scripts/serve-console.mjs]
```

It copies the domaiNN to `<audit dir>/domain` (no `.git`, no `node_modules`, no `.cache`), creates
an **empty** `home/`, an empty browser `profile/`, `shots/` and `downloads/`, and prints the paths,
the environment and the serve command as JSON. It refuses an audit folder inside the domaiNN (or
containing it) and a non-empty one. Windows: use forward-slash absolute paths (`D:/tmp/audit-1`).
Then, in this order:

1. `regenerate_console` with `domain=<audit dir>/domain`: a copy's console can be stale.
2. Serve the **copy** over HTTP, in the background, with the empty HOME: `node
   <nn-navigation skill>/scripts/serve-console.mjs <audit dir>/domain --port <n>`
   (`HOME` and `USERPROFILE` set to `<audit dir>/home`). `file:` links lose their `#fragment`
   in T3 Code and in some other clients, and a console opened as `file:` cannot use the clipboard
   reliably; the person role always uses `http://127.0.0.1:<port>/domaiNN_console.html#…`.
3. Check the harness: `node <skill-dir>/scripts/console-driver.mjs --profile <audit dir>/profile
   --url http://127.0.0.1:<port>/domaiNN_console.html --actions -` with `[{"text":true}]` on stdin.
   When Playwright is missing it prints the install recipe: install it into `<audit dir>/tools`
   (`npm install --prefix …/tools playwright`, then `PLAYWRIGHT_BROWSERS_PATH=…/tools/browsers node …/tools/node_modules/playwright/cli.js install chromium`), say so in one line, and run the driver with `NN_AUDIT_PLAYWRIGHT=<audit dir>/tools`. Keep the browsers inside the tools folder: `playwright install` deletes the browsers of other Playwright versions from a shared cache. A tools folder outside the audit folder can be reused by the next audit.
   Never install into the domaiNN or the cogNNitive repository. A machine that cannot run a
   browser makes the audit **partial**: say so at the top of the report and do not claim console findings.

### 2.2 Two roles, two channels

| Role | Acts through | May read | Must never |
|---|---|---|---|
| **Agent** | nn-mcp with `domain=<copy>`: `procedure_start`, `procedure_state`, `procedure_record`, `procedure_pending`, `import_console` | run state, the procedure, files | click in the console; complete a person's step; invent a person's answer |
| **Person** | the console in the browser, through `console-driver.mjs` | only what a person sees: the console page, the agent's reply text, the deep link | read `procedure_state`, run files or the procedure document to decide what to do |

The person role starts every turn from the **reply the agent would send** (§2.3 step 1), and does
only what that text and the page make clear. If the instructions are not enough, that is the finding:
write it down and then take the most natural reading, never the one you know from the code.

An agent that "helps" by rewriting results (editing a run file or `changes/`, re-recording a step
another way after a refusal, applying a person's draft by hand) breaks the simulation: the audit
then measures the agent, not the product. A refusal is evidence; record it, then take the route
the documented protocol offers a real agent.

### 2.3 The loop, per chosen procedure

1. **Agent turn.** Start the run (`procedure_start`, `actor` agent) or catch up (`procedure_state`).
   Compose the reply a real agent would send: the `banner`, the `console_url` in a fenced code block
   (`nn-procedures` §5.7, `nn-navigation` §0) and the `handoff_message` verbatim when the result
   has one. Save that reply text in the notes. Convert `console_url` for the browser: keep the
   `#…` part, replace the origin with the served `http://127.0.0.1:<port>/domaiNN_console.html`.
2. **Person turn.** Open the link with the driver and act with the person's eyes only. Typical
   batch (adapt the labels to what the page really shows; they change between console versions):

   ```json
   [{"goto": "http://127.0.0.1:8899/domaiNN_console.html#navigator&focus=…&step=…"},
    {"text": true}, {"shot": "step-1"},
    {"button": "Run Intake Invoice"}, {"wait": 1500}, {"shot": "after-run"},
    {"button": "Mark as done"}, {"button": "Copy 1 change"}, {"wait": 800},
    {"button": "Copy 1 change"}, {"wait": 1200}, {"clip": "paste-1.md"}]
   ```

   The top-bar Copy button opens a "Copy changes" dialog whose own button carries the same label:
   press it twice, in the same batch (the dialog does not survive a page load), then read the clipboard.
   Set the reviewer name in the dialog (or the header) first, once; a person who skips it is a scenario of its own.
   Save the page text and a screenshot at every decision point. Press what a person would press
   (`button` by exact visible name, `click` with `text=…` for links and chips). Fill forms with
   plausible values. Use `{"download": "<selector>"}` for the route that saves the console file.
3. **Hand back.** Give the agent what the person produced: a pasted changeset
   (`import_console` with `changeset` = the text from `clip`) or the saved console file
   (`import_console` with `path` = the file in `downloads/`), `apply` true, and `consume` true to
   consume the Step Requests (in the sandbox the audit is the confirming user). Read the import
   notice as the person would read it: is whose turn it is, and what to do next, clear?
4. **Agent turn again.** `procedure_state`; do the agent's steps with `procedure_record`
   (`complete` with its `outcome`, `artifacts`, `finish` on the last step) and loop to step 2.
   A step whose `executor` is a person is never recorded by the agent.
5. **Close.** Record the final handoff the console offers (`run_handoff`), and note how the run
   ends: banner, message, what the person is told to do next.

Run the happy path first, then the stress cases of `references/checklist.md` §B that the procedure
allows: reload mid-run, save and re-import the console file, paste-only versus file import,
importing twice, pause and resume, a cancelled called run, a completed called run, a stale deep
link, a person with no name set, a non-default branch at every decision, a loop back-edge.
Start at least one run from the console (a person pressing Run), not only from the agent.

### 2.4 What to look for

Apply the heuristics in `references/checklist.md` §A at every turn boundary. The short version:
after each action, does the person know **whose turn it is, what to do, where to click, and what
just happened**; does anything they typed survive; does the copy name the controls that exist.

### 2.5 Notes (evidence)

Append to `<audit dir>/notes.md` as you go, one block per friction: procedure, run id, step slug,
what was clicked or called, the verbatim text seen, the screenshot path, and the heuristic. The
report is built from these notes, nothing else. A point you only inferred from code, or could not
reproduce, is marked **unverified** in the report.

### 2.6 End of Phase 2

Stop the server (kill the background process you started), keep `<audit dir>` (it is the evidence)
and move to Phase 3. Do not delete the sandbox without being asked.

## 3. Phase 3: Report

Use `references/report-template.md`. For each simulated procedure: a one-paragraph verdict
(finished? how many agent round trips? where did it hurt?) and a table of friction points grouped as
**blockers**, **confusing copy**, **missing feedback**, **inconsistent naming** and **data-loss
risks**. Every row has: what the person saw, what they needed, severity (blocker / high / medium /
low), evidence (run id, step, what was clicked, screenshot), and one concrete suggested improvement.
Plain language, no internal jargon the person would not see. Close with the strongest three
findings across procedures and what was **not** exercised (and why). Link any unit you mention
with a console deep link (`nn-navigation` §0), pointing at the sandbox copy and saying so.

## 4. Phase 4: Decide (LAST ACTION)

Ask **one** question and stop; implement, file or merge nothing before the answer:

> ES: «¿Quieres que implemente mejoras para estos hallazgos?» · EN: "Do you want me to implement improvements for these findings?"

Options: **all**, **pick some** (name them by id), **file them as an issue**, **not now**.
"File as an issue" means one grouped issue with the table and the evidence; for a finding about
cogNNitive itself (runner, console, a bluepriNNt) that is an issue in the cogNNitive repository,
for one about the person's own procedures it is a note or issue in their tracker. Procedure
fixes follow `nn-procedures` §6 and end with `validate_procedure`.

## 5. Traps

| Trap | What to do |
|---|---|
| T3 Code (and other clients) drop the `#fragment` of a `file:` link | Hand deep links over in a fenced block; the browser opens the served `http://127.0.0.1:<port>/…` URL |
| The console opened as `file:` has no reliable clipboard or downloads | Always serve the copy over HTTP (§2.1) |
| A call without `domain` writes to the real domaiNN | Every nn-mcp call passes `domain=<copy>`; check the path in the result |
| A leftover browser profile or HOME hides first-run friction (no name set, no drafts) | Fresh `profile/` and empty `home/` per audit |
| Drafts live in the browser's `localStorage`, per origin and profile | Keep one profile for the whole audit; a new port is a new origin and a "new person" |
| Labels change between console versions | Read the real label from `{"text": true}` before pressing; never hard-code from memory |
| The console is a snapshot; `console_regenerating` is true right after a write | Wait or reload before judging a stale view; stale-after-write is a finding only if it stays stale |
| The agent fixing things on its own | See §2.2: refusals are evidence |
| Running every procedure to the end | A blocker with no documented workaround ends that procedure: report it, move on |

## 6. Files

| Path | Holds |
|---|---|
| `scripts/prepare-sandbox.mjs` | the copy, the empty HOME, the profile and the serve command |
| `scripts/console-driver.mjs` | the Playwright driver: action list in, JSON results, screenshots, clipboard and downloads out |
| `test/usability-audit.test.mjs` | the contract of the scripts and of this file (runs in the repository gate) |
| `references/checklist.md` | heuristics (A), stress scenarios (B), severity scale (C) |
| `references/report-template.md` | the report skeleton and one filled example row |
