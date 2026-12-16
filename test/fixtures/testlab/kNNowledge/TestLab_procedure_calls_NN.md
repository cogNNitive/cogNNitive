---
level: 3
parent_spec:
  name: "procedures"
  url: "iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-4-0"
title: "TestLab Procedure Calls"
---

# NN Procedure

## NN Procedure: TestLab Procedure Calls
slug:: testlab-procedure-calls
short_name:: Procedure calls family
category:: topology
summary:: One procedure that calls three sibling procedures, a chain and a branch, so the Graph and Tree tabs draw a real hierarchy.

The steps do no work: each one hands off with `call::` so the procedure call hierarchy has a
caller with two children and one of those children calling a third procedure. The names here
resolve in the same folder (`kNNowledge/`), the rule `procedureEntryForCall` applies.

### NN Step: Verify The Console
slug:: calls-verify
step_type:: task
executor:: human
call:: testlab-guided-verification
next:: @calls-register

Open the generated console and walk the guided verification before moving on.

### NN Step: Register The Proposal
slug:: calls-register
step_type:: task
executor:: human
call:: review-proposal-pipeline
next:: @calls-retry

Run the review proposal pipeline to stage a change, then continue to the retry loop.

### NN Step: Retry The Cycle
slug:: calls-retry
step_type:: task
executor:: agent
call:: topology-cycle-retry
The last handoff closes the branch: one caller calling three sibling procedures.
