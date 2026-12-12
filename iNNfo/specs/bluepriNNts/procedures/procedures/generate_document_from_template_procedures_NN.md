---
level: 3
parent_spec:
  name: "procedures_V_0-10-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_1-0-0"
title: "Generate a Document from a Template"
slots:
  - name: template
    kind: reference
    required: true
  - name: instance
    kind: address
    required: true
---

> The procedure ends at the review. On approval the run reaches its terminal state and is closed; publishing the reviewed document is a separate action (`publish_render`) that consumes the closed run and records how the document was produced.

# NN Procedure

## NN Procedure: Generate a Document from a Template
slug:: generate-document-from-template
short_name:: Generate from a template
summary:: Render one instance of a Concept into the document its template declares, review it, and close the run so the reviewed file can be published with its lineage.
inputs_required:: @template-element
outputs_expected:: @rendered-document
category:: transformation
tags:: [procedure, template, document, render, lineage]

Covers one document rendered from a `Template` element and one instance of the Concept it targets, from selecting the instance to the review that closes the run. It does not cover editing the instance outside the run, and it does not cover publication: publishing is `publish_render` on the closed run, because a closed run is the citable record of what was rendered and approved. Start when a document has to be produced from model data that already exists.

### NN Work: Instantiate
slug:: instantiate
step_type:: task
next:: @capture
input:: @template-element
output:: @instance-element
output_status:: validated
tool:: @ai-agent
executor:: agent
scope:: internal
Select the instance the template renders, or create it when it does not exist yet. The instance is one element of the Concept the template's `target_concept` names, and it is the only data root of the render. Record it as an `element` artifact whose value is `model@element`; a distributed Concept's root is normalized to `model@element` first, because a bare model id names no element and the artifact cannot pin one. An element whose origin change is not in the change log is refused: a document is always backed by an element the domaiNN recorded.

### NN Work: Capture
slug:: capture
step_type:: task
next:: @render
input:: @instance-element
output:: @instance-element
output_status:: validated
tool:: @console
executor:: human
scope:: internal
Fill the fields the template needs: its `required` list plus every field a placeholder reads. The console opens the instance in the element form with the template's fields first, and saves one change with the values that differ. A person, or an agent proposing the same change, may also do this before the run starts; the step exists so the gap between the data and the template is closed inside the run that renders it, never after the render.

### NN Work: Render
slug:: render
step_type:: task
next:: @review
input:: @instance-element
output:: @rendered-document
output_status:: expected
tool:: @nn-mcp
executor:: agent
scope:: internal
Run `render_template` with the run, this step's slug and the artifact it writes. The tool reads the `Template` element the run carries, builds the context from the instance (its fields, the elements its reference fields name, and its declared collections), validates the template against that context, renders the file and records it in the run's private outputs with its sha256 and a `context_rev`. A required field left empty refuses the render before anything is written; a placeholder the target Concept does not declare refuses it too. Read the rendered file and compare it with the instance before moving on.

### NN Work: Review
slug:: review
step_type:: decision
input:: @rendered-document
decision:: Does the rendered document say what the instance holds, with no placeholder left and nothing missing?

Open the rendered file. Every placeholder resolved, every collection complete and in the order the template declares, and the values those the instance holds. Approve, and complete this step as the last one: the run closes in the same changeset, which freezes the instance address, the render's sha256, its `context_rev` and your approval. Reject, and record `fail`: the rejected file stays private to the run and can never reach the published folder.

# NN Tools

## NN Tools: NN MCP
slug:: nn-mcp
scope:: internal
The cogNNitive MCP server: `render_template` renders the run's instance with its template, and `publish_render` publishes the reviewed file of a closed run.

## NN Tools: Console
slug:: console
scope:: internal
The domaiNN console, where the run, its steps and the element form are opened.

## NN Tools: AI Agent
slug:: ai-agent
scope:: internal
The AI agent that selects the instance, runs the render and reads the result back.

# NN Artifact

## NN Artifact: Template Element
slug:: template-element
kind:: element
at:: {template}
The `Template` element the run renders: a file, a target Concept, the fields it requires and its collections.

## NN Artifact: Instance Element
slug:: instance-element
kind:: element
at:: {instance}
The element of the template's target Concept whose values the document shows, recorded as `model@element`.

## NN Artifact: Rendered Document
slug:: rendered-document
kind:: file
at:: executions/{run}/outputs/rendered-document/rendered-document
The file `render_template` writes inside the run's private outputs, pinned by its sha256.

# NN Tools
