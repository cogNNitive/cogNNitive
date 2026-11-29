---
level: 3
parent_spec:
  name: "procedures_V_0-9-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-3-0"
title: "Generate Docsify Suite Procedure"
---

# NN Procedure

## NN Procedure: Generate Complete Docsify Suite
slug:: generate-complete-docsify-suite
short_name:: Generate Docsify suite
summary:: Standard procedure to parse a documentation model, validate source markdown paths, and compile Docsify navigation (_sidebar.md, _navbar.md) and AI indexes (llms.txt, ai-index.yaml).
inputs_required:: @documentation-model
outputs_expected:: @verified-documentation-suite

Compiles one documentation model into the Docsify navigation files and the AI indexes. It does not cover writing the pages the model points to. It starts when the documentation model changes or a site build is triggered.

### NN Work: Verify Documentation Model
slug:: verify-documentation-model
step_type:: task
next:: @audit-source-markdown-files
condition:: Execution begins
input:: @documentation-model
output:: @validated-model-ast
output_status:: verified
tool:: @innfo-core-validator
executor:: agent
scope:: internal
Verify that documentation_NN.md conforms to documentation_V_0-2-0 and declares valid DocSite, Section, Page, NavbarItem and Asset concepts.

### NN Work: Audit Source Markdown Files
slug:: audit-source-markdown-files
step_type:: task
next:: @compile-sidebar-markdown
condition:: Model syntax is valid
input:: @validated-model-ast
output:: @file-audit-report
output_status:: verified
tool:: @docsify-suite-generator-script
executor:: agent
scope:: internal
Inspect every Page element in the model. Verify that the file its source field names exists on the local filesystem.

### NN Work: Compile Sidebar Markdown
slug:: compile-sidebar-markdown
step_type:: task
next:: @compile-navbar-markdown
condition:: All source files exist
input:: @file-audit-report
output:: @docsify-sidebar
output_status:: verified
tool:: @docsify-suite-generator-script
executor:: agent
scope:: internal
Walk the Sections and Pages in their order. Write one Markdown list item per page into _sidebar.md, with its label and its route.

### NN Work: Compile Navbar Markdown
slug:: compile-navbar-markdown
step_type:: task
next:: @compile-ai-summary-and-index
condition:: Sidebar generation complete
input:: @validated-model-ast
output:: @docsify-navbar
output_status:: verified
tool:: @docsify-suite-generator-script
executor:: agent
scope:: internal
Walk the NavbarItem entities in their order. Format each as a top-level navigation link or a dropdown menu in _navbar.md.

### NN Work: Compile AI Summary and Index
slug:: compile-ai-summary-and-index
step_type:: task
next:: @verify-output-suite
condition:: Navbar generation complete
input:: @validated-model-ast
output:: @ai-index-and-llm-summary
output_status:: verified
tool:: @docsify-suite-generator-script
executor:: agent
scope:: internal
Compile the DocSite descriptions, the Sections and the Page summaries into llms.txt and ai-index.yaml.

### NN Work: Verify Output Suite
slug:: verify-output-suite
step_type:: task
condition:: All artifacts written
input:: @docsify-sidebar
output:: @verified-documentation-suite
output_status:: verified
tool:: @docsify-runtime-checker
executor:: agent
scope:: internal
Check that the generated _sidebar.md and _navbar.md are non-empty and well formed. Confirm that every route matches the site and that no link is dead.

# NN Artifact

## NN Artifact: Documentation Model
slug:: documentation-model
type:: spec
format:: markdown
Authoritative level-3 model file (documentation_NN.md) conforming to the documentation template.

## NN Artifact: Validated Model AST
slug:: validated-model-ast
type:: data
format:: json
Parsed in-memory AST representing the documentation entities and field relationships.

## NN Artifact: File Audit Report
slug:: file-audit-report
type:: log
format:: text
Filesystem resolution status confirming every source markdown file is present.

## NN Artifact: Docsify Sidebar
slug:: docsify-sidebar
type:: config
format:: markdown
The generated _sidebar.md file consumed by Docsify to render the navigation menu.

## NN Artifact: Docsify Navbar
slug:: docsify-navbar
type:: config
format:: markdown
The generated _navbar.md file consumed by Docsify to render the top header navigation bar.

## NN Artifact: AI Index and LLM Summary
slug:: ai-index-and-llm-summary
type:: config
format:: markdown
The generated llms.txt and ai-index.yaml files consumed by AI agents and LLMs.

## NN Artifact: Verified Documentation Suite
slug:: verified-documentation-suite
type:: report
format:: status
Confirmation of clean navigation tree without dead links or missing routes.

# NN Tools

## NN Tools: iNNfo Core Validator
slug:: innfo-core-validator
scope:: internal
The iNNfo validator (nn-core, behind the MCP validate tools) that checks the documentation model against its bluepriNNt.

## NN Tools: Docsify Suite Generator Script
slug:: docsify-suite-generator-script
scope:: internal
The generator that reads a documentation model and writes _sidebar.md, _navbar.md, llms.txt and ai-index.yaml.

## NN Tools: Docsify Runtime Checker
slug:: docsify-runtime-checker
scope:: internal
The check that the generated navigation files are non-empty, well formed and free of dead links.
