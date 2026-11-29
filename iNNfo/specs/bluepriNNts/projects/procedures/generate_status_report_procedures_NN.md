---
level: 3
parent_spec:
  name: "procedures_V_0-9-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-3-0"
title: "Generate Project Status Report Procedure"
---

# NN Procedure

## NN Procedure: Generate Project Status Report
slug:: generate-project-status-report
short_name:: Generate a status report
summary:: Synthesize milestone completion, active deliverable progress, open risks, and task assignments into an executive project health report.
inputs_required:: @active-projects-model
outputs_expected:: @project-status-report

Covers one projects model from its milestone markers to an executive health briefing. It does not cover collecting the milestones it reads, and it does not cover acting on the risks the report names. It starts when a projects model with milestone and deliverable elements is loaded.

### NN Work: Aggregate Milestone Progress
slug:: aggregate-milestone-progress
step_type:: task
next:: @compile-health-dashboard
condition:: Procedure starts
input:: @active-projects-model
output:: @milestone-status-metrics
output_status:: verified
tool:: @ai-agent
executor:: agent
scope:: internal
Evaluate the milestone `completion` and `health` markers. Measure each deliverable against its target schedule date.

### NN Work: Compile Health Dashboard
slug:: compile-health-dashboard
step_type:: task
condition:: Milestone metrics compiled
input:: @milestone-status-metrics
output:: @project-status-report
output_status:: verified
tool:: @ai-agent
executor:: agent
scope:: internal
Format milestone progress, open blockers, upcoming deadlines and risk mitigation status into one executive briefing.

# NN Artifact

## NN Artifact: Active Projects Model
slug:: active-projects-model
type:: input
description:: The active level 3 projects model.

## NN Artifact: Milestone Status Metrics
slug:: milestone-status-metrics
type:: intermediate
description:: Quantitative summary of completed vs pending milestones.

## NN Artifact: Project Status Report
slug:: project-status-report
type:: output
description:: Final status briefing document in GitHub Flavored Markdown.

# NN Tools

## NN Tools: AI Agent
slug:: ai-agent
type:: automated
description:: Cognitive agent generating structured project analytics.

# NN Roles

## NN Roles: Delivery Lead
slug:: delivery-lead
type:: reviewer
description:: Signs off on project status briefings and communicates milestone progress.
