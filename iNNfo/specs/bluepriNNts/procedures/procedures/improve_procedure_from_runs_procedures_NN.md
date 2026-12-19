---
level: 3
parent_spec:
  name: "procedures_V_0-14-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Improve a procedure from its runs"
slots:
  - name: procedure
    kind: value
    required: true
    type: string
    label: Procedure to improve
    description: The slug of the procedure whose runs are the evidence.
  - name: procedure_file
    kind: value
    required: true
    type: string
    label: Local document to edit
    description: Path of the local procedure document or fork that receives the changes.
---

# NN Procedure

## NN Procedure: Improve a procedure from its runs
slug:: improve-procedure-from-runs
short_name:: Improve a procedure
category:: audit
summary:: Read the finished runs of a procedure, find where people stalled, retried or bypassed it, and change the local copy to fit the evidence.
tags:: [procedure, improvement, runs, audit]

Covers one procedure and the runs recorded for it. A shipped procedure is never edited in place: the changes go to a local document or to a fork that records `fork_of::` with the procedure, scope and version it came from. It does not cover a procedure that has no runs yet.

### NN Step: Collect the Run Evidence
slug:: collect-run-evidence
step_type:: task
output:: @run-evidence
next:: @judge-the-evidence
tool:: @nn-mcp
executor:: agent

Call `procedure_state` for every run of `{procedure}`. For each step count the runs that reached it, the retries it took and the runs that stopped there. Note each branch that no run took. Record the counts and the notes in `@run-evidence`.

### NN Step: Judge the Evidence
slug:: judge-the-evidence
step_type:: decision
decision:: Do the runs hold enough evidence to change the procedure?
input:: @run-evidence
next:: [enough → @propose-improvements, too-few → @record-too-few]
tool:: @nn-mcp
executor:: agent

Record `enough` when at least three runs finished and a pattern repeats across them. Record `too-few` otherwise.

### NN Step: Record Too Few Runs
slug:: record-too-few
step_type:: task
tool:: @nn-mcp
executor:: agent

Tell the person how many runs exist and that they are too few to justify a change. Suggest the `nn-usability-audit` skill for a first read of the procedure. Close the run.

### NN Step: Propose the Improvements
slug:: propose-improvements
step_type:: task
input:: @run-evidence
output:: @improvement-plan
next:: @review-plan
max_attempts:: 3
tool:: @nn-mcp
executor:: agent

List each change with the evidence that supports it: the step, the count and the effect on a person doing the work. Prefer the smallest change that removes the stall. Record the list as `@improvement-plan`.

### NN Step: Review the Plan
slug:: review-plan
step_type:: decision
decision:: Does the person accept the changes in the plan?
input:: @improvement-plan
next:: [approve → @apply-improvements, adjust → @propose-improvements]
tool:: @console
executor:: human

Read `@improvement-plan`. Record `approve` to apply it, or `adjust` and name the change to drop or rework.

### NN Step: Apply the Improvements
slug:: apply-improvements
step_type:: task
input:: @improvement-plan
output:: @improved-procedure
next:: @validate-the-improvement
max_attempts:: 4
tool:: @nn-mcp
executor:: agent

Edit `{procedure_file}` to carry the approved changes. When it is a fork of a shipped procedure, keep `fork_of::` with the procedure, scope and version. Record the file as `@improved-procedure`.

### NN Step: Validate the Improvement
slug:: validate-the-improvement
step_type:: decision
decision:: Does `validate_procedure` report neither errors nor warnings?
input:: @improved-procedure
next:: [clean → @rebase-open-runs, issues → @apply-improvements]
max_attempts:: 4
tool:: @nn-mcp
executor:: agent

Call `validate_procedure` on `{procedure_file}`. Record `clean` when it reports no error and no warning. Record `issues` otherwise and list each code with the step it names.

### NN Step: Rebase Open Runs
slug:: rebase-open-runs
step_type:: task
tool:: @nn-mcp
executor:: agent

Call `procedure_state` for the open runs of `{procedure}`. Call `procedure_record` with the action `rebase` for each run that drifted from the improved document. Tell the person which runs moved. Close the run.

# NN Tools

## NN Tools: Console
slug:: console
The domaiNN console where a person reviews the plan.

## NN Tools: nn-mcp
slug:: nn-mcp
The cogNNitive MCP server providing `procedure_state`, `procedure_record` and `validate_procedure`.

# NN Artifact

## NN Artifact: Run Evidence
slug:: run-evidence
kind:: file
at:: runs/{run}/outputs/run-evidence/evidence.md
The counts and notes read from the runs of the procedure.

## NN Artifact: Improvement Plan
slug:: improvement-plan
kind:: file
at:: runs/{run}/outputs/improvement-plan/plan.md
The changes proposed, each with the evidence that supports it.

## NN Artifact: Improved Procedure
slug:: improved-procedure
kind:: file
at:: {procedure_file}
The local procedure document after the approved changes.
