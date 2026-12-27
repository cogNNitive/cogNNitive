---
level: 3
parent_spec:
  name: "procedures_V_0-14-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Design an artifact template"
slots:
  - name: template_name
    kind: value
    required: true
    type: string
    label: Name of the template
    description: Lowercase words joined by hyphens. It becomes the element slug and the stem of the template file.
  - name: target_concept
    kind: value
    required: true
    type: string
    label: Concept the template renders
    description: The name of the Concept whose element is the only root of the render.
  - name: format
    kind: value
    required: true
    default: md
    type: select
    options: [md, html, txt]
    label: Format of the document
    description: The format of the file the template renders.
  - name: model
    kind: value
    required: true
    type: string
    label: Model that holds the Template element
    description: The id of a model that follows the artifacts bluepriNNt.
  - name: sample_instance
    kind: address
    required: true
    type: string
    label: Instance to prove the template with
    description: Address (model@element) of a unit of the target Concept that already holds data.
---

# NN Procedure

## NN Procedure: Design an artifact template
slug:: design-an-artifact-template
short_name:: Design an artifact template
category:: transformation
summary:: Write a template file for one Concept, declare it as a Template element, choose its required fields and prove it by rendering a real instance.
tags:: [procedure, artifacts, template, render]

Covers one template from its first draft to a render a person approved. A template file is write-once: a change after the approval is a new version file and a move of `file::`, never an edit. It does not cover publishing a render, which `publish_render` does.

### NN Step: Inspect the Concept
slug:: inspect-the-concept
step_type:: task
output:: @concept-brief
next:: @draft-the-template-file
tool:: @nn-mcp
executor:: agent

Read `{target_concept}` through `get_blueprint`. List its fields with their types, its reference fields and its collections. Note the fields that a reader of the document needs. Record the list as `@concept-brief`.

### NN Step: Draft the Template File
slug:: draft-the-template-file
step_type:: task
input:: @concept-brief
output:: @template-file
next:: @declare-the-template
max_attempts:: 4
tool:: @nn-mcp
executor:: agent

Write the template file for `{target_concept}` in the format `{format}`. Use `{{field}}` for a field, `{{ref_field.alias}}` for a field of a referenced element and `{{#collection}}` for a collection. Reference only fields in `@concept-brief`. Record the file as `@template-file`.

### NN Step: Declare the Template
slug:: declare-the-template
step_type:: task
input:: @template-file
output:: @template-element
next:: @choose-required-fields
tool:: @nn-mcp
executor:: agent

Call `propose_changeset` with an `add_element` of a `Template` named `{template_name}` in `{model}`, with `file`, `target_concept` and `template_version` set. Call `apply_change` on it. Record the element as `@template-element`.

### NN Step: Choose the Required Fields
slug:: choose-required-fields
step_type:: task
input:: @template-element
output:: @template-element
fills:: @template-element.required
next:: @prove-the-template
tool:: @console
executor:: human

List the fields of `{target_concept}` that must hold a value for the document to make sense, as an inline list. Finish the step in the console.

### NN Step: Prove the Template
slug:: prove-the-template
step_type:: task
call:: generate-document-from-template
input:: @template-element
next:: @review-the-template
tool:: @nn-mcp
executor:: agent

Start a run of `generate-document-from-template` with `@template-element` as the template and `{sample_instance}` as the instance. Use this step as caller.

### NN Step: Review the Template
slug:: review-the-template
step_type:: decision
decision:: Does the rendered document say what its reader needs?
next:: [approve → @confirm-the-template, revise → @draft-the-template-file]
max_attempts:: 4
tool:: @console
executor:: human

Open the render of `{sample_instance}`. Record `approve` when it reads well and every field resolves, or `revise` and name what is wrong.

### NN Step: Confirm the Template
slug:: confirm-the-template
step_type:: task
tool:: @nn-mcp
executor:: agent

Run `validate_knowledge` on `{model}` and call `regenerate_console`. Tell the person where the template file lives and that a later change needs a new version file. Close the run.

# NN Tools

## NN Tools: Console
slug:: console
The domaiNN console where a person chooses required fields and reviews the render.

## NN Tools: nn-mcp
slug:: nn-mcp
The cogNNitive MCP server providing `get_blueprint`, `propose_changeset`, `apply_change`, `validate_knowledge` and `regenerate_console`.

# NN Artifact

## NN Artifact: Concept Brief
slug:: concept-brief
kind:: file
at:: runs/{run}/outputs/concept-brief/brief.md
The fields, references and collections of the target Concept.

## NN Artifact: Template File
slug:: template-file
kind:: file
at:: templates/{template_name}_V_0-1-0.{format}
The template file, write-once.

## NN Artifact: Template Element
slug:: template-element
kind:: element
at:: {model}@{template_name}
The Template element that declares the file, the target Concept and the required fields.
