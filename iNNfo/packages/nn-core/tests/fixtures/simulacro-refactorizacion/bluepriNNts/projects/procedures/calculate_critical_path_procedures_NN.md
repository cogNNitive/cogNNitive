---
level: 3
parent_spec:
  name: "procedures_V_0-2-1"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-2-0"
title: "Calculate Critical Path Procedure"
---

# NN Procedure

## NN Procedure: Calculate Critical Path
slug:: calculate-critical-path
summary:: Traverse task dependency chains, deliverable milestones, and risk impacts to compute the critical path sequence and bottleneck points.
inputs_required:: [[Active Projects Model]]
outputs_expected:: [[Critical Path Analysis]]

It starts when: A projects model is loaded.

### NN Work: Build Dependency Graph
slug:: build-dependency-graph
step_type:: task
next:: [[Compute Path Durations]]
condition:: Procedure starts
input:: [[Active Projects Model]]
output:: [[Project Dependency Graph]]
output_status:: verified
tool:: [[AI Agent]]
scope:: internal
Parse all `depends_on` and `milestone_ref` references across Task and Deliverable elements to construct a directed acyclic dependency graph.

### NN Work: Compute Path Durations
slug:: compute-path-durations
step_type:: task
next:: [[Highlight Critical Risks]]
condition:: Dependency graph constructed
input:: [[Project Dependency Graph]]
output:: [[Schedule Sequences]]
output_status:: verified
tool:: [[AI Agent]]
scope:: internal
Calculate longest-path sequences across project phases to identify zero-slack activities that govern the final project delivery date.

### NN Work: Highlight Critical Risks
slug:: highlight-critical-risks
step_type:: task
condition:: Schedule sequences calculated
input:: [[Schedule Sequences]]
output:: [[Critical Path Analysis]]
output_status:: verified
tool:: [[AI Agent]]
scope:: internal
Cross-reference critical path tasks with the risks-milestones matrix and output an executive schedule risk summary with mitigation steps.

# NN Artifact

## NN Artifact: Active Projects Model
type:: input
description:: The level 3 projects model containing project phases, tasks, and deliverables.

## NN Artifact: Project Dependency Graph
type:: intermediate
description:: Resolved topological sequence of project activities.

## NN Artifact: Schedule Sequences
type:: intermediate
description:: Calculated phase durations and slack times.

## NN Artifact: Critical Path Analysis
type:: output
description:: Final critical path schedule report in Markdown format.

# NN Tools

## NN Tools: AI Agent
type:: automated
description:: Cognitive agent computing graph topological sorts and schedule slack.

# NN Roles

## NN Roles: Technical Project Lead
type:: maintainer
description:: Oversees project execution and enforces critical path schedule constraints.
