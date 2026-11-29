---
level: 3
parent_spec:
  name: "procedures_V_0-9-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-3-0"
title: "Export Team Directory Procedure"
---

# NN Procedure

## NN Procedure: Export Team Directory
slug:: export-team-directory
short_name:: Export team directory
summary:: Compile all Person, Position, Role, and Skill elements from the active organization model into a human-readable team directory and accountability roster.
inputs_required:: @active-organization-model
outputs_expected:: @team-directory-markdown

Covers the Person, Position, Role and Skill elements of an organization model, compiled into one team directory and accountability roster. It does not cover editing the model it reads. It starts when an organization model is loaded.

### NN Work: Extract Personnel Records
slug:: extract-personnel-records
step_type:: task
next:: @assemble-roster-markdown
condition:: Procedure starts
input:: @active-organization-model
output:: @personnel-records
output_status:: verified
tool:: @ai-agent
executor:: agent
scope:: internal
Read every Person element. Resolve its `position_ref`, the Roles it holds through the matrix, its Skills and its contact and contribution details.

### NN Work: Assemble Roster Markdown
slug:: assemble-roster-markdown
step_type:: task
condition:: Personnel records extracted
input:: @personnel-records
output:: @team-directory-markdown
output_status:: verified
tool:: @ai-agent
executor:: agent
scope:: internal
Format the structured directory with avatar previews, role summaries, compensation categories and skill badges.

# NN Artifact

## NN Artifact: Active Organization Model
slug:: active-organization-model
type:: input
description:: The active level 3 organization model.

## NN Artifact: Personnel Records
slug:: personnel-records
type:: intermediate
description:: Parsed profile information for team members.

## NN Artifact: Team Directory Markdown
slug:: team-directory-markdown
type:: output
description:: Complete team roster in GitHub Flavored Markdown.

# NN Tools

## NN Tools: AI Agent
slug:: ai-agent
type:: automated
description:: Cognitive agent executing markdown compilation.

# NN Roles

## NN Roles: Organization Architect
slug:: organization-architect
type:: maintainer
description:: Maintains the structural accuracy of the enterprise roster.
