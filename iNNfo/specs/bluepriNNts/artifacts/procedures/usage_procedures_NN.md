---
level: 3
parent_spec:
  name: "procedures_V_0-14-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Using the Artifacts Blueprint"
slots:
  - name: template_file
    kind: value
    required: true
    type: string
    label: Template file path
    description: Domain-relative path to the .md, .html, .txt, or .docx template file.
  - name: target_concept
    kind: value
    required: true
    type: string
    label: Target Concept
    description: Name of the Concept whose element provides the render context.
---

# NN Procedure

## NN Procedure: Using the Artifacts Blueprint
slug:: using-the-artifacts-blueprint
short_name:: Create and render a template
category:: transformation
summary:: Register a renderable Template declaration in the artifacts catalog, confirm its placeholders, render an instance through generate-document-from-template, and publish the reviewed deliverable.
tags:: [procedure, artifacts, template, render, publish]

Covers declaring one `Template` element in the `artifacts` catalog, generating a reviewed document from an instance of `{target_concept}`, and publishing that render with lineage. It does not cover writing raw domain knowledge or reconciling external Word reviewer edits. A run starts when a domaiNN has a reusable template file ready to bind to structured kNNowledge.

### NN Step: Register Template Declaration
slug:: register-template-declaration
step_type:: task
next:: @verify-template-ready
input:: {template_file}
output:: @template-changeset
tool:: @nn-mcp
executor:: agent
max_attempts:: 3

Propose and apply a changeset adding a `Template` element (and any child `Collection` elements) to the artifacts catalog with `file:: {template_file}`, `target_concept:: {target_concept}`, `required::`, and `template_version:: V_1-0-0`. Record the applied changeset on `@template-changeset`.

### NN Step: Verify Template Ready
slug:: verify-template-ready
step_type:: decision
decision:: Does the Template declaration match every placeholder, required field, and collection used in the template file?
next:: [ready → @render-from-template, revise → @register-template-declaration]
input:: @template-changeset
tool:: @console
executor:: human

Check the template file placeholders against the Concept's Field Definitions and declared collections. Record `ready` to proceed to rendering, or `revise` to update the `Template` declaration. This check is performed by the domaiNN owner.

### NN Step: Render from Template
slug:: render-from-template
step_type:: task
next:: @publish-approved-render
call:: generate-document-from-template
input:: @template-changeset
output:: @render-run-record
tool:: @nn-mcp
executor:: agent

Start a run of `generate-document-from-template` with the registered template address and a target instance address, then complete its steps through human review so the render run closes cleanly. Record the closed run id in the run outputs.

### NN Step: Publish Approved Render
slug:: publish-approved-render
step_type:: task
input:: @render-run-record
output:: @published-artifact-record
tool:: @nn-mcp
executor:: human

Call `publish_render` on the closed render run to copy the reviewed deliverable into `artifacts/` with its provenance and lineage entry. Record the published path and close the run.

# NN Tools

## NN Tools: nn-mcp
slug:: nn-mcp
The cogNNitive MCP server providing `propose_changeset`, `apply_change`, `render_template`, `publish_render`, and the procedure runner tools.

## NN Tools: Console
slug:: console
The domaiNN console where a person verifies template declarations and approves rendered outputs.

# NN Artifact

## NN Artifact: Template Changeset
slug:: template-changeset
kind:: changeset
Applied changeset declaring the `Template` element and any `Collection` children in the artifacts catalog.

## NN Artifact: Render Run Record
slug:: render-run-record
kind:: file
at:: runs/{run}/outputs/render-run-record/record.md
Closed run id and verified render digest produced by `generate-document-from-template`.

## NN Artifact: Published Artifact Record
slug:: published-artifact-record
kind:: file
at:: runs/{run}/outputs/published-artifact-record/record.md
Published deliverable path and lineage registration emitted by `publish_render`.
