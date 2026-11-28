---
level: 3
parent_spec:
  name: "procedures_V_0-8-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Verify Monorepo Integrity"
---

# NN Procedure

## NN Procedure: Verify Monorepo Integrity
slug:: verify-monorepo-integrity
category:: audit
summary:: Deterministic multi-group gate validating working tree hygiene, version squares, manifest parity, orchestrator lines, and test suites.
inputs_required:: Workspace Metamodel Specification
outputs_expected:: Integrity Verification Gate Report
The procedure is carried out by the `nn-dev-development` agent skill. It covers the integrity gate run before a merge, not the release that follows it.

### NN Work: Run the integrity gate
slug:: run-the-integrity-gate
step_type:: task
executor:: agent
tool:: @nn-dev-development
Run the integrity gate the `nn-dev-development` skill defines, and report every failing group.

# NN Tools

## NN Tools: nn-dev-development
slug:: nn-dev-development
The `nn-dev-development` agent skill, read from `.agents/skills/nn-dev-development/SKILL.md`.
