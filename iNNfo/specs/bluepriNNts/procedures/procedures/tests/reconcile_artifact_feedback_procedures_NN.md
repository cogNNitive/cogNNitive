---
<!-- Fixture: a suite copies this document into a disposable domaiNN. It is not a shipped procedure and the procedure gate never scans a tests/ folder. -->
level: 3
parent_spec:
  name: "procedures_V_0-9-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-4-0"
title: "Artifact Dual-Emission, Review & Feedback Reconciliation Procedure"
---

# NN Procedure

## NN Procedure: Reconcile Artifact Feedback
slug:: reconcile-artifact-feedback
short_name:: Reconcile artifact feedback
category:: transformation
summary:: Governs dual-emission of deliverables (published vs. reviewer_review), embeds language-aware reviewer instructions and filename conventions, extracts reviewer attribution and annotations forensically from DOCX/Markdown, triages discrepancies in 4 layers, resolves human intent, and updates upstream iNNfo domain models.
inputs_required:: @reviewed-deliverable-document
outputs_expected:: @published-final-deliverable
tags:: [procedure, dual-emission, review, feedback, reconciliation, docx, lineage]

Covers one reviewed deliverable from its dual-emission pair to a published final document and the upstream models the review corrected. It does not cover generating the domain content a deliverable reports, and it does not cover a review that arrives without its `_review.docx` name. It starts when a reviewed deliverable lands in `artifacts/`.

### NN Work: Step 0 - Dual-Emission Deliverable Generation
slug:: step-0-dual-emission-deliverable-generation
step_type:: task
next:: @step-1-forensic-ingestion-and-attribution-extraction
condition:: Generator procedure triggered (e.g. Lean Business Plan compilation)
input:: @updated-domain-model
output:: @review-scaffold-deliverable
output_status:: verified
tool:: @pandoc-converter
executor:: agent
scope:: internal
tags:: [dual-emission, generation, templates, reviewer-banner]
Compile the clean published deliverable `{Stem}_V_{Version}.docx` with no editorial meta-instruction in it. Compile the review scaffold `{Stem}_V_{Version}_reviewer_review.docx` with the localized Reviewer Instruction Cover Sheet embedded in it.

### NN Work: Step 1 - Forensic Ingestion and Attribution Extraction
slug:: step-1-forensic-ingestion-and-attribution-extraction
step_type:: task
next:: @step-2-lineage-and-upstream-dependency-mapping
condition:: Reviewed file matching *_review.docx dropped in artifacts/
input:: @reviewed-deliverable-document
output:: @normalized-extraction-and-annotation-bundle
output_status:: verified
tool:: @pandoc-converter
executor:: agent
scope:: internal
tags:: [forensics, attribution, pandoc, xml, comments, track-changes]
Read `reviewer_slug` from the filename grammar `^{Stem}_V_{Version}_{reviewer_slug}_review\.docx$`. Convert the document to Markdown and plain text. Unzip the XML to harvest `<w:comments w:author="...">`, `<w:ins>`, `<w:del>`, the highlights and the embedded media.

### NN Work: Step 2 - Lineage and Upstream Dependency Mapping
slug:: step-2-lineage-and-upstream-dependency-mapping
step_type:: task
next:: @step-3-four-layer-discrepancy-triaging
condition:: Extraction bundle completed
input:: @workspace-lineage-manifest
output:: @upstream-dependency-map
output_status:: verified
tool:: @innfo-mcp-server
executor:: agent
scope:: internal
tags:: [lineage, provenance, derived-from, dependencies]
Read the baseline artifact registration in `workspace_NN.md` and map its `sources::`. Classify the changed data by origin: a domain model, a satellite financial model or a raw transcript.

### NN Work: Step 3 - Four-Layer Discrepancy Triaging
slug:: step-3-four-layer-discrepancy-triaging
step_type:: task
next:: @step-4-user-intent-decision-gate
condition:: Upstream map resolved
input:: @normalized-extraction-and-annotation-bundle
output:: @four-layer-triage-report
output_status:: verified
tool:: @semantic-diff-engine
executor:: agent
scope:: internal
tags:: [triage, classification, layers, domain-vs-presentation]
Classify each harvested change into one of four orthogonal buckets. The buckets are Scope & Deliverable Format [SCOPE/FORMAT], Satellite Data/Financial Sources [DATA], Domain Knowledge & Business Truth [DECISION] and Reviewer Anomalies/Defects.

### NN Work: Step 4 - User Intent Decision Gate
slug:: step-4-user-intent-decision-gate
step_type:: decision
next:: [@step-5-upstream-model-and-template-mutation, @record-editorial-cut]
condition:: Layer 3 domain discrepancies without explicit [DECISION] tag identified
input:: @four-layer-triage-report
output:: @user-reconciliation-decisions
output_status:: verified
tool:: @engram-persistent-memory
executor:: human
decision:: Is this an editorial cut for this document only, or has the domain reality changed?
scope:: external
tags:: [decision-gate, human-in-the-loop, intent-verification]
An explicit `[DECISION]` or `[SCOPE]` tag in a reviewer comment resolves the intent without a question. An untagged direct deletion needs the answer: `editorial-cut` when the cut applies to this document only, `domain-changed` when the domain reality moved. Record either answer as validated before the run moves on, because it is the only authority for changing an upstream model.

### NN Work: Step 5 - Upstream Model and Template Mutation
slug:: step-5-upstream-model-and-template-mutation
step_type:: task
next:: @step-6-artifact-sanitization-and-lineage-registration
condition:: outcome == domain-changed
input:: @user-reconciliation-decisions
output:: @updated-domain-model
output_status:: verified
tool:: @innfo-mcp-server
executor:: agent
scope:: internal
tags:: [mcp, mutation, refactoring, validation]
Apply deterministic mutations to the Level 3 domain models through `innfo-mcp_apply_change` or the file tools. Re-validate the schemas with `innfo-mcp_validate_model`. Update the generator templates when the deliverable scope changed.

### NN Work: Record Editorial Cut
slug:: record-editorial-cut
step_type:: task
next:: @step-6-artifact-sanitization-and-lineage-registration
condition:: outcome == editorial-cut
input:: @user-reconciliation-decisions
executor:: agent
scope:: internal
tags:: [editorial-cut, no-mutation, lineage]
The reviewer's cuts apply to this document only. Record in the run that the upstream Level 3 models and the generator templates stay untouched. Carry the recorded decision into the final deliverable.

### NN Work: Step 6 - Artifact Sanitization and Lineage Registration
slug:: step-6-artifact-sanitization-and-lineage-registration
step_type:: task
condition:: Upstream models validated, or the cut recorded as editorial
input:: @updated-domain-model
output:: @published-final-deliverable
output_status:: verified
tool:: @innfo-mcp-server
executor:: agent
scope:: internal
tags:: [lineage-registration, manifest, version-bump, closing]
Sanitize the artifact defects: truncated text and unresolved placeholders. Regenerate the clean final deliverable as `_final.docx` or the canonical stem. Register the review file and the final deliverable in `## NN Artifacts` with `reviewer:: [[Human Reviewer]]`. Bump the version.

# NN index

* [[Procedure]]
* [[Work]]
* [[Artifact]]
* [[Tools]]
* [[Roles]]



# NN Artifact

## NN Artifact: Review Scaffold Deliverable
slug:: review-scaffold-deliverable
format:: docx
storage:: artifacts/
description:: Deliverable generated specifically for human review, containing embedded localized instructions and named with `_reviewer_review.docx`.

## NN Artifact: Reviewed Deliverable Document
slug:: reviewed-deliverable-document
format:: docx
storage:: artifacts/
description:: The document returned by the reviewer, named following `{Stem}_V_{Version}_{reviewer_slug}_review.docx`.

## NN Artifact: Published Final Deliverable
slug:: published-final-deliverable
format:: docx
storage:: artifacts/
description:: The final, clean, reconciled publication artifact without reviewer cover sheets, registered in workspace lineage.

## NN Artifact: Normalized Extraction and Annotation Bundle
slug:: normalized-extraction-and-annotation-bundle
required:: false
format:: markdown
storage:: system_temp
description:: Plain text extraction, XML comments, Track Changes, and reviewer metadata extracted via Pandoc.

## NN Artifact: Workspace Manifest and Lineage Record
slug:: workspace-lineage-manifest
format:: iNNfo
storage:: workspace_NN.md
description:: Central workspace lineage index recording models, sources, artifacts, and procedures.

## NN Artifact: Upstream Dependency Map
slug:: upstream-dependency-map
required:: false
format:: structured_json
storage:: system_temp
description:: Resolved mapping linking deliverable sections and numbers to upstream models or data sheets.

## NN Artifact: Four-Layer Triage Report
slug:: four-layer-triage-report
required:: false
format:: markdown
storage:: session_context
description:: Structured classification of changes into Scope, Satellite Data, Domain Truth, and Reviewer Anomalies.

## NN Artifact: User Reconciliation Decisions
slug:: user-reconciliation-decisions
format:: user_input
storage:: conversations/
description:: Provenance of human decisions regarding intent and scope.

## NN Artifact: Updated Domain Model
slug:: updated-domain-model
format:: iNNfo
storage:: models/
description:: Validated Level 3 domain model reflecting updated business truths.

# NN Tools

## NN Tools: Pandoc Converter
slug:: pandoc-converter
vendor:: John MacFarlane
category:: document_conversion
description:: Universal document converter used to produce Word deliverables and extract plain text/Markdown.

## NN Tools: iNNfo MCP Server
slug:: innfo-mcp-server
vendor:: cogNNitive
category:: deterministic_engine
description:: Model-context protocol engine for syntax validation, AST parsing, and atomic model mutations.

## NN Tools: Semantic Diff Engine
slug:: semantic-diff-engine
vendor:: git / node
category:: diff_analysis
description:: Word-level and AST-aware structural diffing engine.

## NN Tools: Engram Persistent Memory
slug:: engram-persistent-memory
vendor:: gentle-ai
category:: memory_system
description:: Cross-session persistent memory for tracking discovery notes, decisions, and session lineage.

# NN Roles

## NN Roles: Human Reviewer
slug:: human-reviewer
scope:: external
description:: Subject matter expert or stakeholder reviewing deliverables and providing editorial or domain feedback.

## NN Roles: Senior AI Architect
slug:: senior-ai-architect
scope:: internal
description:: Orchestrator agent performing forensic extraction, triaging, decision-gating, and model mutation.

## NN Roles: Workspace Owner
slug:: workspace-owner
scope:: internal
description:: Project lead making definitive decisions on business truth and approving model mutations.

# NN matrices: work-roles matrix
| Work \ Roles | Human Reviewer | Senior AI Architect | Workspace Owner |
| :--- | :---: | :---: | :---: |
| Step 0 - Dual-Emission Deliverable Generation | Informed | Responsible | Accountable |
| Step 1 - Forensic Ingestion and Attribution Extraction | Informed | Responsible | Accountable |
| Step 2 - Lineage and Upstream Dependency Mapping | Informed | Responsible | Accountable |
| Step 3 - Four-Layer Discrepancy Triaging | Informed | Responsible | Accountable |
| Step 4 - User Intent Decision Gate | Consulted | Responsible | Accountable |
| Step 5 - Upstream Model and Template Mutation | Informed | Responsible | Accountable |
| Record Editorial Cut | Informed | Responsible | Accountable |
| Step 6 - Artifact Sanitization and Lineage Registration | Informed | Responsible | Accountable |

# NN matrices: work-tools matrix
| Work \ Tools | Pandoc Converter | iNNfo MCP Server | Semantic Diff Engine | Engram Persistent Memory |
| :--- | :---: | :---: | :---: | :---: |
| Step 0 - Dual-Emission Deliverable Generation | Uses | Uses | - | - |
| Step 1 - Forensic Ingestion and Attribution Extraction | Uses | - | Uses | - |
| Step 2 - Lineage and Upstream Dependency Mapping | - | Uses | - | Uses |
| Step 3 - Four-Layer Discrepancy Triaging | - | Uses | Uses | - |
| Step 4 - User Intent Decision Gate | - | - | - | Uses |
| Step 5 - Upstream Model and Template Mutation | - | Uses | - | Uses |
| Record Editorial Cut | - | - | - | - |
| Step 6 - Artifact Sanitization and Lineage Registration | Uses | Uses | - | Uses |

# NN matrices: work-artifacts matrix
| Work \ Artifact | Review Scaffold Deliverable | Reviewed Deliverable Document | Four-Layer Triage Report | Updated Domain Model | Published Final Deliverable |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Step 0 - Dual-Emission Deliverable Generation | Creates | - | - | Reviews | Creates |
| Step 1 - Forensic Ingestion and Attribution Extraction | - | Reviews | - | - | - |
| Step 2 - Lineage and Upstream Dependency Mapping | - | Reviews | - | - | - |
| Step 3 - Four-Layer Discrepancy Triaging | - | Reviews | Creates | - | - |
| Step 4 - User Intent Decision Gate | - | - | Reviews | - | - |
| Step 5 - Upstream Model and Template Mutation | - | - | Reviews | Modifies | - |
| Record Editorial Cut | - | - | - | - | - |
| Step 6 - Artifact Sanitization and Lineage Registration | - | - | - | Validates | Creates |
