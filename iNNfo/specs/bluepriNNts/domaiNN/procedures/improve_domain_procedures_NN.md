---
level: 3
parent_spec:
  name: "procedures_V_0-14-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Improve a domaiNN"
---

# NN Procedure

## NN Procedure: Improve a domaiNN
slug:: improve-domain
short_name:: Improve a domaiNN
category:: audit
summary:: Audit a domaiNN for integrity, stale bluepriNNts and neglected runs, then fix what the audit finds through a reviewed changeset.
tags:: [procedure, domain, audit, improvement]

Covers the recurring care of a domaiNN that already exists. Run it after a wave of changes, before a release or on a regular cadence. It never edits a document directly: every fix travels in a changeset that `changes/review-and-apply-changeset` reviews.

### NN Step: Run the Integrity Check
slug:: run-integrity-check
step_type:: task
output:: @audit-findings
next:: @triage-findings
tool:: @nn-mcp
executor:: agent

Run `check_domain` and `read_lineage`. Read the runs with `procedure_state` and note each open run that has not moved lately and each run that drifted from its procedure. Note every bluepriNNt whose content is newer than the copy the domaiNN carries. Record each finding with its location and severity in `@audit-findings`. Record an empty list when nothing is wrong.

### NN Step: Triage the Findings
slug:: triage-findings
step_type:: decision
decision:: Are there findings worth fixing now?
next:: [fix → @propose-fixes, none → @record-audit]
tool:: @console
executor:: human

Read `@audit-findings`. Record `fix` to repair the findings you accept, or `none` when nothing needs repair now.

### NN Step: Propose the Fixes
slug:: propose-fixes
step_type:: task
input:: @audit-findings
output:: @fix-changeset
next:: @review-fixes
max_attempts:: 4
tool:: @nn-mcp
executor:: agent

Call `propose_changeset` with one operation per accepted finding. Keep each operation small and name the finding it repairs. Record the changeset as `@fix-changeset`.

### NN Step: Review the Fixes
slug:: review-fixes
step_type:: task
call:: changes/review-and-apply-changeset
next:: @verify-fixes
tool:: @nn-mcp
executor:: agent

Start a run of `review-and-apply-changeset` from the `changes` package with `@fix-changeset` and this step as caller.

### NN Step: Verify the Fixes
slug:: verify-fixes
step_type:: decision
decision:: Does the integrity check now come back clean?
next:: [clean → @record-audit, remaining → @propose-fixes]
max_attempts:: 4
tool:: @nn-mcp
executor:: agent

Run `check_domain` again. Record `clean` when none of the accepted findings remains, or `remaining` when one does.

### NN Step: Record the Audit
slug:: record-audit
step_type:: task
input:: @audit-findings
output:: @audit-report
tool:: @nn-mcp
executor:: agent

Write the audit report: what was checked, which findings were fixed, which were left and why. Record the file as `@audit-report` and close the run.

# NN Tools

## NN Tools: Console
slug:: console
The domaiNN console where a person triages the findings.

## NN Tools: nn-mcp
slug:: nn-mcp
The cogNNitive MCP server providing `check_domain`, `read_lineage`, `procedure_state` and `propose_changeset`.

# NN Artifact

## NN Artifact: Audit Findings
slug:: audit-findings
kind:: file
at:: runs/{run}/outputs/audit-findings/findings.md
The integrity findings, each with its location and severity.

## NN Artifact: Fix Changeset
slug:: fix-changeset
kind:: changeset
The changeset that repairs the accepted findings.

## NN Artifact: Audit Report
slug:: audit-report
kind:: file
at:: runs/{run}/outputs/audit-report/report.md
The outcome of the audit: findings fixed, findings left and the reason for each.
