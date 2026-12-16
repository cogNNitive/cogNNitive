---
level: 3
parent_spec:
  name: "procedures_V_0-13-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-6-0"
title: "Package a domaiNN as a Blueprint Package Procedure"
slots:
  - name: name
    kind: value
    required: true
    type: string
    label: Owned bluepriNNt name
    description: Folder name of the owned bluepriNNt under specs/bluepriNNts/ to package.
---

> The procedure owns the decisions and the consent; `skills-manager.js generate` owns the bytes and the throwaway verification. Nothing here computes a hash, renders copy, or writes an archive by hand — those are one reproducible command. Every step records its outputs with `procedure_record`, so the closed run under `runs/` is the gate evidence `publish` reads.

# NN Procedure

## NN Procedure: Package a domaiNN as a Blueprint Package
slug:: package-a-domain-as-an-independent-blueprint
short_name:: Package a domaiNN
category:: transformation
summary:: Consolidate what a domaiNN already declares into an owned bluepriNNt, review privacy and public copy, generate a verified archive, and pass a showcase check.
tags:: [procedure, domain, blueprint, packaging, release]

Covers one owned bluepriNNt `{name}` from its declared structure to a verified candidate archive (`<slug>_<version>.zip` and `versions.json`) and a passing showcase check. It does not cover delivering the candidate, which `publish-a-blueprint-package` owns using a completed run of this procedure as its gate. A run starts when an owned bluepriNNt is ready to leave its authoring domaiNN as a distributable package.

### NN Step: Consolidate the Declared Structure
slug:: consolidate-the-declared-structure
step_type:: task
next:: @resolve-consolidation-conflicts
input:: domaiNN_NN.md
output:: @consolidated-specification
tool:: @nn-mcp
executor:: agent
max_attempts:: 3

Read the `parent_spec` chain of every model, the owned `specs/bluepriNNts/{name}/spec_NN.md`, and the fields used by its models. Consolidate every concept and field the package ships into `specs/bluepriNNts/{name}/spec_NN.md` with no `.blueprint-lock.json` entry.

### NN Step: Resolve Consolidation Conflicts
slug:: resolve-consolidation-conflicts
step_type:: decision
next:: [clean → @confirm-the-public-story, revise → @consolidate-the-declared-structure]
input:: @consolidated-specification
tool:: @console
executor:: human
decision:: Are all concept and field declarations conflict-free, or must colliding declarations be resolved first?

Review any concept or field declarations that collide across specializations. Record `clean` when no conflict remains, or `revise` to return to consolidation and apply the author's resolution. This decision is performed by the bluepriNNt author.

### NN Step: Confirm the Public Story
slug:: confirm-the-public-story
step_type:: task
next:: @list-the-package
input:: @consolidated-specification
output:: @public-manifest-block
tool:: @ai-agent
executor:: agent

Draft the public sections of `specs/bluepriNNts/{name}/blueprint.json` (`tagline`, `problem`, `value`, `install`, `usage`, `license`, `author`) from what the domaiNN actually contains. Confirm every section with the author and leave unconfirmed fields absent rather than invented.

### NN Step: List the Package
slug:: list-the-package
step_type:: task
next:: @gate-private-data
input:: @consolidated-specification
output:: @package-listing
tool:: @ai-agent
executor:: agent

Run `node ~/.agents/skills/nn-skills-lifecycle/scripts/skills-manager.js generate {name} --domain <domaiNN> --list` to print every file the archive will carry without writing anything. Resolve any `UNDECLARED_PACKAGE_PATH` refusal by removing stray files or declaring them under `ship`, then record the printed listing on `@package-listing`.

### NN Step: Gate Private Data
slug:: gate-private-data
step_type:: decision
next:: [clear → @generate-and-verify-the-package, redact → @consolidate-the-declared-structure]
input:: @package-listing
tool:: @console
executor:: human
decision:: Is every file in the recorded package listing free of private third-party data, or does something require redaction?

Inspect the spec, `blueprint.json`, procedures, embedded skills, and assets listed in `@package-listing` for client names, prices, quotations, private URLs, or private citations. Record `clear` when nothing private remains, or `redact` to scrub the package and re-list. This decision is performed by the bluepriNNt author.

### NN Step: Generate and Verify the Package
slug:: generate-and-verify-the-package
step_type:: task
next:: @showcase-check
input:: @package-listing
output:: @package-report
tool:: @ai-agent
executor:: agent

Run `node ~/.agents/skills/nn-skills-lifecycle/scripts/skills-manager.js generate {name} --domain <domaiNN> [--out <dir>]`, which builds the deterministic ZIP, tests installation in a throwaway domaiNN, and writes `versions.json` only on success. Record the exact printed archive path, `sha256:` digest, and file count on `@package-report`, or record `action: fail` with the printed error code.

### NN Step: Showcase Check
slug:: showcase-check
step_type:: decision
input:: @package-report
output:: @showcase-report
tool:: @console
executor:: human
decision:: Installed into the showcase domaiNN, does the candidate show every concept of {name} working as its public copy promises?

Install the candidate archive from `@package-report` into the showcase domaiNN with `skills-manager.js install --blueprint-file <archive> --blueprints-dir <showcase>/specs/bluepriNNts --replace` and open its console. Record `pass` with `@showcase-report` and `finish: true` when the author confirms every concept works, or record `action: fail` with the findings. This review is performed by the bluepriNNt author.

# NN Tools

## NN Tools: nn-mcp
slug:: nn-mcp
The cogNNitive MCP server providing `procedure_start`, `procedure_record`, and domain inspection tools.

## NN Tools: Console
slug:: console
The domaiNN console where the author reviews conflicts, privacy gates, and the showcase domaiNN.

## NN Tools: AI Agent
slug:: ai-agent
The agent running `skills-manager.js`, recording run outputs, and presenting gates to the author.

# NN Artifact

## NN Artifact: Consolidated Specification
slug:: consolidated-specification
kind:: file
at:: specs/bluepriNNts/{name}/spec_NN.md
required:: false
The owned bluepriNNt specification declaring every concept and field the package ships.

## NN Artifact: Public Manifest Block
slug:: public-manifest-block
kind:: file
at:: specs/bluepriNNts/{name}/blueprint.json
required:: false
The author-confirmed public metadata sections of `blueprint.json`.

## NN Artifact: Package Listing
slug:: package-listing
kind:: file
at:: runs/{run}/outputs/package-listing/package-listing.md
verify:: human
The exact file listing printed by `skills-manager.js generate --list`.

## NN Artifact: Package Report
slug:: package-report
kind:: file
at:: runs/{run}/outputs/package-report/package-report.md
verify:: human
The archive path, `sha256:` digest, and file count printed by `skills-manager.js generate`.

## NN Artifact: Showcase Report
slug:: showcase-report
kind:: file
at:: runs/{run}/outputs/showcase-report/showcase-report.md
verify:: human
The showcase domaiNN path, verified archive digest, and author confirmation notes.
