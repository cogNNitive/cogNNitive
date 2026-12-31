---
name: nn-navigation
description: "How a domaiNN is structured, how its console works, and how to link a person to any knowledge unit. HARD RULE: whenever you name the console or refer to ANY knowledge unit (element, kNNowledge document, concept, field, procedure, run, source, view) in ANY reply, ALWAYS include a console link with a deep link to that unit or view. Holds the verified deep-link forms (Navigator first), how to get a unit's id, and the traps that make a link silently open nothing. Triggers: console, domaiNN_console, deep link, link to the console, open in the console, show me, where is, knowledge unit, element, kNNowledge document, concept, Navigator, navigate, domain structure, how is the domain organised, hierarchical id, qualified id."
version: "V_0-2-0"
last_updated: 2026-12-14
license: MIT
metadata:
  source_type: original
bundled_blueprints: []
---

# nn-navigation

What a domaiNN holds, where each thing lives, how the console shows it, and how to send a person
straight to one unit of it.

## 0. The rule (read this first, apply it always)

> **Whenever you name the console, or refer to any knowledge unit, in any reply or interaction
> with the person, you MUST ALWAYS include a console link with a deep link to that unit (or to
> the view you mean). Always. Always. Always.**

A knowledge unit is anything the console can show: an **element**, a **kNNowledge document** (a
model), a **concept**, a **field**, a procedure or one of its runs (both are elements), a source
or file, a matrix, an applied change, or a whole view such as Navigator or Schema.

How to apply it:

1. **Every mention gets a link**, not only the first one and not only when asked. A list of five
   units is five links. "I updated Call 57" without a link is a violation.
2. **When a specific unit is the subject, the link goes to that unit.** "Open the console and search
   for X" is never the answer; the link opens X. A link to the console itself, with no deep link,
   is fine when no unit is the subject (for example, telling the person where the console file is).
3. **Hand the URL over smartly: an HTTP deep link is clickable, a `file:///` link is copyable text.**
   - **Preferred — the console server.** Chat clients (T3 Code verified) turn a `file:` markdown
     link, and a file path in inline code, into a "file" chip that opens the console's home page
     and **discards the `#…` fragment**. An `http://127.0.0.1:<port>/…` URL is an ordinary web
     link: it is not intercepted, reaches the browser with the fragment intact and opens the unit
     on one click. Start the server for the domaiNN **once per session** (§7) and hand the deep
     link over as a normal markdown link (`[label](http://127.0.0.1:8899/domaiNN_console.html#…)`).
     The server is loopback-only and read-only.
   - **Fallback — the fenced `file:///` URL.** When the server is not running (or the client
     forbids localhost), hand the same deep link over as a `file:///` URL alone in a fenced code
     block: never as a markdown link, and never inline in a sentence. The person pastes it into
     the address bar. The same fenced block also works while the server is up: give both.
   - Never give the unit link in a form the client will mangle (a `file:` markdown link, or a
     fragmentless `http://…/domaiNN_console.html`).
4. **Never invent a link you could not build.** If you cannot build it (no console file yet, the
   unit's id is unknown), say so, build it first (§1) and then give the link. Do not guess an id.
5. **This rule does not wait for the activation gate.** Do not postpone a link to run preflight.

After you change the domaiNN, link every unit the change touched **and** the applied change itself (§2).

Format to hand over: the unit's name in bold, then the HTTP link as a normal markdown link and the
same deep link as a `file:///` URL alone in a fenced block. One pair per unit; for more than five
units, print the list of names and then one block with one URL per line, in the same order. A plain
`http://127.0.0.1:<port>/domaiNN_console.html` (or the fenced `file:///…/domaiNN_console.html`
with no fragment) is fine for "open the console" (it opens the home page).

**Call 57** (`ops_notes@call-57`)

[Open in the console](http://127.0.0.1:8899/domaiNN_console.html#navigator&focus=ops_notes&concept=Note&element=ops_notes%40call-57)

```text
file:///D:/work/ops/domaiNN_console.html#navigator&focus=ops_notes&concept=Note&element=ops_notes%40call-57
```

## 1. Build a link in four steps

1. **Console file.** The domaiNN's console is `domaiNN_console.html` at the domaiNN root (the
   folder holding `domaiNN_NN.md`). `regenerate_console` returns the path it wrote. Make it a
   `file:///` URL: forward slashes, a drive letter on Windows (`file:///D:/…`), spaces as `%20`.
2. **Unit id.** Take it from nn-mcp, never from the HTML payload: `list_knowledge` (documents and
   their ids, `collection` for the members of one concept), `read_knowledge` (an element's id and
   concept), `query_units`. An element id is **model-qualified**: `<model id>@<slug>`, for example
   `Transcriptions_transcription@grabacion-nov-57`. The bare slug is not an id.
3. **Form.** Use the Navigator form (§2). It carries the model, the concept and the element, so
   it works for every level, and it stays in the address bar.
4. **Encoding.** Percent-encode each value with `encodeURIComponent`: `@` → `%40`, `/` → `%2F`,
   space → `%20`. A raw `@` also works (verified), so an unencoded id is not the bug.

Sending someone to a unit that was created or changed after the console was last generated opens
nothing. `apply_change` regenerates the console; when its result reports that regeneration
failed, call `regenerate_console` before you hand out the link.

## 2. The deep-link forms

The Navigator is the preferred target for a knowledge unit. It addresses a unit at every level
(domain → document → concept → element → field), keeps its hash in the address bar so a reload or
a pasted copy lands on the same unit, and gives the person the breadcrumb to walk up and down.

For `navigator-run-step`, `{run_model}` is the run document id, `{run_id}`
is the full model-qualified Procedure Run id, and `{step}` is the Step slug in that
run's procedure.

The block below is the contract. `test/console-deep-links.test.mjs` reads it and opens every line
in the console runtime, so a form listed here is proven and a form not listed here is not
promised. Placeholders: `{model}` the hierarchical id of the kNNowledge document, `{concept}` the
concept name, `{id}` the full qualified element id, `{id_encoded}` the same id percent-encoded,
`{field}` a field name, `{change_id}` the percent-encoded id of an applied change
(`<changeset file name without .md>%23<change id>`), `{view}` a tab id, `{query}` a percent-encoded search.

```deep-link-contract
navigator-element          #navigator&focus={model}&concept={concept}&element={id}
navigator-element-encoded  #navigator&focus={model}&concept={concept}&element={id_encoded}
navigator-run-step         #navigator&focus={run_model}&concept=Procedure%20Run&element={run_id}&step={step}
navigator-concept          #navigator&focus={model}&concept={concept}
navigator-model            #navigator&focus={model}
navigator-field            #navigator&focus={model}&concept={concept}&field={field}
view                       #{view}
navigator-search           #navigator&q={query}
navigator-changes          #navigator&focus=changes
navigator-change           #navigator&focus=changes&concept=Change&element={change_id}
```

| Form | Opens | Use it for |
|---|---|---|
| `navigator-element` | the element's card in the Navigator | **any element: the default** |
| `navigator-run-step` | a Procedure Run card with its named step focused: that step is selected in the spine and its panel opens, while the `CURRENT` mark (`YOUR TURN` when it waits on the person) stays on the step the run is on (a step the run already left also shows a "run is now on" bar) | a pending human turn or a specific step in a run |
| `navigator-concept` | the concept's sheet with its members table and matrices | "all the Notes" |
| `navigator-model` | the document's sheet: contained documents, elements, concepts | a kNNowledge document |
| `navigator-field` | the field definition of a concept | a field |
| `#navigator` | the domain root of the Navigator | the domaiNN as a whole |
| `view` | that tab (ids in §5) | Domain, Alerts, Schema |
| `navigator-search` | the Navigator with that search applied (the console itself writes `concept:<Name>` queries) | a set that has no sheet |
| `navigator-changes` | the `changes` document: every applied change of the domaiNN | "what changed" |
| `navigator-change` | one applied change as an element card (operation, target, author, status) | the change you just applied |

Verified facts that decide how you write the link:

- `element=` takes the **full** qualified id. `element=call-57` (the slug) renders "Element not
  found in this model."
- A `/` in a hierarchical document id is part of the id: `focus=series%2Fepisode`.
- **Do not hand out `#el-<id>`.** It exists (the console's own reference pills and "Reveal in
  context" use it) but it is consumed on arrival: the console scrolls to the card and then clears
  the hash, so a reload no longer names the unit. An empty address bar after one means it worked.
- **Changes.** An applied changeset is not one unit: each change in it is an element of the
  `changes` document, id `<changeset file name without .md>#<change id>`, concept `Change`. The `#`
  inside that id **must** be percent-encoded (`%23`). There is no link to a changeset file as a
  whole, and `q=` does not narrow the Change table (tried); link the individual changes, or
  `navigator-changes` for the list.
- An unknown id, or an id the console was generated without, is **silent**: no error, no card.

## 3. Traps (each one cost an agent an hour)

| Symptom | Real cause | Not the cause |
|---|---|---|
| "Element not found in this model." in the Navigator | `element=` got the slug, not `<model>@<slug>` | the `@` |
| Link opens the console but no card | the id is not in the payload: wrong id, or the unit is newer than the console (regenerate) | async decoding of the payload |
| Link opens a different view than asked | a scoped export carries one view only; any other `#…` falls back to it | the browser |
| The link opens the console's home page, not the unit | the client made the `file:` markdown link a file chip and dropped `#…` (verified in T3 Code); the same URL pasted from a fenced block works, and an `http://127.0.0.1:<port>/…` link (§7) is not intercepted | the console, the id, the `@` |
| A `navigator-run-step` link opens the run on its current step, not the `step=` one | the slug is not a step of that run's procedure (it falls back to the current step), or the console was generated from an older copy of the run sheet: re-hydrate the blueprint and regenerate the console | the `&step=` form itself, which the console honours |

Two hypotheses were tested and **refuted**, do not report them as causes: the `@` in an id breaking
the fragment (a raw `@` and `%40` both open the card), and the compressed `nn-model` slot being
decoded too late (the console decodes the payload first and only then boots and reads the hash).

A console generated before 2026-11-16 may not clear a consumed `#el-` link, and one generated
before 2026-11-17 stores its payload differently. When behaviour differs from this page, check the
version banner of the console and regenerate before debugging.

If a link must be verified, open it in a browser and look for the card. Reading the console code
is not a verification.

## 4. How information is structured in a domaiNN

Canonical vocabulary (`iNNfo/specs/vocabulary.json` is authoritative):

| Level | Term | What it is |
|---|---|---|
| 0 | defiNNition | the meta-specification language |
| 1 | iNNfo, meta-bluepriNNt | the concrete specification meta-template |
| 2 | **bluepriNNt** | a domain schema: concepts, fields, matrices (`template`, `app` are retired aliases) |
| 3 | **kNNowledge** | data written against a bluepriNNt; uncountable ("N kNNowledge documents") |
| container | **domaiNN** | the workspace; itself a kNNowledge document (`domaiNN_NN.md`) |

Do not say "model", "workspace" or "template" to the person; they are legacy routing aliases.

A domaiNN is a folder. These parts are verified:

| Path | Holds |
|---|---|
| `domaiNN_NN.md` | the domaiNN's own document; its entrypoint and its declarations |
| `domaiNN_console.html` | the generated console, one file, offline |
| `kNNowledge/` | compact kNNowledge documents, `<stem>_NN.md`; the stem without `_NN` is the document id |
| `specs/bluepriNNts/<name>/spec_NN.md` | the bluepriNNts this domaiNN uses (owned, hydrated or forked) |
| `sources/import/`, `sources/conversations/`, `sources/sync/<alias>/` | raw sources, kept transcripts, read-only mirrors; each file has a `*_sidecar_NN.md` |
| `changes/` | applied changesets (`*_changes_NN.md`), the history every unit's provenance is derived from |
| `runs/<run>/` | the recorded runs of procedures |
| `artifacts/` | every producer output, write-once, with a UTC suffix `_YYYYMMDDTHHmmssZ` |
| `consoles/views/<slug>.js` | custom console views for this domaiNN |

Other folders can exist (`procedures/`, `assets/`, `staging/`, `tools/`); read the domaiNN's own
document before assuming what they hold.

Identity, in one paragraph. A **concept** is stored **compact** (all its instances are elements
of one document) or **distributed** (each instance is its own *instance model*, in a folder given
by the concept's placement rule). A document's id is its **hierarchical id**: the stem without
`_NN` for a compact document, a container chain plus slug (`series/episode`) for an instance
model. An element is addressed `<document id>@<slug>`. A **title is display-only** and never
resolves an address: two documents can share a title; the id never collides.

How things relate: a **source** is evidence; a **change** is the recorded, sealed edit of a unit
that cites its sources; **lineage** (`read_lineage`) is computed from the applied changes; an
**artifact** is a producer's output recorded by a change. Nothing is persisted about provenance
inside a unit.

## 5. How the console works

- **One offline file.** `domaiNN_console.html` carries the runtime, the styles, the schema and the
  whole payload. No server, no network. It is generated, never edited by hand: regenerate it with
  the nn-mcp tool `regenerate_console`.
- **Boot.** The payload sits in `<script id="nn-model" type="application/x-nn-deflate-base64">`.
  The page decodes it, boots, builds the tabs and only then reads the URL hash. Never parse the
  HTML to read data; use nn-mcp. A person's saved console is read with `import_console`.
- **Views are tabs, chosen by the hash.** Built-in ids, each present only when the payload has
  what it shows:

  | Id | Title | Present when |
  |---|---|---|
  | `navigator` | Navigator | always, except in a scoped export, which carries only its one view |
  | `domain` | Domain | the domaiNN declares documents |
  | `alerts` | Alerts (a Domain sub-tab) | the domaiNN declares documents |
  | `metamodel` | Schema (a Domain sub-tab) | the bluepriNNts declare concepts |

  `#users` opens the Navigator filtered by `concept:User`, `#versions` opens the About dialog,
  `#map` opens Schema and `#map&element=<id>` opens that element in the Navigator.
  Custom views from `consoles/views/<slug>.js` add tabs whose id is the slug. `#<id>` of a tab the
  console does not have falls back to its default view without an error. The drafts tab has no
  verified hash form; applied changes are linked through the Navigator (§2).
- **One Navigator.** Navigator is the only way to browse and the link target. It has three
  sub-tabs (Browse, Files, Matrices), a Content / Structure / All scope, and four presentations
  of the same units (sheets, cards, badges, table). Files and Matrices are its sub-tabs
  (`#navigator&sub=files`, `#navigator&sub=matrices`), not top-level tabs. The old ids
  `#explorer`, `#files` and `#matrices` still open the Navigator.
- **Drafts and the round trip.** A person's edits in the console are drafts. They leave as a saved
  console or a changeset and come back through `import_console` into `changes/`. The console never
  writes your files.
- **Regenerate after writing.** The console is a snapshot of the payload at generation time.

## 6. Related

- `nn-innfo` authors and validates kNNowledge; `nn-sources` ingests sources; `nn` routes the job
  loop. Each of them should hand out links under §0 whenever it mentions a unit.
- `docs/documentation/content/concepts/storage-and-identity.md` explains compact and distributed
  storage and hierarchical ids in depth; `docs/documentation/content/vocabulary.md` the terms.
- `skills/nn-console` (maintainer-side) covers authoring custom views, not linking.

## 7. The console server (clickable HTTP deep links)

The console is still one offline file; the server only adds a clickable transport for its deep
links so a chat client that mangles `file:` links (T3 Code) can open a unit on one click.

- **Start it once per session, per domaiNN** (loopback only, read-only). The script ships inside
  the skill, at `skills/nn-navigation/scripts/serve-console.mjs` (a byte-identical copy lives at
  the repository root `scripts/serve-console.mjs` so a repo checkout can run it from there):

  ```bash
  node <skill-dir>/scripts/serve-console.mjs <domaiNN folder> [--port 8899] [--host 127.0.0.1]
  ```

  It prints `console: http://127.0.0.1:<port>/domaiNN_console.html` and keeps running in the
  background until stopped (Ctrl+C, or kill the pid at the end of the session). The default port
  is **8899** on purpose: a link handed to the person in one turn still resolves in the next.
  `--port 0` picks a free port and prints it. It refuses to bind a non-loopback host and refuses
  a folder with no `domaiNN_console.html` (regenerate the console first). It answers `404` for
  anything outside the folder and serves with `cache-control: no-store`, so a regenerated console
  is picked up on the next click without a hard reload.
- **Deep link form**: same hash as the `file:///` link, different origin.

  ```text
  http://127.0.0.1:8899/domaiNN_console.html#navigator&focus=<model>&concept=<Concept>&element=<id_encoded>
  ```

  Example (the same Call 57 as §0):

  [Open Call 57](http://127.0.0.1:8899/domaiNN_console.html#navigator&focus=ops_notes&concept=Note&element=ops_notes%40call-57)

  `scripts/serve-console.mjs` exports `serveConsole(domain, { port, host })` (resolves to
  `{ url, port, host, consoleFile, close }`) and `deepLinkUrl(origin, hash)` for callers that
  need the server in-process.
- **What to hand over**: with the server up, give the markdown HTTP link (clickable) **and** the
  fenced `file:///` URL (copy-paste fallback). If the server cannot run (no port free, a client
  that blocks localhost), give the fenced `file:///` URL alone and say the server is not up. Never
  hand over a fragmentless `http://…/domaiNN_console.html` when the subject is a unit: it lands
  on the home page exactly like the mangled `file:` link.
- **One server per domaiNN folder**: a second start on the same port fails (port in use) and the
  first server keeps serving its own folder. If a link opens the wrong domaiNN, check which folder
  the running server was started on before rebuilding the link.
