---
level: 3
parent_spec:
  name: "procedures"
  url: "iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-7-0"
title: "TestLab Greeting From Template"
slots:
  - name: template
    kind: value
    required: true
  - name: instance
    kind: value
    required: true
---

# NN Procedure

## NN Procedure: Fill the Greeting Template
slug:: fill-the-greeting-template
short_name:: Fill the greeting template
category:: transformation
summary:: Capture the name the greeting addresses and render the greeting file from its template.
inputs_required:: @template-element
outputs_expected:: @rendered-document

Covers capturing the name and rendering one greeting file from its template.
It does not cover editing the template or choosing another placeholder.
It starts when a person asks for a greeting in the Procedures tab of this domaiNN console.

### NN Work: Capture
slug:: capture
step_type:: task
next:: @render
input:: @instance-element
output:: @instance-element
output_status:: validated
tool:: @console
executor:: human

Enter the name the greeting addresses in the field form the console opens for this step, and complete the step.
The console saves the value on the instance, so the template reads exactly what you wrote.

### NN Work: Render
slug:: render
step_type:: task
input:: @instance-element
output:: @rendered-document
output_status:: expected
tool:: @nn-mcp
executor:: agent

Run render_template with this run and this step, and read the rendered file back.
Every placeholder resolves from the instance fields, so a missing name refuses the render before anything is written.

# NN Tools

## NN Tools: Console
slug:: console
scope:: internal
The domaiNN console, where the person fills the instance fields.

## NN Tools: NN MCP
slug:: nn-mcp
scope:: internal
The cogNNitive MCP server: render_template renders the run instance with its template.

# NN Artifact

## NN Artifact: Template Element
slug:: template-element
kind:: element
at:: {template}
The Template element the run renders.

## NN Artifact: Instance Element
slug:: instance-element
kind:: element
at:: {instance}
The Greeting element whose field the document shows.

## NN Artifact: Rendered Document
slug:: rendered-document
kind:: file
at:: executions/{run}/outputs/rendered-document/rendered-document.md
The greeting file the render writes inside the run private outputs.
