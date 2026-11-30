---
level: 3
parent_spec:
  name: "procedures_V_0-9-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-2-0"
blueprint_version: "V_0-32-6"
title: "Create a Series"
---

# NN Procedure

## NN Procedure: Create a Series
slug:: create-a-series
short_name:: Create a series
summary:: The wizard that produces `series/<s>/<s>_coNNtent_NN.md` (Kinds, Chrome, Presets, `review_gates`, budgets) and a dry-run test episode.
level:: series
outputs_expected:: @series-document
Covers one series from its identity to a first test episode: its Scene Kinds, its Chrome, its
Presets, its gates and its budgets. It does not cover the frame or the character a series
uses. It starts when Set up the Domain is applied, with the package `neutral` frame and no
character both valid.

### NN Work: Choose the series identity and language
slug:: choose-the-series-identity-and-language
next:: @choose-the-host-character-and-the-frame
step_type:: decision
executor:: human
decision:: the series slug, its title and its `language`
scope:: internal
The chosen language drives the Chrome lookup, the voice check and the whisper model.

### NN Work: Choose the host character and the frame
slug:: choose-the-host-character-and-the-frame
next:: @define-the-scene-kinds
step_type:: decision
executor:: human
decision:: the `character::` host and the `frame::` of the series, or the package defaults
scope:: internal
A scene may later bring a guest character, but the series has one host.

### NN Work: Define the Scene Kinds
slug:: define-the-scene-kinds
next:: @write-the-chrome-for-each-language
step_type:: decision
executor:: human
decision:: one Scene Kind at a time — its role, maximum duration, narration on or off, Chrome slots, presets and direct fields
scope:: internal
Every episode declares a Kind per scene, or the reserved `Libre`.

### NN Work: Write the Chrome for each language
slug:: write-the-chrome-for-each-language
next:: @define-the-presets
step_type:: decision
executor:: human
decision:: the watermark, CTA, bumper and music for every language the series produces in
scope:: internal
A series whose language is `es` needs `es` Chrome. The dry run fails and names the missing
Chrome when it does not exist.

### NN Work: Define the Presets
slug:: define-the-presets
next:: @choose-the-gates-and-the-budgets
step_type:: decision
executor:: human
decision:: the ordered Preset lists for the series, each level's fields, and any scene or video override
scope:: internal
With a host character, never set `voice` or `avatar` in a Preset. Setting either raises
`CHARACTER_OVERRIDDEN`, and the warning is shown before the proposal.

### NN Work: Choose the gates and the budgets
slug:: choose-the-gates-and-the-budgets
next:: @deliver-the-series-proposal
step_type:: decision
executor:: human
decision:: `review_gates` (default `[script, preview]`, `[]` for autopilot) and `budget`/`daily_budget`
scope:: internal
An unset `budget` makes the budget gate always ask. Set it when the series has a spending
envelope.

### NN Work: Deliver the series proposal
slug:: deliver-the-series-proposal
next:: @approve-the-series-proposal
step_type:: task
condition:: outcome == reject
executor:: agent
produces:: one sealed `proposed` changeset written with `writeProposedChangeset` holding the series document and the dry-run test episode document
scope:: internal
One `add_element` covers each Scene Kind, Chrome and Preset, and one `produce_artifact` covers
each created file. Dry-run the changeset. This step never applies it.

### NN Work: Approve the series proposal
slug:: approve-the-series-proposal
next:: [@run-the-dry-run-test-episode, @deliver-the-series-proposal]
step_type:: decision
executor:: human
decision:: approve or reject the proposed changeset in the console (`Series > Config`) or by replying OK
scope:: internal
The apply is performed by the engine. The series and its test episode exist before the dry
run. Record `approve` once the changeset is applied. Record `reject` when it is not: the
proposal goes back to its own preparation and is delivered again, because a series that does
not exist cannot run a dry run.

### NN Work: Run the dry-run test episode
slug:: run-the-dry-run-test-episode
next:: @keep-or-discard-the-test-episode
step_type:: task
condition:: outcome == approve
executor:: agent
produces:: the dry-run report of the test episode
scope:: internal
Run `~/.agents/skills/nn-conntent/scripts/produce.mjs <test-episode-dir> --dry-run` on the test
episode the applied series proposal created. Its path is known only inside the run, so it is
not a run parameter. Validation and the persisted plan only: no synthesis, no render, no
spend, no ledger record. It reports every resolved value with its source trace. It also
reports the library names and the files they resolved to. It names the Chrome and the voice
found for the series language, and the plan estimate. A missing item fails and is named. The
procedure does not complete while the dry run fails.

### NN Work: Keep or discard the test episode
slug:: keep-or-discard-the-test-episode
next:: [@complete-the-series, @discard-the-test-episode]
step_type:: decision
executor:: human
decision:: keep the test episode as the series' first episode, or discard it
scope:: internal
Keeping makes it the first episode and leaves it at `idea` or `draft`, with no spend. Record
`keep`. Discarding removes it through an engine changeset and leaves the series with no
episodes, so the series itself is still unproven: record `discard` and the run goes back to
the series proposal, never forward.

### NN Work: Discard the test episode
slug:: discard-the-test-episode
next:: @deliver-the-series-proposal
condition:: outcome == discard
step_type:: task
executor:: agent
produces:: an engine changeset that removes the test episode, leaving the series with no episodes
scope:: internal
Remove the test episode through `writeProposedChangeset`, and never edit the series folder by
hand. The series now has no episodes, so the proposal is delivered again before it is
approved a second time. A discarded episode is never kept as the first one.

### NN Work: Complete the series
slug:: complete-the-series
step_type:: task
condition:: outcome == keep
executor:: agent
produces:: the finished series, with its kept test episode as the first episode
scope:: internal
The series exists, its test episode was kept, and no step follows this one. Hand the run's
`production-hand-off` to the episode the series kept.

# NN Artifact

## NN Artifact: Series Document
slug:: series-document
