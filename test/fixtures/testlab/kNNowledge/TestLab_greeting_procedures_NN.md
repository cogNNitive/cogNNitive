---
level: 3
parent_spec:
  name: "procedures"
  url: "iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-6-0"
title: "TestLab Greeting From Template"
---

# NN Procedure

## NN Procedure: Fill the Greeting Template
slug:: fill-the-greeting-template
short_name:: Fill the greeting template
category:: transformation
summary:: Provide the name, then produce the greeting file from the one-line template with that name substituted.
inputs_required:: @greeting-template
outputs_expected:: @greeting-file

Covers providing the name and producing one greeting file from the template.
It does not cover editing the template or choosing another placeholder.
It starts when a person asks for a greeting in the Procedures tab of this domaiNN console.

### NN Work: Provide the name
slug:: provide-the-name
step_type:: task
executor:: human
next:: @fill-the-template
output:: @user-name

Enter the name the greeting addresses in the value field, and complete the step.
The name is recorded as the run input, so every later step reads exactly that value.

### NN Work: Fill the template
slug:: fill-the-template
step_type:: task
executor:: agent
input:: [@greeting-template, @user-name]
output:: @greeting-file

Read the template and the recorded name, replace the placeholder with that name, and write the result as the greeting file.
Record the produced file as the greeting-file output of this step.

# NN Artifact

## NN Artifact: Greeting Template
slug:: greeting-template
kind:: file
at:: templates/greeting_template.md
The template whose only content is the placeholder line.

## NN Artifact: User Name
slug:: user-name
kind:: value
The name the greeting addresses, recorded by the person in the first step.

## NN Artifact: Greeting File
slug:: greeting-file
kind:: file
at:: artifacts/greeting.md
The produced greeting, with the placeholder replaced by the recorded name.
