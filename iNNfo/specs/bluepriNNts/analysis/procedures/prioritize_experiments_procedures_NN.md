---
level: 3
parent_spec:
  name: "procedures_V_0-9-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-3-0"
title: "Prioritize Experiments Procedure"
---

# NN Procedure

## NN Procedure: Prioritize Experiments
slug:: prioritize-experiments
short_name:: Prioritize experiments
summary:: Rank all validation experiments based on the criticality and uncertainty of the assumptions they validate.
inputs_required:: @active-analysis-model
outputs_expected:: @prioritized-experiment-backlog

Ranks every validation experiment of an analysis model by the criticality and uncertainty of the assumption it tests. It does not cover running an experiment or recording its evidence. It starts when an analysis model with declared assumptions is loaded.

### NN Work: Score Assumption Criticality
slug:: score-assumption-criticality
step_type:: task
next:: @rank-experiments-by-impact
condition:: Procedure starts
input:: @active-analysis-model
output:: @assumption-uncertainty-scores
output_status:: verified
tool:: @ai-agent
executor:: agent
scope:: internal
Read the `importance`, `certainty` and `priority` markers on every assumption. Score each hypothesis by the existential risk its failure would pose to the model.

### NN Work: Rank Experiments by Impact
slug:: rank-experiments-by-impact
step_type:: task
condition:: Assumptions scored
input:: @assumption-uncertainty-scores
output:: @prioritized-experiment-backlog
output_status:: verified
tool:: @ai-agent
executor:: agent
scope:: internal
Read the experiments-assumptions matrix that links each experiment to the assumption it tests. Order the experiments so the highest-leverage test runs first.

# NN Artifact

## NN Artifact: Active Analysis Model
slug:: active-analysis-model
type:: input
description:: The active level 3 strategic analysis model.

## NN Artifact: Assumption Uncertainty Scores
slug:: assumption-uncertainty-scores
type:: intermediate
description:: Calculated uncertainty rankings of model assumptions.

## NN Artifact: Prioritized Experiment Backlog
slug:: prioritized-experiment-backlog
type:: output
description:: Final ordered backlog of validation tests with expected evidence criteria.

# NN Tools

## NN Tools: AI Agent
slug:: ai-agent
type:: automated
description:: Cognitive agent computing multi-factor prioritization matrices.

# NN Roles

## NN Roles: Product Strategist
slug:: product-strategist
type:: maintainer
description:: Manages the strategic discovery backlog and coordinates experiment execution.
