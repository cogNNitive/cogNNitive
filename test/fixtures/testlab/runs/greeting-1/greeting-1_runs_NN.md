---
spec_version: "V_0-9-0"
spec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-9-0_NN.md"
knowledge_slug: "greeting-1"
level: 3
parent_spec:
  name: "runs_V_0-8-0"
  url: "specs/bluepriNNts/runs/spec_NN.md"
knowledge_version: "V_0-3-0"
blueprint_version: "V_0-8-0"
title: "greeting-1"
---

# NN index

* [[Procedure Run]]
  * [[Step Run]]
  * [[Run Artifact]]

# NN Procedure Run

## NN Procedure Run: greeting-1
slug:: greeting-1
procedure:: procedures/TestLab_greeting_procedures_NN.md#fill-the-greeting-template
def_rev:: V_0-7-0
params:: {"template": "kNNowledge/TestLab_templates_TestLab_NN.md#greeting", "instance": "kNNowledge/TestLab_greeting_TestLab_NN.md#greeting-1"}
seq:: 6
status:: completed

# NN Step Run

## NN Step Run: Capture
slug:: capture
status:: done
attempt:: 1
next:: render

## NN Step Run: Render
slug:: render
status:: done
attempt:: 1

# NN Run Artifact

## NN Run Artifact: Rendered Document
slug:: rendered-document
kind:: file
value:: runs/greeting-1/outputs/rendered-document/rendered-document.md
rev:: 97ea8f53d3976a800aff6db2cbbf63d3ad848c7752b4d7dab96220fde454c143
step:: render
status:: validated

## NN Run Artifact: Instance Element
slug:: instance-element
kind:: element
value:: kNNowledge/TestLab_greeting_TestLab_NN.md#greeting-1
rev:: c-greeting-capture
step:: capture
status:: validated
