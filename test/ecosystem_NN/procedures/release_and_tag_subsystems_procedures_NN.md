---
level: 3
parent_spec:
  name: "procedures_V_0-8-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Release and Tag Subsystems"
---

# NN Procedure

## NN Procedure: Release and Tag Subsystems
slug:: release-and-tag-subsystems
category:: transformation
summary:: Orchestration procedure for bumper management, stable manifest generation, immutable git tagging, and GitHub Release publication.
inputs_required:: cogNNitive Repository Model
outputs_expected:: Published Subsystem Bundles and Tags
The procedure is carried out by the `nn-dev-development` agent skill. It covers a release by merge to `main`, not the development that precedes it.

### NN Work: Release the merged subsystems
slug:: release-the-merged-subsystems
step_type:: task
executor:: agent
tool:: @nn-dev-development
Follow the release process the `nn-dev-development` skill defines, from the version bump to the published release.

# NN Tools

## NN Tools: nn-dev-development
slug:: nn-dev-development
The `nn-dev-development` agent skill, read from `.agents/skills/nn-dev-development/SKILL.md`.
