---
level: 3
parent_spec:
  name: "procedures_V_0-10-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-5-0"
title: "Package a domaiNN as a Blueprint Package Procedure"
slots:
  - { name: name, kind: value, required: true }
---

> The procedure owns the decisions and the consent; `skills-manager.js generate` owns the bytes and the throwaway verification. Nothing here computes a hash, renders copy, or writes an archive by hand — those are one reproducible engine command. Every step that runs a command records what it produced with `procedure_record`, so the run under `executions/` is the evidence of what was packaged.

# NN Procedure

## NN Procedure: Package a domaiNN as a Blueprint Package
slug:: package-a-domain-as-an-independent-blueprint
short_name:: Package a domaiNN
summary:: Consolidate what a domaiNN already declares into an owned bluepriNNt and generate a verified portable package. A package ships no samples.
inputs_required:: @domainn-directory
outputs_expected:: @package-listing; @package-report; @showcase-report
Covers one owned bluepriNNt `{name}` of this domaiNN, from its declared structure to a candidate: `<slug>_<version>.zip` and the `versions.json` that names its package, written to `<parent of the domaiNN>/_packages/<slug>/`, and a passing showcase check of that candidate. Delivering the candidate is the `publish-blueprint-package` procedure, whose gate is a completed run of this one. It starts when an owned bluepriNNt is ready to leave its authoring domaiNN as a distributable package.

### NN Work: Consolidate the Declared Structure
slug:: consolidate-the-declared-structure
step_type:: task
next:: @resolve-consolidation-conflicts
input:: @domainn-directory
output:: @consolidated-specification
output_status:: verified
tool:: @nn-mcp
executor:: agent
scope:: internal
Read the `parent_spec` chain of every model, the domaiNN's own `specs/bluepriNNts/{name}/spec_NN.md` declarations, and the fields the models actually use. The result is one Level 2 specification inside `specs/bluepriNNts/{name}/spec_NN.md` (with no `.blueprint-lock.json` entry) that declares every concept and field the package will ship — nothing is inferred from element values, because the engine refuses a property no bluepriNNt declares.

### NN Work: Resolve Consolidation Conflicts
slug:: resolve-consolidation-conflicts
step_type:: decision
next:: @confirm-the-public-story
input:: @consolidated-specification
tool:: @ai-agent
executor:: agent
scope:: internal
decision:: Two specializations declare the same concept or field differently. Which declaration wins, and is the loser dropped or renamed? The conflict is never merged silently; the author answers, and the answer is recorded as `decision` evidence.
Ask only about definitions that actually collide. A clean consolidation moves straight on.

### NN Work: Confirm the Public Story
slug:: confirm-the-public-story
step_type:: task
next:: @list-the-package
input:: @consolidated-specification
output:: @public-manifest-block
output_status:: verified
tool:: @ai-agent
executor:: agent
scope:: internal
Draft each public section in `specs/bluepriNNts/{name}/blueprint.json` — `tagline`, `problem`, `value`, `install`, `usage`, `license`, `author` — from what the domaiNN actually contains (its procedures, its artifacts, its applied changes, its concepts), then ask the author to confirm or correct each one. Package metadata lives exclusively in `blueprint.json`. No section is published unconfirmed; a blank section stays absent rather than invented.

### NN Work: List the Package
slug:: list-the-package
step_type:: task
next:: @gate-private-data
input:: @consolidated-specification
output:: @package-listing
output_status:: verified
tool:: @ai-agent
executor:: agent
scope:: internal
Print every file the archive would carry, writing nothing:

```
node ~/.agents/skills/nn-skills-lifecycle/scripts/skills-manager.js generate {name} --domain <this domaiNN> --list
```

A package carries `spec_NN.md`, `blueprint.json`, `README.md`, `procedures/`, `skills/` and `assets/`, plus the paths `blueprint.json` lists under `ship`. Any other file or folder in the bluepriNNt folder refuses the listing with `UNDECLARED_PACKAGE_PATH`: move it out, or ask the author whether it belongs under `ship`. Complete this step with `procedure_record` (`action: complete`), passing the printed listing as the `package-listing` output.

### NN Work: Gate Private Data
slug:: gate-private-data
step_type:: decision
next:: @generate-and-verify-the-package
input:: @package-listing
tool:: @ai-agent
executor:: agent
scope:: internal
decision:: Does the package contain anything that belongs to a third party — a client name, a price, a quotation, a URL, a citation to a private source?
Walk every file of the recorded listing with that question: the specification, `blueprint.json`, the procedures, the embedded skills and the assets. The author answers; the package is theirs and the responsibility for what it carries is theirs. `origin` is always stripped from published bytes, but it is not a substitute for this review. A package ships no samples, so no kNNowledge model of the domaiNN is part of it.

### NN Work: Generate and Verify the Package
slug:: generate-and-verify-the-package
step_type:: task
next:: @showcase-check
input:: @package-listing
output:: @package-report
output_status:: verified
tool:: @ai-agent
executor:: agent
scope:: internal
Run the engine generator:

```
node ~/.agents/skills/nn-skills-lifecycle/scripts/skills-manager.js generate {name} --domain <this domaiNN> [--out <dir>]
```

It builds the package from `specs/bluepriNNts/{name}/` alone (the domaiNN's kNNowledge models are never read), computes `contents[]` SHA-256 digests, renders `README.md` from `public`, strips `origin`, and packs a deterministic store-only ZIP (`<slug>_<version>.zip`).

Before writing anything to `--out` (default `<parent of the domaiNN>/_packages/<slug>/`), it installs the archive into a throwaway domaiNN created with `init_domain` outside any git repository, creates one probe instance per distributed concept declared by the spec, and runs `check_domain`. Only when all checks pass does it write `<slug>_<version>.zip` and `versions.json` (`{ "name", "versions": [ { "version", "file", "digest" } ] }`, oldest first, `digest` = `sha256:` over the archive bytes) and remove the throwaway domaiNN. On failure nothing is written and the throwaway domaiNN is kept on disk for inspection; record the failure with `procedure_record` (`action: fail`) and the printed code.

Complete this step with `procedure_record` (`action: complete`), passing the `package-report` output: the archive path, its `sha256:` digest and the file count the command printed. `publish` matches that digest against the candidate archive, so record it exactly as printed.

### NN Work: Showcase Check
slug:: showcase-check
step_type:: decision
input:: @package-report
output:: @showcase-report
output_status:: verified
tool:: @ai-agent
executor:: human
scope:: internal
decision:: Installed into the showcase domaiNN, does the candidate show every concept of `{name}` working as its public copy promises?
Install the candidate archive into the showcase domaiNN through the consumer's door, then open its console with the author:

```
node ~/.agents/skills/nn-skills-lifecycle/scripts/skills-manager.js install --blueprint-file <archive from the package-report> --blueprints-dir <showcase domaiNN>/specs/bluepriNNts --replace
```

This is the review gate: the author answers, not the agent. On a pass, complete this step with `procedure_record` (`action: complete`, `finish: true`), passing the `showcase-report` output: the showcase domaiNN path, the archive digest it was checked with, and what the author confirmed. On a fail, record `procedure_record` (`action: fail`) with what the author saw; fix the bluepriNNt, bump its version and start a new run. Only a completed run lets `publish` deliver the candidate.

# NN Tools

## NN Tools: nn-mcp
slug:: nn-mcp
scope:: internal
The iNNfo MCP server: `procedure_start`, `procedure_record` and the tools that read the domaiNN.

## NN Tools: AI Agent
slug:: ai-agent
scope:: internal
The agent running the procedure, which runs `skills-manager.js` and asks the author.

# NN Artifact

## NN Artifact: Package Listing
slug:: package-listing
kind:: file
verify:: human
summary:: The paths `generate --list` printed: every file the archive carries.

## NN Artifact: Package Report
slug:: package-report
kind:: file
verify:: human
summary:: The archive path, its digest and its file count, as `generate` printed them.

## NN Artifact: Showcase Report
slug:: showcase-report
kind:: file
verify:: human
summary:: The showcase domaiNN, the archive digest it was checked with, and what the author confirmed.

## NN Artifact: domaiNN Directory
slug:: domainn-directory
kind:: file
at:: domaiNN_NN.md
required:: false
summary:: The authoring domaiNN this run packages from.

## NN Artifact: Consolidated Specification
slug:: consolidated-specification
kind:: file
at:: specs/bluepriNNts/{name}/spec_NN.md
required:: false
summary:: The owned bluepriNNt's specification, declaring every concept and field the package ships.

## NN Artifact: Public Manifest Block
slug:: public-manifest-block
kind:: file
at:: specs/bluepriNNts/{name}/blueprint.json
required:: false
summary:: The `public` sections of `blueprint.json`, each confirmed by the author.
