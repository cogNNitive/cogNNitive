---
level: 3
parent_spec:
  name: "procedures_V_0-14-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Review and apply a changeset"
slots:
  - name: changeset
    kind: value
    required: true
    type: string
    label: Changeset to review
    description: Path of the proposed changeset under changes/.
---

# NN Procedure

## NN Procedure: Review and apply a changeset
slug:: review-and-apply-changeset
short_name:: Review and apply a changeset
category:: audit
summary:: Read a proposed changeset, let a person decide, then apply it, replace it with a better proposal or withdraw it, and verify the result.
tags:: [procedure, changes, review, apply]

Covers one proposed changeset from its first read to a verified result. A person decides; the agent never applies a changeset the person has not approved. It does not cover writing the proposal, which `propose_changeset` does.

### NN Step: Read the Changeset
slug:: read-the-changeset
step_type:: task
output:: @review-brief
next:: @decide
tool:: @nn-mcp
executor:: agent

Read `{changeset}`. Summarize what each change does, which units it touches and which evidence it cites. Note every change that could conflict with the live model. Record the summary as `@review-brief`.

### NN Step: Decide
slug:: decide
step_type:: decision
decision:: Is the changeset right to apply as proposed?
input:: @review-brief
next:: [approve → @apply-the-changeset, revise → @replace-the-changeset, withdraw → @withdraw-the-changeset]
tool:: @console
executor:: human

Read `@review-brief`. Record `approve` to apply it as it stands, `revise` to ask for a better proposal, or `withdraw` when the change is no longer wanted.

### NN Step: Apply the Changeset
slug:: apply-the-changeset
step_type:: decision
decision:: Did every change of the changeset apply?
next:: [applied → @verify-the-result, conflict → @replace-the-changeset]
tool:: @nn-mcp
executor:: agent

Call `apply_change` on `{changeset}`. Record `applied` when its status is `applied`. Record `conflict` when any change conflicts or the changeset is rejected, and name the reason.

### NN Step: Replace the Changeset
slug:: replace-the-changeset
step_type:: task
output:: @replacement-changeset
tool:: @nn-mcp
executor:: agent

Call `propose_changeset` with a proposal that fixes what the person asked to change or what conflicted. Call `supersede_changeset` to link the old changeset to the new one. Record the new changeset as `@replacement-changeset` and close the run. A new run reviews it.

### NN Step: Withdraw the Changeset
slug:: withdraw-the-changeset
step_type:: task
tool:: @nn-mcp
executor:: agent

Call `withdraw_changeset` on `{changeset}` with the reason the person gave. Close the run.

### NN Step: Verify the Result
slug:: verify-the-result
step_type:: task
output:: @applied-changeset
tool:: @nn-mcp
executor:: agent

Run `check_domain` and `validate_knowledge` on the models the changeset touched. Report any new diagnostic. Record the applied changeset as `@applied-changeset` and close the run.

# NN Tools

## NN Tools: Console
slug:: console
The domaiNN console where a person decides on the changeset.

## NN Tools: nn-mcp
slug:: nn-mcp
The cogNNitive MCP server providing `apply_change`, `propose_changeset`, `supersede_changeset`, `withdraw_changeset`, `check_domain` and `validate_knowledge`.

# NN Artifact

## NN Artifact: Review Brief
slug:: review-brief
kind:: file
at:: runs/{run}/outputs/review-brief/brief.md
What each change does, what it touches and what could conflict.

## NN Artifact: Replacement Changeset
slug:: replacement-changeset
kind:: changeset
The proposal that replaces the reviewed changeset.

## NN Artifact: Applied Changeset
slug:: applied-changeset
kind:: changeset
The changeset after it applied.
