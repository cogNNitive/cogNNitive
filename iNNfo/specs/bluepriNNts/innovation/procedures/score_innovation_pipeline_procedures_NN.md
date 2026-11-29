---
level: 3
parent_spec:
  name: "procedures_V_0-9-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-3-0"
title: "Score Innovation Pipeline Procedure"
---

# NN Procedure

## NN Procedure: Score Innovation Pipeline
slug:: score-innovation-pipeline
short_name:: Score innovation pipeline
summary:: Evaluate all declared Opportunities and Initiatives across the innovation program to score feasibility, strategic impact, and lifecycle gate readiness.
inputs_required:: @active-innovation-model
outputs_expected:: @innovation-portfolio-scoring-report

Covers every declared Opportunity and Initiative of an innovation program, up to the portfolio scoring report. It does not cover funding the initiatives it ranks. It starts when an innovation model is loaded.

### NN Work: Triage Opportunity Pipeline
slug:: triage-opportunity-pipeline
step_type:: task
next:: @score-active-initiatives
condition:: Procedure starts
input:: @active-innovation-model
output:: @prioritized-opportunities
output_status:: verified
tool:: @ai-agent
executor:: agent
scope:: internal
Read each opportunity's status, its proposer link and its target market. Rank the incoming ideas by strategic alignment and urgency.

### NN Work: Score Active Initiatives
slug:: score-active-initiatives
step_type:: task
next:: @generate-portfolio-report
condition:: Opportunities triaged
input:: @prioritized-opportunities
output:: @initiative-health-scores
output_status:: verified
tool:: @ai-agent
executor:: agent
scope:: internal
Assess the budget, the milestones, the learnings and the Persevere, Pivot or Stop decision of every active initiative.

### NN Work: Generate Portfolio Report
slug:: generate-portfolio-report
step_type:: task
condition:: Initiatives scored
input:: @initiative-health-scores
output:: @innovation-portfolio-scoring-report
output_status:: verified
tool:: @ai-agent
executor:: agent
scope:: internal
Format the innovation pipeline funnel, the stage-gate progression and the resource allocation recommendations into an executive briefing.

# NN Artifact

## NN Artifact: Active Innovation Model
slug:: active-innovation-model
type:: input
description:: The active level 3 innovation model.

## NN Artifact: Prioritized Opportunities
slug:: prioritized-opportunities
type:: intermediate
description:: Evaluated funnel ranking of innovation opportunities.

## NN Artifact: Initiative Health Scores
slug:: initiative-health-scores
type:: intermediate
description:: Scoring of initiative progress and strategic milestones.

## NN Artifact: Innovation Portfolio Scoring Report
slug:: innovation-portfolio-scoring-report
type:: output
description:: Final portfolio evaluation report in GitHub Flavored Markdown.

# NN Tools

## NN Tools: AI Agent
slug:: ai-agent
type:: automated
description:: Cognitive agent computing stage-gate portfolio scores.

# NN Roles

## NN Roles: Innovation Program Director
slug:: innovation-program-director
type:: maintainer
description:: Directs the innovation strategy and allocates portfolio funding.
