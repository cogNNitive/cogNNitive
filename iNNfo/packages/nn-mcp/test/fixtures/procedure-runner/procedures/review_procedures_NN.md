---
level: 3
parent_spec:
  name: "procedures_V_0-6-0"
  url: "https://example.invalid/procedures/spec_NN.md"
knowledge_version: "V_1-0-0"
title: "Review"
slots:
  - { name: doc, kind: value, required: true }
  - { name: format, kind: value, required: false, default: "html" }
---

# NN Procedure

## NN Procedure: Review
slug:: review-procedure

### NN Step: Draft
slug:: draft
step_type:: task
executor:: agent
next:: @review
output:: @draft-doc

### NN Step: Review
slug:: review
step_type:: decision
executor:: human
decision:: Approve {doc}?
input:: @draft-doc
next:: [@publish, @rework]

### NN Step: Publish
slug:: publish
step_type:: task
executor:: agent
condition:: outcome == approve
input:: @draft-doc

### NN Step: Rework
slug:: rework
step_type:: task
executor:: agent
condition:: outcome == decline

# NN Artifact

## NN Artifact: Draft Doc
slug:: draft-doc
verify:: file:{doc}.md
required:: false
