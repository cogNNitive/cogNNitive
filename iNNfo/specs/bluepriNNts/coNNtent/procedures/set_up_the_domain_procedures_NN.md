---
level: 3
parent_spec:
  name: "procedures_V_0-9-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
blueprint_version: "V_0-32-6"
title: "Set up the Domain"
---

# NN Procedure

## NN Procedure: Set up the Domain
slug:: set-up-the-domain
short_name:: Set up the domaiNN
summary:: The wizard that adopts the bluepriNNt on a domaiNN: layout check, defaults, catalog, voices, whisper, library and the managed gitignore block.
level:: domaiNN
outputs_expected:: @domain-setup-changeset
Covers the adoption of the coNNtent bluepriNNt on one domaiNN: the layout check, the defaults
and the catalog. It also covers the voices, whisper, the library and the managed gitignore
block. It does not cover any series, frame or character the domaiNN later holds. It starts
when a folder will hold the domaiNN, the bluepriNNt is installed and Node.js is available. The
folder carries no legacy layout and no applied setup.

### NN Work: Confirm the domaiNN root
slug:: confirm-the-domainn-root
next:: @adopt-the-blueprint-defaults
step_type:: task
executor:: agent
produces:: a folder-contract report: the confirmation, or one `legacy-layout` message per detected path
scope:: internal
Run the folder-contract check on the chosen root. Any legacy path stops setup. That covers
`series/<s>/assets/<slug>/`, a root or series `sounds/`, `components/`, `frames/`,
`video-guard.json` and the old `video-ledger.jsonl`. Report every finding and name the new
location each message gives. Propose a new folder instead of adapting the old one.

### NN Work: Adopt the blueprint defaults
slug:: adopt-the-blueprint-defaults
next:: @choose-the-domainn-defaults
step_type:: task
executor:: agent
produces:: the package `defaults/video-defaults_coNNtent_NN.md` read as the baseline; no domain file is written in this step
scope:: internal
Read the package document as the baseline. Do not create a domain Video Defaults here: the
package document is the `blueprint` level of the cascade and already applies, so a fresh
domain needs no copy. Never copy a model document into the domaiNN either: a file written
outside a changeset is `MODEL_WITHOUT_RECORD` and its elements carry no lineage. A domain MAY
still hold its own `video-defaults_coNNtent_NN.md` (or a legacy `video-defaults_NN.md`); leave
an existing one untouched and offer its values as the defaults. The baseline carries no
`language` and no `budget`, so both are asked for.

### NN Work: Choose the domaiNN defaults
slug:: choose-the-domainn-defaults
next:: @check-the-provider-credentials
step_type:: decision
executor:: human
decision:: the `language`, `budget`, `daily_budget`, `review_gates`, models and `output_formats` of the domaiNN, answered one at a time
scope:: internal
For each item, the default the current domaiNN state implies is offered, one item at a time.
The answer is awaited before the next question. An existing `video-defaults_coNNtent_NN.md` (or
a legacy `video-defaults_NN.md`) that sets `language: es` makes `es` the offered default. The
answers reach the domaiNN through a recorded change: the field on the document that owns it
(a created Series or Video), or the console's `Domain > Config` edit when a domain override is
created. No answer is written by copying or editing a file outside a changeset.

### NN Work: Check the provider credentials
slug:: check-the-provider-credentials
next:: @review-the-catalog-and-its-prices
step_type:: task
executor:: engine
command:: ~/.agents/skills/nn-conntent/scripts/ensure-hyperframes.mjs --check
scope:: internal
Running it verifies the pinned HyperFrames CLI and GSAP and reports the provider keys the
bluepriNNt declares. A missing key is named. Nothing is installed and nothing is spent.

### NN Work: Review the catalog and its prices
slug:: review-the-catalog-and-its-prices
next:: @register-a-voice-per-language
step_type:: task
executor:: agent
produces:: a catalog summary with every model, voice and price the domaiNN may use, each price with its source and date
scope:: internal
Read the merged catalog, `model-catalog_coNNtent_NN.md` over the package catalog. A model
requested and missing from the catalog is proposed as a `Model` element. A price is never
invented.

### NN Work: Register a voice per language
slug:: register-a-voice-per-language
next:: @clone-the-chosen-voices
step_type:: decision
executor:: human
decision:: the voice for each language the domaiNN will produce in — clone a sample, or pick an existing Voice whose `language` matches
scope:: internal
Each chosen language needs at least one voice. A Voice whose `language` differs from the slot
is refused, and another is asked for. The wizard reaches the proposal only when every chosen
language has a voice, or when a recorded choice defers the language.

### NN Work: Clone the chosen voices
slug:: clone-the-chosen-voices
next:: @check-whispercpp
step_type:: task
executor:: agent
produces:: one catalog Voice per voice the person chose to clone
scope:: internal
Run `~/.agents/skills/nn-conntent/scripts/voice-clone.mjs <name> <sample-audio> --language <code>`
once per voice chosen for cloning. Pass that voice's name, its sample and its language. The
name, the sample and the language come from Register a voice per language, so they are never
run parameters. Each clone writes a catalog Voice carrying its `language`. A re-clone of an
existing name needs the explicit force flag, which is never assumed. The script refuses a name
or a sample already cloned and ledgers every attempt, so a repeated call never pays twice.

### NN Work: Check whisper.cpp
slug:: check-whispercpp
next:: @decide-on-the-whisper-install
step_type:: task
executor:: engine
command:: ~/.agents/skills/nn-conntent/scripts/ensure-hyperframes.mjs --check
scope:: internal
Running it reports whisper as present or missing; whisper is an optional prerequisite. When
whisper is missing and the chosen `captions` is not `off`, the install offer is raised before
the proposal.

### NN Work: Decide on the whisper install
slug:: decide-on-the-whisper-install
next:: @create-the-library-skeleton
step_type:: decision
executor:: human
decision:: accept the consent-gated whisper.cpp installation, or decline and keep the warning that a run with captions on will stop
scope:: internal
One prompt lists what will be installed and the approximate download size. Nothing installs
silently, and `produce` never installs as a side effect. Declining leaves setup valid, and
`captions:: off` remains a valid choice.

### NN Work: Create the library skeleton
slug:: create-the-library-skeleton
next:: @summarise-and-deliver-the-setup-proposal
step_type:: task
executor:: agent
produces:: `library/` with its six kind folders (`music/`, `sounds/`, `frames/`, `components/`, `characters/`, `media/`) and the managed `.gitignore` block
scope:: internal
Append the managed block: `.cognnitive/cache/`, `.cognnitive/video/`, `hyperframes/` and the
animatic. Verify that `library/` is not ignored.

### NN Work: Summarise and deliver the setup proposal
slug:: summarise-and-deliver-the-setup-proposal
next:: @approve-the-setup-proposal
step_type:: task
executor:: agent
produces:: a sealed `proposed` changeset written with `writeProposedChangeset`, plus its dry-apply result
scope:: internal
Summarise every decision before proposing. The changeset carries `add_model` for
`domaiNN_NN.md` when the folder has none, and one `add_element` per catalog Voice. It carries
no Video Defaults change: the package baseline already applies, and a domain override is
created later by a recorded change (see Choose the domaiNN defaults). One `produce_artifact`
record holds the sha256 of every file the wizard created. Dry-apply it against the workspace.
It must pass before a person is asked to approve. It is never applied inside this step.

### NN Work: Approve the setup proposal
slug:: approve-the-setup-proposal
step_type:: decision
executor:: human
decision:: approve or reject the proposed changeset in the console (`Domain > Config`) or by replying OK
scope:: internal
The apply is performed by the engine, which regenerates the console. Only an applied change
makes the new defaults, voices and references take effect. A library item that no applied
change references is not used for rendering.

# NN Artifact

## NN Artifact: Domain Setup Changeset
slug:: domain-setup-changeset
