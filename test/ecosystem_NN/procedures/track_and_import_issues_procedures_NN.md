---
level: 3
parent_spec:
  name: "procedures_V_0-8-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Track and Import Issues"
---

# NN Procedure

## NN Procedure: Track and Import Issues
slug:: track-and-import-issues
category:: audit
summary:: Two-repo issue governance — sweeps the public intake (cogNNitive-web), triages each open issue (fixes-here / web-only / already-fixed), and imports engineering issues into the source-of-truth tracker (cogNNitive) with traceability.
inputs_required:: cogNNitive-web Open Issues, cogNNitive Issue Tracker
outputs_expected:: Triaged Intake Sweep Report and Traceability Ledger
The procedure is carried out by the `nn-dev-issue-tracking` agent skill. It covers the intake sweep and the import, not fixing the imported issues.

### NN Work: Sweep and import the intake
slug:: sweep-and-import-the-intake
step_type:: task
executor:: agent
tool:: @nn-dev-issue-tracking
Sweep the public intake with the `nn-dev-issue-tracking` skill, and import each engineering issue with its traceability link.

# NN Tools

## NN Tools: nn-dev-issue-tracking
slug:: nn-dev-issue-tracking
The `nn-dev-issue-tracking` agent skill, read from `.agents/skills/nn-dev-issue-tracking/SKILL.md`.
