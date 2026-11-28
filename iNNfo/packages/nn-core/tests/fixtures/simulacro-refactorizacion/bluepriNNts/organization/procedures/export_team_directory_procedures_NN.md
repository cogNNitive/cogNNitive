---
level: 3
parent_spec:
  name: "procedures_V_0-2-1"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-2-0"
title: "Export Team Directory Procedure"
---

# NN Procedure

## NN Procedure: Export Team Directory
slug:: export-team-directory
summary:: Compile all Person, Position, Role, and Skill elements from the active organization model into a human-readable team directory and accountability roster.
inputs_required:: [[Active Organization Model]]
outputs_expected:: [[Team Directory Markdown]]

It starts when: An organization model is loaded.

### NN Work: Extract Personnel Records
slug:: extract-personnel-records
step_type:: task
next:: [[Assemble Roster Markdown]]
condition:: Procedure starts
input:: [[Active Organization Model]]
output:: [[Personnel Records]]
output_status:: verified
tool:: [[AI Agent]]
scope:: internal
Iterate through all Person elements, resolving their `position_ref`, assumed Roles via the matrix, associated Skills, and direct contact/contribution details.

### NN Work: Assemble Roster Markdown
slug:: assemble-roster-markdown
step_type:: task
condition:: Personnel records extracted
input:: [[Personnel Records]]
output:: [[Team Directory Markdown]]
output_status:: verified
tool:: [[AI Agent]]
scope:: internal
Format the structured directory containing avatar previews, role summaries, compensation categories, and skill badges.

# NN Artifact

## NN Artifact: Active Organization Model
type:: input
description:: The active level 3 organization model.

## NN Artifact: Personnel Records
type:: intermediate
description:: Parsed profile information for team members.

## NN Artifact: Team Directory Markdown
type:: output
description:: Complete team roster in GitHub Flavored Markdown.

# NN Tools

## NN Tools: AI Agent
type:: automated
description:: Cognitive agent executing markdown compilation.

# NN Roles

## NN Roles: Organization Architect
type:: maintainer
description:: Maintains the structural accuracy of the enterprise roster.
