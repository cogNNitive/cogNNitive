---
level: 3
parent_spec:
  name: "procedures_V_0-9-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Package a domaiNN as an Independent Blueprint Procedure"
---

> The procedure owns the decisions and the consent; `scripts/build-package.cjs` owns the bytes. Nothing here computes a hash, renders copy or writes an archive by hand — those are one command, and the command is reproducible.

# NN Procedure

## NN Procedure: Package a domaiNN as an Independent Blueprint
slug:: package-a-domain-as-an-independent-blueprint
short_name:: Package a domaiNN
summary:: Consolidate what the domaiNN already declares into one portable package.
inputs_required:: @domaiNN-directory
outputs_expected:: @blueprint-package-archive
Covers one domaiNN directory from its declared structure to a portable blueprint package. It does not cover publishing the package, which stays a later and separate decision. It starts when a domaiNN is ready to leave its author's repository as a distributable blueprint.

### NN Work: Consolidate the Declared Structure
slug:: consolidate-the-declared-structure
step_type:: task
next:: @resolve-consolidation-conflicts
input:: @domaiNN-directory
output:: @consolidated-specification
output_status:: verified
tool:: @innfo-mcp
executor:: agent
scope:: internal
Read the `parent_spec` chain of every model, the domain's own `specs/*_spec_NN.md` specializations, and the fields the models actually use. The result is one Level 2 specification that declares every concept and field the package will ship — nothing is inferred from element values, because the engine refuses a property no blueprint declares.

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
next:: @choose-the-sample-theme
input:: @consolidated-specification
output:: @public-manifest-block
output_status:: verified
tool:: @ai-agent
executor:: agent
scope:: internal
Draft each public section — `tagline`, `problem`, `value`, `install`, `usage` — from what the domaiNN actually contains (its procedures, its artifacts, its applied changes, its concepts), then ask the author to confirm or correct each one. No section is published unconfirmed; a blank section stays absent rather than invented.

### NN Work: Choose the Sample Theme
slug:: choose-the-sample-theme
step_type:: decision
next:: @rebuild-the-samples
input:: @consolidated-specification
tool:: @ai-agent
executor:: agent
scope:: internal
decision:: Which theme or use case should the samples illustrate? Default to a neutral theme unrelated to the source domaiNN.
The samples keep the shape of two or three real elements and discard every value, so this answer decides only what the invented values describe.

### NN Work: Rebuild the Samples
slug:: rebuild-the-samples
step_type:: task
next:: @gate-private-data
input:: @consolidated-specification
output:: @sample-set
output_status:: verified
tool:: @ai-agent
executor:: agent
scope:: internal
Write `samples/` with the shape of real elements and values from the chosen theme. Coverage is mandatory: at least one element per concept, every conditional field exercised, and every option of every `select` field present. A sample set that misses one of those does not ship.

### NN Work: Gate Private Data
slug:: gate-private-data
step_type:: decision
next:: @build-the-package
input:: @sample-set
tool:: @ai-agent
executor:: agent
scope:: internal
decision:: Does the package contain anything that belongs to a third party — a client name, a price, a quotation, a URL, a citation to a private source?
Walk the samples, the procedures and the specification with that question. The author answers; the package is theirs and the responsibility for what it carries is theirs. `origin` records the source domaiNN in the manifest and is never rendered, but it is not a substitute for this review.

### NN Work: Build the Package
slug:: build-the-package
step_type:: task
next:: @verify-the-package
input:: @sample-set
output:: @blueprint-package-archive
output_status:: verified
tool:: @ai-agent
executor:: agent
scope:: internal
Run the builder from the embedded skill:

```
node <skill-dir>/scripts/build-package.cjs <package-dir> [--strip-origin]
```

It hashes every authored file into `contents`, renders `README.md` from `public`, keeps `origin` inside the manifest, and writes `<name>_<version>.zip` beside the package. The same command with `--check` reports staleness instead of writing.

### NN Work: Verify the Package
slug:: verify-the-package
step_type:: task
input:: @blueprint-package-archive
output:: @verified-package
output_status:: verified
tool:: @innfo-mcp
executor:: agent
scope:: internal
Confirm the archive carries its specification, procedures, embedded skills and samples, and that `--check` reports the package fresh. A package that fails here is rebuilt, never patched: the manifest and the bytes are one artifact.
