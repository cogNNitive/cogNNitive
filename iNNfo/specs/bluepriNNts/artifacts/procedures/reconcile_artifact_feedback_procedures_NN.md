---
level: 3
parent_spec:
  name: "procedures_V_0-13-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-5-0"
title: "Artifact Dual-Emission, Review & Feedback Reconciliation Procedure"
slots:
  - name: deliverable
    kind: value
    required: false
    default: ""
    type: string
    label: Deliverable stem
    description: Optional stem or path of the deliverable being emitted and reconciled.
---

# NN Procedure

## NN Procedure: Reconcile Artifact Feedback
slug:: reconcile-artifact-feedback
short_name:: Reconcile artifact feedback
category:: transformation
summary:: Manage dual-emission deliverables, extract reviewer annotations forensically from reviewed DOCX/Markdown files, triage discrepancies in four layers, resolve human intent, and update upstream kNNowledge models via changesets.
tags:: [procedure, artifacts, dual-emission, review, feedback, reconciliation, lineage]

Covers one reviewed deliverable from its dual-emission scaffold to a sanitized final deliverable and any upstream kNNowledge updates the review authorized. It does not cover generating the underlying domain content from scratch or processing files that omit the `_review` naming convention. A run starts when a deliverable is prepared for external review or a reviewed copy returns to `artifacts/`.

### NN Step: Step 0 - Dual-Emission Deliverable Generation
slug:: step-0-dual-emission-deliverable-generation
step_type:: task
next:: @step-1-forensic-ingestion-and-attribution-extraction
output:: @review-scaffold-deliverable
tool:: @pandoc-converter
executor:: agent
tags:: [dual-emission, generation, templates, reviewer-banner]

Compile the clean published deliverable without editorial meta-instructions and the review scaffold carrying the localized reviewer cover sheet. Record the review scaffold path on `@review-scaffold-deliverable`.

### NN Step: Step 1 - Forensic Ingestion and Attribution Extraction
slug:: step-1-forensic-ingestion-and-attribution-extraction
step_type:: task
next:: @step-2-lineage-and-upstream-dependency-mapping
input:: @review-scaffold-deliverable
output:: @normalized-extraction-and-annotation-bundle
tool:: @pandoc-converter
executor:: agent
tags:: [forensics, attribution, pandoc, xml, comments, track-changes]

Parse the reviewer slug from the returned `_review.docx` filename, convert the document to Markdown and plain text, and extract XML comments, tracked insertions/deletions, highlights, and embedded media into the run outputs.

### NN Step: Step 2 - Lineage and Upstream Dependency Mapping
slug:: step-2-lineage-and-upstream-dependency-mapping
step_type:: task
next:: @step-3-four-layer-discrepancy-triaging
input:: domaiNN_NN.md
output:: @upstream-dependency-map
tool:: @nn-mcp
executor:: agent
tags:: [lineage, provenance, dependencies]

Read the baseline artifact registration from `domaiNN_NN.md` and the `artifacts` catalog, then map every modified section to its upstream kNNowledge model, satellite dataset, or raw source under `sources/import/`.

### NN Step: Step 3 - Four-Layer Discrepancy Triaging
slug:: step-3-four-layer-discrepancy-triaging
step_type:: task
next:: @step-4-user-intent-decision-gate
input:: @normalized-extraction-and-annotation-bundle
output:: @four-layer-triage-report
tool:: @semantic-diff-engine
executor:: agent
tags:: [triage, classification, layers, domain-vs-presentation]

Classify every extracted reviewer change into four buckets: Scope & Deliverable Format `[SCOPE/FORMAT]`, Satellite Data `[DATA]`, Domain Truth `[DECISION]`, and Reviewer Anomalies. Write the structured triage report to the run outputs.

### NN Step: Step 4 - User Intent Decision Gate
slug:: step-4-user-intent-decision-gate
step_type:: decision
next:: [domain-changed → @step-5-upstream-model-and-template-mutation, editorial-cut → @record-editorial-cut]
input:: @four-layer-triage-report
output:: @user-reconciliation-decisions
tool:: @console
executor:: human
decision:: Is this an editorial cut for this document only, or has the underlying domain reality changed?
tags:: [decision-gate, human-in-the-loop, intent-verification]

Review the triage report and resolve every untagged deletion or change. Record `editorial-cut` when edits apply only to this deliverable, or `domain-changed` when upstream kNNowledge models must be updated, saving the rationale on `@user-reconciliation-decisions`. This decision is performed by the DomaiNN Owner.

### NN Step: Step 5 - Upstream Model and Template Mutation
slug:: step-5-upstream-model-and-template-mutation
step_type:: task
next:: @step-6-artifact-sanitization-and-lineage-registration
input:: @user-reconciliation-decisions
output:: @updated-domain-model
tool:: @nn-mcp
executor:: agent
tags:: [mcp, changeset, mutation, validation]

Propose and apply deterministic changesets (`propose_changeset`, `apply_change`) to the affected Level 3 kNNowledge documents under `kNNowledge/`, re-validate with `validate_knowledge`, and update template declarations when scope changed. Record the applied changeset on `@updated-domain-model`.

### NN Step: Record Editorial Cut
slug:: record-editorial-cut
step_type:: task
next:: @step-6-artifact-sanitization-and-lineage-registration
input:: @user-reconciliation-decisions
tool:: @nn-mcp
executor:: agent
tags:: [editorial-cut, no-mutation, lineage]

Record in the run that the reviewer edits apply only to this deliverable and that upstream kNNowledge models and templates remain untouched.

### NN Step: Step 6 - Artifact Sanitization and Lineage Registration
slug:: step-6-artifact-sanitization-and-lineage-registration
step_type:: task
input:: @user-reconciliation-decisions
output:: @published-final-deliverable
tool:: @nn-mcp
executor:: agent
tags:: [lineage-registration, version-bump, closing]

Resolve formatting defects and unresolved placeholders, compile the clean final deliverable, register both review and final files in the `artifacts` catalog via changeset, and close the run with outcome `completed`.

# NN Artifact

## NN Artifact: Review Scaffold Deliverable
slug:: review-scaffold-deliverable
kind:: file
verify:: human
Deliverable compiled for human review with embedded reviewer instructions and `_review` filename convention.

## NN Artifact: Normalized Extraction and Annotation Bundle
slug:: normalized-extraction-and-annotation-bundle
kind:: file
required:: false
at:: runs/{run}/outputs/normalized-extraction-and-annotation-bundle/bundle.md
Extracted Markdown, XML comments, Track Changes, and reviewer attribution from the reviewed file.

## NN Artifact: Upstream Dependency Map
slug:: upstream-dependency-map
kind:: file
required:: false
at:: runs/{run}/outputs/upstream-dependency-map/map.json
Mapping linking changed deliverable sections back to upstream kNNowledge models or imported sources.

## NN Artifact: Four-Layer Triage Report
slug:: four-layer-triage-report
kind:: file
required:: false
at:: runs/{run}/outputs/four-layer-triage-report/triage.md
Structured classification of reviewer edits across Scope/Format, Data, Domain Truth, and Anomalies.

## NN Artifact: User Reconciliation Decisions
slug:: user-reconciliation-decisions
kind:: file
at:: runs/{run}/outputs/user-reconciliation-decisions/decisions.md
verify:: human
Owner-approved intent decisions authorizing either upstream changesets or document-only editorial cuts.

## NN Artifact: Updated Domain Model
slug:: updated-domain-model
kind:: changeset
Applied changeset updating upstream Level 3 kNNowledge documents to reflect approved domain changes.

## NN Artifact: Published Final Deliverable
slug:: published-final-deliverable
kind:: file
verify:: human
Clean reconciled final deliverable registered in the domaiNN's `artifacts` catalog.

# NN Tools

## NN Tools: Pandoc Converter
slug:: pandoc-converter
Document conversion utility producing DOCX/Markdown deliverables and extracting review annotations.

## NN Tools: nn-mcp
slug:: nn-mcp
MCP server providing `propose_changeset`, `apply_change`, `validate_knowledge`, and procedure runner tools.

## NN Tools: Semantic Diff Engine
slug:: semantic-diff-engine
Structural diffing utility comparing baseline and reviewed deliverable extractions.

## NN Tools: Console
slug:: console
DomaiNN console where the owner inspects the triage report and records reconciliation decisions.

# NN Roles

## NN Roles: Human Reviewer
slug:: human-reviewer
scope:: external
Subject-matter stakeholder reviewing deliverables and submitting annotated feedback.

## NN Roles: AI Agent
slug:: ai-agent
scope:: internal
Agent performing forensic extraction, triage, changeset authoring, and final compilation.

## NN Roles: DomaiNN Owner
slug:: domain-owner
scope:: internal
Owner making final decisions on domain truth and approving upstream changesets.

# NN matrices: step-roles matrix
| Step \ Roles | Human Reviewer | AI Agent | DomaiNN Owner |
| :--- | :---: | :---: | :---: |
| Step 0 - Dual-Emission Deliverable Generation | Informed | Responsible | Accountable |
| Step 1 - Forensic Ingestion and Attribution Extraction | Informed | Responsible | Accountable |
| Step 2 - Lineage and Upstream Dependency Mapping | Informed | Responsible | Accountable |
| Step 3 - Four-Layer Discrepancy Triaging | Informed | Responsible | Accountable |
| Step 4 - User Intent Decision Gate | Consulted | Informed | Accountable |
| Step 5 - Upstream Model and Template Mutation | Informed | Responsible | Accountable |
| Record Editorial Cut | Informed | Responsible | Accountable |
| Step 6 - Artifact Sanitization and Lineage Registration | Informed | Responsible | Accountable |

# NN matrices: step-tools matrix
| Step \ Tools | Pandoc Converter | nn-mcp | Semantic Diff Engine | Console |
| :--- | :---: | :---: | :---: | :---: |
| Step 0 - Dual-Emission Deliverable Generation | Uses | - | - | - |
| Step 1 - Forensic Ingestion and Attribution Extraction | Uses | - | Uses | - |
| Step 2 - Lineage and Upstream Dependency Mapping | - | Uses | - | - |
| Step 3 - Four-Layer Discrepancy Triaging | - | - | Uses | - |
| Step 4 - User Intent Decision Gate | - | - | - | Uses |
| Step 5 - Upstream Model and Template Mutation | - | Uses | - | - |
| Record Editorial Cut | - | Uses | - | - |
| Step 6 - Artifact Sanitization and Lineage Registration | Uses | Uses | - | - |

# NN matrices: step-artifacts matrix
| Step \ Artifact | Review Scaffold Deliverable | Four-Layer Triage Report | User Reconciliation Decisions | Updated Domain Model | Published Final Deliverable |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Step 0 - Dual-Emission Deliverable Generation | Creates | - | - | - | - |
| Step 3 - Four-Layer Discrepancy Triaging | - | Creates | - | - | - |
| Step 4 - User Intent Decision Gate | - | Reviews | Creates | - | - |
| Step 5 - Upstream Model and Template Mutation | - | Reviews | Reviews | Creates | - |
| Record Editorial Cut | - | - | Reviews | - | - |
| Step 6 - Artifact Sanitization and Lineage Registration | - | - | Reviews | Validates | Creates |
