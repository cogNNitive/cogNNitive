---
level: 3
parent_spec:
  name: "procedures"
  url: "iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-4-0"
title: "TestLab Topology order_mismatch"
---

# NN Procedure

## NN Procedure: Document Order Differs From Graph Order
slug:: topology-order-mismatch
short_name:: Document order differs from graph order
category:: topology
summary:: A step declared third that skips the row below it, so its edge crosses another edge and both land on the same join.

If the list follows the Markdown, an edge can point over a row it does not enter. If the
list follows the graph, the rows stop matching the document. Only one can be true.

### NN Step: Checklist Step
slug:: order-checklist
step_type:: task
executor:: human
next:: @order-optional-scan
The first step a person does, written first.

### NN Step: Optional Scan
slug:: order-optional-scan
step_type:: decision
executor:: engine
decision:: Is a scan needed?
next:: [@order-collect, @order-finish]
Written second and reads second, so this one agrees with the document.

### NN Step: Finish Early
slug:: order-finish
step_type:: task
executor:: agent
next:: @order-sign
Declared third. It skips `order-collect`: it only runs when the scan was skipped, so its
edge has to travel over the row below without entering it.

### NN Step: Collect
slug:: order-collect
step_type:: task
executor:: engine
next:: @order-sign
Declared fourth, reached only when the scan ran. Both branches land on `order-sign`.

### NN Step: Sign
slug:: order-sign
step_type:: task
executor:: human
The convergence both branches reach.
