---
level: 3
parent_spec:
  name: "procedures_V_0-9-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-3-0"
title: "Using the Analysis Blueprint"
---

# NN Procedure

## NN Procedure: Using the Analysis Blueprint
slug:: using-the-analysis-blueprint
short_name:: Build an analysis model
summary:: Getting started with the Analysis blueprint: create an Analysis model, declare its assumptions, risks, keys and suggestions, then validate coherence and prioritise the experiments worth running.
inputs_required:: @analysis-model
outputs_expected:: @validated-analysis

Covers one analysis model from an empty blueprint to a ranked experiment backlog. It does not cover running the experiments it prioritises. It starts when the assumptions and risks behind a model need stress-testing.

### NN Work: Create the Analysis
slug:: create-the-analysis
step_type:: task
next:: @declare-assumptions-and-risks
condition:: No analysis model exists yet
input:: @analysis-model
output:: @analysis-model
tool:: @console
executor:: human
scope:: internal
Add an `Analysis` element. Populate the `Assumptions`, `Risks`, `Keys` and `Suggestions` elements that the index declares.

### NN Work: Declare Assumptions and Risks
slug:: declare-assumptions-and-risks
step_type:: task
next:: @validate-coherence
condition:: Assumptions and risks are captured
input:: @analysis-model
output:: @assumptions-risk-map
tool:: @ai-agent
executor:: agent
scope:: internal
Map every assumption to the risks that would break it in the assumptions-risks matrix.

### NN Work: Validate Coherence
slug:: validate-coherence
step_type:: task
next:: @run-the-coherence-audit
condition:: Assumptions risk map complete
input:: @assumptions-risk-map
output:: @validated-analysis
tool:: @ai-agent
executor:: agent
scope:: internal
Fill the validation coherence checks so every high-impact risk carries a mitigation or an experiment.

### NN Work: Run the Coherence Audit
slug:: run-the-coherence-audit
step_type:: task
next:: @prioritize-experiments
condition:: Coherence checks present
input:: @validated-analysis
output:: @strategic-coherence-audit
tool:: @ai-agent
executor:: agent
scope:: internal
Start the `run-coherence-audit` procedure, which surfaces the orphaned risks and the unverified assumptions.

### NN Work: Prioritize Experiments
slug:: prioritize-experiments
step_type:: task
condition:: Strategic coherence audit produced
input:: @strategic-coherence-audit
output:: @prioritized-experiments
tool:: @ai-agent
executor:: agent
scope:: internal
Start the `prioritize-experiments` procedure, which ranks the experiments by impact and uncertainty.

# NN Artifact

## NN Artifact: Analysis Model
slug:: analysis-model
type:: input
description:: The active level 3 model built on the Analysis blueprint.

## NN Artifact: Assumptions Risk Map
slug:: assumptions-risk-map
type:: intermediate
description:: Evaluated matrix intersections of risks threatening core assumptions.

## NN Artifact: Validated Analysis
slug:: validated-analysis
type:: intermediate
description:: Analysis whose high-impact risks each carry a mitigation or experiment.

## NN Artifact: Strategic Coherence Audit
slug:: strategic-coherence-audit
type:: intermediate
description:: Audit report of orphaned risks and unverified assumptions.

## NN Artifact: Prioritized Experiments
slug:: prioritized-experiments
type:: output
description:: Experiments ranked by impact and uncertainty.

# NN Tools

## NN Tools: Console
slug:: console
type:: manual
description:: The cogNNitive console used to author and inspect the model.

## NN Tools: AI Agent
slug:: ai-agent
type:: automated
description:: Cognitive agent verifying matrix completeness and drafting the audit.

# NN Roles

## NN Roles: Analysis Author
slug:: analysis-author
type:: author
description:: Owns the analysis model and signs off on its validation roadmap.
