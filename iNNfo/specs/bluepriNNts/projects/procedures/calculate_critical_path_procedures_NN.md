---
level: 3
parent_spec:
  name: "procedures_V_0-9-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-3-0"
title: "Calculate Critical Path Procedure"
---

# NN Procedure

## NN Procedure: Calculate Critical Path
slug:: calculate-critical-path
short_name:: Calculate the critical path
summary:: Traverse task dependency chains, deliverable milestones, and risk impacts to compute the critical path sequence and bottleneck points.
inputs_required:: @active-projects-model
outputs_expected:: @critical-path-analysis

Covers one projects model from its task dependencies to a critical path analysis of the schedule. It does not cover planning the tasks it reads, and it does not cover mitigating the risks it highlights. It starts when a projects model with task dependencies is loaded.

### NN Work: Build Dependency Graph
slug:: build-dependency-graph
step_type:: task
next:: @compute-path-durations
condition:: Procedure starts
input:: @active-projects-model
output:: @project-dependency-graph
output_status:: verified
tool:: @ai-agent
executor:: agent
scope:: internal
Read every `depends_on` and `milestone_ref` reference across the Task and Deliverable elements. Build a directed graph from them that holds no cycle.

### NN Work: Compute Path Durations
slug:: compute-path-durations
step_type:: task
next:: @highlight-critical-risks
condition:: Dependency graph constructed
input:: @project-dependency-graph
output:: @schedule-sequences
output_status:: verified
tool:: @ai-agent
executor:: agent
scope:: internal
Calculate the longest path across each project phase. Identify the zero-slack activities that set the final delivery date.

### NN Work: Highlight Critical Risks
slug:: highlight-critical-risks
step_type:: task
condition:: Schedule sequences calculated
input:: @schedule-sequences
output:: @critical-path-analysis
output_status:: verified
tool:: @ai-agent
executor:: agent
scope:: internal
Cross-reference the critical path tasks with the risks-milestones matrix. Write an executive schedule risk summary that carries a mitigation step for each risk.

# NN Artifact

## NN Artifact: Active Projects Model
slug:: active-projects-model
type:: input
description:: The level 3 projects model containing project phases, tasks, and deliverables.

## NN Artifact: Project Dependency Graph
slug:: project-dependency-graph
type:: intermediate
description:: Resolved topological sequence of project activities.

## NN Artifact: Schedule Sequences
slug:: schedule-sequences
type:: intermediate
description:: Calculated phase durations and slack times.

## NN Artifact: Critical Path Analysis
slug:: critical-path-analysis
type:: output
description:: Final critical path schedule report in Markdown format.

# NN Tools

## NN Tools: AI Agent
slug:: ai-agent
type:: automated
description:: Cognitive agent computing graph topological sorts and schedule slack.

# NN Roles

## NN Roles: Technical Project Lead
slug:: technical-project-lead
type:: maintainer
description:: Oversees project execution and enforces critical path schedule constraints.
