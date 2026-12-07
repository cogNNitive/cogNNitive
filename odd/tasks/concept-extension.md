# concept-extension

Objective: let a composite bluepriNNt add fields to a Concept it `includes` (Block D of `PLAN-blueprint-distribution-2026-12-06.md`, option D-b), and remove `specializes:` from the grammar.
Branch: `spec/concept-extension`. Delivery: D1 (spec) is its own PR for maintainer sign-off; D2-D6 follow. Lane **heavy** (new Level-1 primitive, new meta-spec version).
Delta spec: `openspec/changes/concept-extension/specs/concept-extension/spec.md`. Meta-spec: `iNNfo/specs/iNNfo_V_0-11-0_NN.md`.

## Why

A user installs `bands` and needs `subgenre` and `decade` on `Band`. `includes` composes whole Definitions, so redeclaring `Band` with two more fields is a validation ERROR (different canonical form, Collision Rules). `includes` adds new Concepts, Matrices and relationship types, but cannot add a field to an included Concept. `specializes:` exists in older grammars but is reserved and inert.

## What

- New Level-1 primitive `Concept Extension` (`## NN Concept Extension: Band`) in the composite bluepriNNt, adding Field Definitions only, under the plan's seven rules.
- Collision Rules point to the Concept Extension rules for extension fields.
- `specializes:` listed under Removed Constructs (D5).
- New meta-spec `iNNfo_V_0-11-0_NN.md`, because `iNNfo_V_0-10-0_NN.md` is published (commit `b01b56671`, "publish iNNfo V_0-10-0"), registered in nn-core's canonical registry, and scaffolded into every new domaiNN (`nn-core/src/scaffold/domain.ts`). Published specs are write-once.

## Out of scope

- D-c inheritance (`specializes`, a derived type): two types per instance, polymorphic queries, placement and console complexity.
- Namespacing extension fields (Salesforce-style prefixes): the heavier fallback if upstream name collisions become frequent.
- D2-D6: parser/validator, schema resolution, `nn-update` report, nn-core registration of V_0-11-0, how-to rewrite.

## Open questions and assumptions (for maintainer sign-off)

- A1 (assumption) — How fields attach: an extension field is any Field Definition of the composite whose `concept::` names a Concept the composite declares a `## NN Concept Extension:` for. The plan gives the heading syntax but not the attachment.
- A2 (assumption) — A Concept Extension element accepts only `slug`; any other Concept Definition property is an ERROR. The plan forbids storage, placement, write policy and icon; the closed list also forbids `container`, `type`, `color` and `weight`.
- A3 (assumption) — "the bluepriNNt's `includes` closure" excludes the extending bluepriNNt itself: extending a Concept you declare is an ERROR (edit the Definition instead).
- A4 (assumption, reconciles rules 3 and 5) — Validation is stateless and cannot tell "the author redeclared an upstream field" from "upstream added it later". So an extension field identical in canonical form to an upstream field is always the info `EXTENSION_FIELD_REDUNDANT`; a differing one is always `EXTENSION_FIELD_COLLISION`. Two extensions declaring the same field are always an ERROR, identical or not. Should an identical redeclaration at authoring time be an ERROR instead?
- A5 (assumption) — Diagnostic codes `EXTENSION_TARGET_UNKNOWN`, `EXTENSION_PROPERTY_FORBIDDEN`, `EXTENSION_FIELD_COLLISION`, `EXTENSION_FIELD_REDUNDANT` are proposed names; the plan names none.
- A6 (assumption) — `Concept Extension` joins the metaschema as a reserved Concept (`type:: list`), so the engine's metaschema check must learn it in D2.
- Q1 — A bluepriNNt that still declares `specializes:` under V_0-11-0: ignored as before, or an error? The plan only says "remove from the grammar"; the spec text lists it as removed and states no diagnostic.
- Q2 — Rule 7 on L3: a model whose `parent_spec` is `bands` but whose instance carries `subgenre` (written under `rock-bands` and copied): ignored silently, or the usual unknown-field warning? The spec says upstream validators ignore extension fields "they do not know", which reads as silent.
- Q3 — Which Concept owns the extension field for `concept:: *` or an array `concept::` that mixes local and included Concepts? Not covered; the delta assumes a single named Concept.

## Tasks

- D1 — S: delta spec + meta-spec V_0-11-0 + vocabulary term. Route: inline (delegated writer from the plan orchestrator). Status: PR open, awaiting sign-off.

## Log

- L1 (2026-12-07) — D1, verbatim: "Delta spec + new iNNfo spec version (write-once: new `iNNfo_V_0-10-0_NN.md`, never edit a published one)." V_0-10-0 was published after the plan was written, so the new version is V_0-11-0.
- L2 (2026-12-07) — The proposal lives here, not in `openspec/changes/concept-extension/proposal.md`: `scripts/check-openspec-deltas.mjs` (`ALLOWED_CHANGE_ENTRIES`) allows only `specs/` in an active change.
