---
level: 3
parent_spec:
  name: "procedures_V_0-9-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-3-0"
blueprint_version: "V_0-32-6"
title: "Configure Cascade Parameters"
---


How a render or delivery parameter is set at the right level of the Universal Parameter
Cascade. The levels run `layer > scene > video > kind > series > domain > blueprint`. Every
field named here is a Field Definition of the coNNtent bluepriNNt, and a field may be set only
on the concepts its `concept::` lists. Each step declares its `executor`: `agent`, `engine` or
`human`, a person deciding or acting in the console section the step names. Engine commands
are relative to the installed `nn-conntent` skill folder (`skills/nn-conntent/` in the
coNNtent bluepriNNt package).

# NN Procedure

## NN Procedure: Configure Cascade Parameters
slug:: configure-cascade-parameters
short_name:: Set a cascade parameter
summary:: Sets one or more cascade parameters at the domain, series or video scope and proves the resolved values with the engine's dry run.
outputs_expected:: @cascade-change
level:: domaiNN, series or episode

Covers one or more cascade parameters from their chosen scope to their resolved values in a
dry run. It does not cover a parameter's own grammar, which its Field Definition states. It
starts when Set up the Domain is applied, and for the series or video scope when the Series
document exists.

### NN Work: Choose the parameter and its scope
slug:: choose-the-parameter-and-its-scope
next:: @locate-the-scope-document
step_type:: decision
executor:: human
decision:: the parameter, its value, and the scope that should own it — domain (every series), series (every episode of one series) or video (one episode)
scope:: internal
The outermost scope true for every episode it covers owns the value. A value repeated in every
episode belongs to the series; a value repeated in every series belongs to the domain.
`daily_budget` is settable only at the domain scope. A Scene Kind contributes only its
`presets`, never a direct parameter.

### NN Work: Locate the scope document
slug:: locate-the-scope-document
next:: @write-the-value-or-the-preset
step_type:: task
executor:: agent
produces:: the target document and element — domain `video-defaults_NN.md` at the domaiNN root (its `Video Defaults` element), series `series/<series>/<series>_coNNtent_NN.md` (its `Series` element), or video `series/<series>/episodes/<episode>/<episode>_coNNtent_NN.md` (its `Video` element)
scope:: internal
When the domain `video-defaults_NN.md` is absent, copy the package `defaults/video-defaults_NN.md`
there unchanged first. Tune the copy, never the package file.

### NN Work: Write the value or the Preset
slug:: write-the-value-or-the-preset
next:: @approve-the-cascade-change
step_type:: task
condition:: outcome == reject
executor:: agent
produces:: a sealed `proposed` changeset written with `writeProposedChangeset` that sets the field on the target element, or adds a `## NN Preset: <name>` element and appends its bare name to that element's `presets::` list
scope:: internal
Use a Preset when one bundle of values applies in more than one place. Set the field directly
when it is one value at one level. A level's explicit fields beat its own Presets, and the last
Preset of a list wins. Lists are additive across levels. A Preset that omits a parameter does
not reset it. Dry-apply the changeset, which is never applied inside this step.

### NN Work: Approve the cascade change
slug:: approve-the-cascade-change
next:: [@check-the-resolved-values, @write-the-value-or-the-preset]
step_type:: decision
executor:: human
decision:: approve or reject the proposed changeset in the console (`Domain > Config` or `Series > Config`) or by replying OK
scope:: internal
Only an applied change takes effect. A changed voice, voice model, speed or emotion is part of
the synthesized-audio cache identity. The next run re-synthesizes the narration it affects.
Record `approve` once the changeset is applied. Record `reject` when it is not: the value goes
back to be written again, because checking resolved values would only read the previous ones.

### NN Work: Check the resolved values
slug:: check-the-resolved-values
step_type:: task
condition:: outcome == approve
executor:: engine
command:: node scripts/produce.mjs series/<series>/episodes/<episode>/<episode>_coNNtent_NN.md --dry-run
scope:: internal
Running it on one affected episode reports every resolved value with its source trace. The new
value therefore appears with the intended scope as its source. A nearer level that still
overrides the value is named there.

# NN Artifact

## NN Artifact: Cascade Change
slug:: cascade-change
