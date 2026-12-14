---
level: 3
parent_spec:
  name: "procedures_V_0-6-0"
  url: "https://example.invalid/procedures/spec_NN.md"
knowledge_version: "V_1-0-0"
title: "Intake"
---

# NN Procedure

## NN Procedure: Intake
slug:: intake-procedure

### NN Step: Ask
slug:: ask
step_type:: task
executor:: human
next:: @use
output:: @profile
fills:: @profile.value, @profile.rev

### NN Step: Use
slug:: use
step_type:: task
executor:: agent
input:: @profile

# NN Artifact

## NN Artifact: Profile
slug:: profile
kind:: element
at:: {run}@channel-profile
