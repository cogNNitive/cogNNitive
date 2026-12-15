---
level: 3
parent_spec:
  name: "procedures"
  url: "iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-4-0"
title: "TestLab Topology degenerate"
---

# NN Procedure

## NN Procedure: Degenerate Steps
slug:: topology-degenerate
short_name:: Degenerate steps
category:: topology
summary:: Steps with no prose, no decision question, no executor and no artifacts.

Every optional field is absent. A view that assumes a description, a decision or an executor
exists throws here instead of degrading.

### NN Step: Bare Task
slug:: bare-task
step_type:: task
next:: [back → @bare-decision]
A task with no `executor`. The spec defaults it to agent.

### NN Step: Bare Decision
slug:: bare-decision
step_type:: decision
executor:: human
next:: [repeat → @bare-task, exit → @bare-exit]
A decision with no `decision::` question.

### NN Step: Bare Terminal
slug:: bare-terminal
step_type:: task
executor:: engine
next:: [back → @bare-decision]
Closes a loop onto the step above it, with no prose anywhere.

### NN Step: Bare Exit
slug:: bare-exit
step_type:: task
executor:: agent
The branch that leaves the loop, so the gate has a guarded way out and is legal.


