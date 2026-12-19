---
level: 3
parent_spec:
  name: "procedures_V_0-14-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Audit source integrity"
---

# NN Procedure

## NN Procedure: Audit source integrity
slug:: audit-source-integrity
short_name:: Audit source integrity
category:: audit
summary:: Check that every source file matches its sidecar, refresh the sidecars a person accepts and report citations whose source changed.
tags:: [procedure, sources, integrity, audit]

Covers the recurring check of the sources of a domaiNN. It repairs sidecars on request and only reports a citation whose source changed, because a person decides what a changed source means for the kNNowledge that cites it.

### NN Step: Scan the Sources
slug:: scan-sources
step_type:: task
output:: @integrity-report
next:: @triage-integrity
tool:: @nn-mcp
executor:: agent

Run `preflight-check.js --workspace-dir . --json` of the `nn-preflight` skill and read its `sources_integrity` section. List each source whose sidecar is missing, stale or mismatched. Record the list as `@integrity-report`. Record an empty list when every source matches.

### NN Step: Triage the Integrity Report
slug:: triage-integrity
step_type:: decision
decision:: Does the scan report any source out of step with its sidecar?
input:: @integrity-report
next:: [clean → @check-citations, findings → @confirm-repairs]
tool:: @nn-mcp
executor:: agent

Record `clean` when the report is empty. Record `findings` otherwise.

### NN Step: Confirm the Repairs
slug:: confirm-repairs
step_type:: decision
decision:: Should the sidecars of the listed sources be refreshed?
input:: @integrity-report
next:: [refresh → @refresh-sidecars, skip → @check-citations]
tool:: @console
executor:: human

Read `@integrity-report`. Record `refresh` when the source files are right and only their sidecars are out of date. Record `skip` when a source file is the part that looks wrong.

### NN Step: Refresh the Sidecars
slug:: refresh-sidecars
step_type:: task
next:: @check-citations
tool:: @nn-mcp
executor:: agent

Call `cognitivize` for each listed source. Run the scan again and tell the person which sources still differ.

### NN Step: Check the Citations
slug:: check-citations
step_type:: decision
decision:: Does every citation still match the source it cites?
next:: [clean → @record-audit, drifted → @report-drift]
tool:: @nn-mcp
executor:: agent

Run `node scripts/index.js --check-impact --src <dir>` of the `nn-sources` skill. Record `clean` when it reports no citation whose source changed. Record `drifted` otherwise and list each citation with its source.

### NN Step: Report the Drift
slug:: report-drift
step_type:: task
tool:: @nn-mcp
executor:: agent

List each drifted citation with the unit that holds it and the source that changed. Never edit the unit. Tell the person that a changeset repairs each one. Close the run.

### NN Step: Record the Audit
slug:: record-audit
step_type:: task
input:: @integrity-report
output:: @audit-summary
tool:: @nn-mcp
executor:: agent

Write the summary: what was scanned, which sidecars were refreshed and that every citation matches. Record the file as `@audit-summary` and close the run.

# NN Tools

## NN Tools: Console
slug:: console
The domaiNN console where a person confirms the repairs.

## NN Tools: nn-mcp
slug:: nn-mcp
The cogNNitive MCP server providing `cognitivize`, with the `nn-preflight` and `nn-sources` scripts.

# NN Artifact

## NN Artifact: Integrity Report
slug:: integrity-report
kind:: file
at:: runs/{run}/outputs/integrity-report/report.md
The sources that are out of step with their sidecars.

## NN Artifact: Audit Summary
slug:: audit-summary
kind:: file
at:: runs/{run}/outputs/audit-summary/summary.md
What the audit scanned, repaired and found clean.
