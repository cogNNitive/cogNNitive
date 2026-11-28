---
level: 3
parent_spec:
  name: "procedures_V_0-2-1"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-2-0"
title: "Prioritize Experiments Procedure"
---

# NN Procedure

## NN Procedure: Prioritize Experiments
slug:: prioritize-experiments
summary:: Rank all validation experiments based on the criticality and uncertainty of the assumptions they validate.
inputs_required:: [[Active Analysis Model]]
outputs_expected:: [[Prioritized Experiment Backlog]]

It starts when: An analysis model is loaded.

### NN Work: Score Assumption Criticality
slug:: score-assumption-criticality
step_type:: task
next:: [[Rank Experiments by Impact]]
condition:: Procedure starts
input:: [[Active Analysis Model]]
output:: [[Assumption Uncertainty Scores]]
output_status:: verified
tool:: [[AI Agent]]
scope:: internal
Evaluate assumption markers (`importance`, `certainty`, `priority`) to determine which hypotheses pose the greatest existential risk if false.

### NN Work: Rank Experiments by Impact
slug:: rank-experiments-by-impact
step_type:: task
condition:: Assumptions scored
input:: [[Assumption Uncertainty Scores]]
output:: [[Prioritized Experiment Backlog]]
output_status:: verified
tool:: [[AI Agent]]
scope:: internal
Order validation experiments using the experiments-assumptions matrix so high-leverage tests are executed first.

# NN Artifact

## NN Artifact: Active Analysis Model
type:: input
description:: The active level 3 strategic analysis model.

## NN Artifact: Assumption Uncertainty Scores
type:: intermediate
description:: Calculated uncertainty rankings of model assumptions.

## NN Artifact: Prioritized Experiment Backlog
type:: output
description:: Final ordered backlog of validation tests with expected evidence criteria.

# NN Tools

## NN Tools: AI Agent
type:: automated
description:: Cognitive agent computing multi-factor prioritization matrices.

# NN Roles

## NN Roles: Product Strategist
type:: maintainer
description:: Manages the strategic discovery backlog and coordinates experiment execution.
