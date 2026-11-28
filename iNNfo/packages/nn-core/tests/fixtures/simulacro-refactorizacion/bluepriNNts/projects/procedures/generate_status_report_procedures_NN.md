---
level: 3
parent_spec:
  name: "procedures_V_0-2-1"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-2-0"
title: "Generate Project Status Report Procedure"
---

# NN Procedure

## NN Procedure: Generate Project Status Report
slug:: generate-project-status-report
summary:: Synthesize milestone completion, active deliverable progress, open risks, and task assignments into an executive project health report.
inputs_required:: [[Active Projects Model]]
outputs_expected:: [[Project Status Report]]

It starts when: A projects model is loaded.

### NN Work: Aggregate Milestone Progress
slug:: aggregate-milestone-progress
step_type:: task
next:: [[Compile Health Dashboard]]
condition:: Procedure starts
input:: [[Active Projects Model]]
output:: [[Milestone Status Metrics]]
output_status:: verified
tool:: [[AI Agent]]
scope:: internal
Evaluate milestone completion markers (`completion`, `health`) and measure deliverable status against target schedule dates.

### NN Work: Compile Health Dashboard
slug:: compile-health-dashboard
step_type:: task
condition:: Milestone metrics compiled
input:: [[Milestone Status Metrics]]
output:: [[Project Status Report]]
output_status:: verified
tool:: [[AI Agent]]
scope:: internal
Format the milestone progress, open blockers, upcoming deadlines, and risk mitigation status into a structured Markdown executive briefing.

# NN Artifact

## NN Artifact: Active Projects Model
type:: input
description:: The active level 3 projects model.

## NN Artifact: Milestone Status Metrics
type:: intermediate
description:: Quantitative summary of completed vs pending milestones.

## NN Artifact: Project Status Report
type:: output
description:: Final status briefing document in GitHub Flavored Markdown.

# NN Tools

## NN Tools: AI Agent
type:: automated
description:: Cognitive agent generating structured project analytics.

# NN Roles

## NN Roles: Delivery Lead
type:: reviewer
description:: Signs off on project status briefings and communicates milestone progress.
