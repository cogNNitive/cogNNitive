---
level: 3
parent_spec:
  name: "procedures_V_0-14-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_1-1-0"
title: "Generate a Document from a Template"
slots:
  - name: template
    kind: reference
    required: true
    type: reference
    label: Template element
    description: Address (model@element) of the Template declaration to render.
  - name: instance
    kind: address
    required: true
    type: string
    label: Target instance
    description: Address (model@element) of the Concept instance supplying the render context.
---

> The procedure ends at the review. On approval the run reaches its terminal state and is closed; publishing the reviewed document is a separate action (`publish_render`) that consumes the closed run and records how the document was produced.

# NN Procedure

## NN Procedure: Generate a Document from a Template
slug:: generate-document-from-template
short_name:: Generate from a template
summary:: Render one instance of a Concept into the document its template declares, review it, and close the run so the reviewed file can be published with its lineage.
category:: transformation
tags:: [procedure, template, document, render, lineage]

Covers one document rendered from a `Template` element and one instance of the Concept it targets, from selecting the instance to the review that closes the run. It does not cover editing the instance outside the run or publishing the file, which `publish_render` performs on the closed run. A run starts when a document must be generated from model data that already exists.

### NN Step: Instantiate
slug:: instantiate
step_type:: task
next:: @capture
input:: {template}
output:: @instance-element
tool:: @ai-agent
executor:: agent

Select the instance the template renders, or create it via changeset when it does not exist yet. Record it as an `element` artifact addressed as `model@element` so its origin change pins the render context.

### NN Step: Capture
slug:: capture
step_type:: task
next:: @render
input:: @instance-element
output:: @instance-element
tool:: @console
executor:: human

Fill every field listed in the template's `required` list and placeholders in the console element form, saving one changeset with any updated values. Complete this step once the instance satisfies the template contract.

### NN Step: Render
slug:: render
step_type:: task
next:: @review
input:: @instance-element
output:: @rendered-document
tool:: @nn-mcp
executor:: agent

Call `render_template` with the run, this step's slug, and `@rendered-document`. Verify the tool wrote the rendered file to the run's private outputs with its SHA-256 and `context_rev`, then compare the rendered output against the instance.

### NN Step: Review
slug:: review
step_type:: decision
input:: @rendered-document
tool:: @console
executor:: human
decision:: Does the rendered document match the instance data with every placeholder resolved and every collection complete?

Open the rendered file from the run's private outputs and verify every value and collection. Record approval and finish the run so the instance address, render SHA-256, and `context_rev` freeze together, or record `action: fail` to keep the rejected file private to the run. This review is performed by a person.

# NN Tools

## NN Tools: NN MCP
slug:: nn-mcp
The cogNNitive MCP server: `render_template` renders the run's instance with its template, and `publish_render` publishes the reviewed file of a closed run.

## NN Tools: Console
slug:: console
The domaiNN console, where the run, its steps, and the element form are opened.

## NN Tools: AI Agent
slug:: ai-agent
The agent that selects the instance, invokes `render_template`, and checks the result.

# NN Artifact

## NN Artifact: Instance Element
slug:: instance-element
kind:: element
at:: {instance}
The element of the template's target Concept whose values the document shows, recorded as `model@element`.

## NN Artifact: Rendered Document
slug:: rendered-document
kind:: file
at:: runs/{run}/outputs/rendered-document/rendered-document
The file `render_template` writes inside the run's private outputs, pinned by its SHA-256.
