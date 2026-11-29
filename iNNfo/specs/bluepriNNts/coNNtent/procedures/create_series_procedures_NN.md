---
level: 3
parent_spec:
  name: "procedures_V_0-9-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-2-0"
blueprint_version: "V_0-32-6"
title: "Create a Series"
---


The field-level authoring guide for a coNNtent Series document. The `Create a Series`
wizard in `usage_procedures_NN.md` decides what the series is. This procedure states how each
decision is written, so the document validates against the coNNtent bluepriNNt. Every field it
names is a Field Definition of the bluepriNNt, and a field the bluepriNNt does not define is
never written. Each step declares its `executor`: `agent`, `engine` or `human`, a person
deciding or acting in the console section the step names. Engine commands are relative to the
installed `nn-conntent` skill folder (`skills/nn-conntent/` in the coNNtent bluepriNNt
package).

# NN Procedure

## NN Procedure: Author a Series
slug:: author-a-series
short_name:: Author a series
summary:: Produces the Series anchor `series/<s>/<s>_coNNtent_NN.md` with its premise, its folders, its Scene Kinds, its Chrome per language and its Presets, proven by the engine's pre-compile guard on a test episode.
outputs_expected:: @series-document
level:: series

Covers the Series document from its premise to its proof: the anchor file with its Scene Kinds,
its Chrome per language and its Presets. It does not cover the episodes themselves or what
their scenes contain. It starts when Set up the Domain is applied and the series slug is new in
the domaiNN.

### NN Work: State the premise
slug:: state-the-premise
next:: @create-the-series-folders
step_type:: decision
executor:: human
decision:: the series slug, its `title`, its `language`, and its premise in two or three sentences (subject, audience, tone)
scope:: internal
The premise is prose in the Series element body and guides every episode an agent drafts.
The slug is kebab-case and unique in the domaiNN, and it names the folder and the anchor file.

### NN Work: Create the series folders
slug:: create-the-series-folders
next:: @write-the-series-element
step_type:: task
executor:: agent
produces:: `series/<s>/` holding `episodes/` (one folder per episode, `series/<s>/episodes/<slug>/`) and `library/` (shared series media such as the bumper, the music bed and logos, under `library/<kind>/`)
scope:: internal
Episodes never live under `series/<s>/assets/`, a legacy layout the folder-contract check
rejects. Chrome media resolve as logical names under `series/<s>/library/media/`.

### NN Work: Write the Series element
slug:: write-the-series-element
next:: @declare-the-scene-kinds
step_type:: task
executor:: agent
produces:: the anchor `series/<s>/<s>_coNNtent_NN.md` with frontmatter `level: 3`, `scope: true` and `title`, and one `## NN Series: <title>` element carrying `slug::`, `title::`, `language::` and any series-level cascade field (`character`, `frame`, `presets`, `voice`, `budget`, `output_formats`, `review_gates`, `captions`)
scope:: internal
The engine recognises the anchor by `scope: true`, never by file name, and a series folder
holds at most one. Legacy names (`series_NN.md`, `<s>_scope_NN.md`) anchor nothing. With a
host character, `character::` is set here and `voice` and `avatar` stay out of every Preset.

### NN Work: Declare the Scene Kinds
slug:: declare-the-scene-kinds
next:: @write-the-chrome-for-each-language
step_type:: task
executor:: agent
produces:: one `## NN Scene Kind: <name>` element per kind, each with `slug::`, `role::`, `narration::` (`on` or `off`), `max_duration::`, `fixed::`, `chrome::` and `presets::`
scope:: internal
The grammar of a kind runs field by field. `fixed` is `none`, `first`, `last` or `after:<kind>`,
meaning after the first scene of that kind. When `fixed` is not `none`, `asset::` is required.
It is the media the engine inserts, and the episode never declares that scene. `chrome` lists
any of `watermark`, `cta`, `bumper` and `music`. `presets` is the kind's only cascade
contribution, and a kind carries no other cascade parameter. With `narration:: on` the
narration sets the scene length. With `narration:: off` the body must be empty, and the scene
takes its length from its media or animation. Declare every kind the series uses: an episode
never invents one. The reserved `Libre` takes no chrome, so no watermark, and is the only
escape hatch.

### NN Work: Write the Chrome for each language
slug:: write-the-chrome-for-each-language
next:: @define-the-series-presets
step_type:: task
executor:: agent
produces:: one `## NN Chrome: <language>` element per language the series publishes in, each with `slug::`, `language::` and the `watermark::`, `cta::`, `bumper::` and `music::` items the kinds list
scope:: internal
A kind may list a chrome item the Chrome element for the resolved language does not declare.
The run then fails before spend and names the item and the language.

### NN Work: Define the series Presets
slug:: define-the-series-presets
next:: @validate-with-the-pre-compile-guard
step_type:: task
executor:: agent
produces:: zero or more `## NN Preset: <name>` elements after the Series section, each carrying only fields whose `concept::` lists `Preset` (for example `voice_model`, `transition`, `frame`, `fit`, `components`, `sounds`, `background_audio`)
scope:: internal
A Preset has no fields of its own. It may nest `### NN Layer:` elements that every scene using
it inherits. A scene layer with the same slug replaces the inherited one. Reference a Preset by
bare name in an ordered list, as in `presets:: [Studio Warm]`. The last Preset of a list wins,
and an element's explicit fields beat its own Presets.

### NN Work: Validate with the pre-compile guard
slug:: validate-with-the-pre-compile-guard
next:: @fix-the-reported-findings
step_type:: task
executor:: engine
command:: node scripts/produce.mjs series/<s>/episodes/<test-episode>/<test-episode>_coNNtent_NN.md --dry-run
scope:: internal
Running it resolves the cascade, checks every kind, Chrome and Preset the test episode uses,
and reports the plan estimate. The pre-compile guard is the series validator. No synthesis,
render, spend or ledger record happens. Preflight does not validate a series grammar, so a
green preflight is not proof.

### NN Work: Fix the reported findings
slug:: fix-the-reported-findings
step_type:: decision
executor:: human
decision:: accept the series once the dry run passes, or change the kind, Chrome or Preset each finding names and run the dry run again
scope:: internal
Change the kind, Chrome or Preset a finding names, then run the dry run again. The procedure
does not complete while the dry run fails. Accepted changes reach the domaiNN through a sealed
`proposed` changeset approved by a person, as in the `Create a Series` wizard.

# NN Artifact

## NN Artifact: Series Document
slug:: series-document
