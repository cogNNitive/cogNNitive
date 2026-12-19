---
level: 3
parent_spec:
  name: "procedures_V_0-14-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Design console views"
slots:
  - name: slug
    kind: value
    required: true
    type: string
    label: Slug of the view or sheet
    description: Lowercase words joined by hyphens; it names the file under consoles/.
  - name: goal
    kind: value
    required: true
    type: string
    label: What the person needs to see or do
    description: One sentence on the task the view or sheet serves.
  - name: concept
    kind: value
    required: false
    type: string
    label: Concept a sheet presents
    description: The concept whose units a sheet presents; leave empty for a view.
---

# NN Procedure

## NN Procedure: Design console views
slug:: design-console-views
short_name:: Design a console view
category:: transformation
summary:: Author a custom view or sheet for the domaiNN console, regenerate the console and review the result in it.
tags:: [procedure, console, view, sheet]

Covers one view (a tab) or one sheet (a presentation of one unit) in `consoles/`. Follow the `nn-console` skill for the `registerView` contract and the scaffold command. A run produces one file.

### NN Step: Look for Reuse
slug:: look-for-reuse
step_type:: decision
decision:: Does a shipped view or sheet already serve `{goal}`?
next:: [none → @choose-the-form, covered → @explain-reuse]
tool:: @nn-mcp
executor:: agent

Read the views and sheets the console already ships and those under `consoles/`. Record `covered` when one serves `{goal}` and name it. Record `none` otherwise.

### NN Step: Explain the Reuse
slug:: explain-reuse
step_type:: task
tool:: @nn-mcp
executor:: agent

Tell the person which existing view or sheet serves `{goal}` and how to open it. Close the run without creating a file.

### NN Step: Choose the Form
slug:: choose-the-form
step_type:: decision
decision:: Does `{goal}` need a view or a sheet?
next:: [view → @build-view, sheet → @build-sheet]
max_attempts:: 3
tool:: @console
executor:: human

Record `view` for a tab that lists or summarizes many units. Record `sheet` for the presentation of one unit of `{concept}`.

### NN Step: Build the View
slug:: build-view
step_type:: task
output:: @view-file
next:: @regenerate-console
tool:: @nn-mcp
executor:: agent

Scaffold `consoles/views/{slug}.js` with `export-console.mjs --new-view`. Fill it in following the `registerView` contract of the `nn-console` skill. Keep it to `{goal}`. Record the file as `@view-file`.

### NN Step: Build the Sheet
slug:: build-sheet
step_type:: task
output:: @sheet-file
next:: @regenerate-console
tool:: @nn-mcp
executor:: agent

Scaffold `consoles/sheets/{slug}.js` with `export-console.mjs --new-sheet` for `{concept}`. Fill it in following the contract of the `nn-console` skill. Keep it to `{goal}`. Record the file as `@sheet-file`.

### NN Step: Regenerate the Console
slug:: regenerate-console
step_type:: task
output:: @console-html
next:: @review-in-console
tool:: @nn-mcp
executor:: agent

Call `regenerate_console`. Fix any error it reports in the file you built and call it again. Record the console file as `@console-html`.

### NN Step: Review in the Console
slug:: review-in-console
step_type:: decision
decision:: Does the view or sheet do what `{goal}` asks?
next:: [approve → @hand-over, revise → @choose-the-form]
max_attempts:: 4
tool:: @console
executor:: human

Open `@console-html` and use the view or sheet. Record `approve` when it serves `{goal}`, or `revise` and name what to change.

### NN Step: Hand Over
slug:: hand-over
step_type:: task
tool:: @nn-mcp
executor:: agent

Tell the person where the file lives under `consoles/` and how to open it in the console. Close the run.

# NN Tools

## NN Tools: Console
slug:: console
The domaiNN console where a person chooses a form and reviews the result.

## NN Tools: nn-mcp
slug:: nn-mcp
The cogNNitive MCP server providing `regenerate_console`.

# NN Artifact

## NN Artifact: View File
slug:: view-file
kind:: file
at:: consoles/views/{slug}.js
The custom console view.

## NN Artifact: Sheet File
slug:: sheet-file
kind:: file
at:: consoles/sheets/{slug}.js
The custom console sheet.

## NN Artifact: Console
slug:: console-html
kind:: file
at:: domaiNN_console.html
The regenerated domaiNN console.
