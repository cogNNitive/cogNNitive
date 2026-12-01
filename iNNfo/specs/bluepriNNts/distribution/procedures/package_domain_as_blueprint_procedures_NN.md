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
outputs_expected:: @blueprint-package-archive; @published-tree
Covers one domaiNN directory from its declared structure to a portable blueprint package and the predictable tree that makes it installable by URL. Publishing — where the tree lives and who may read it — stays the author's separate decision. It starts when a domaiNN is ready to leave its author's repository as a distributable blueprint.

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

It hashes every authored file into `contents`, renders `README.md` from `public` and lists it in `contents` with the hash of the rendered bytes, keeps `origin` inside the manifest, and writes `<name>_<version>.zip` beside the package. The same command with `--check` reports staleness instead of writing.

### NN Work: Verify the Package
slug:: verify-the-package
step_type:: task
next:: @publish-the-tree
input:: @blueprint-package-archive
output:: @verified-package
output_status:: verified
tool:: @innfo-mcp
executor:: agent
scope:: internal
Confirm the archive carries its specification, procedures, embedded skills and samples, and that `--check` reports the package fresh. A package that fails here is rebuilt, never patched: the manifest and the bytes are one artifact.

### NN Work: Publish the Tree
slug:: publish-the-tree
step_type:: task
input:: @verified-package
output:: @published-tree
output_status:: verified
tool:: @ai-agent
executor:: agent
scope:: internal
Emit the published tree:

```
node <skill-dir>/scripts/build-package.cjs <package-dir> --publish <base-dir>
```

It writes `<name>_<version>.zip` and `versions.json` into `<base-dir>` and prints the digest it recorded. The archive never carries `origin`, with or without `--strip-origin`; the package's own `blueprint.json` keeps it. A `versions.json` already in `<base-dir>` keeps every version it lists: this version's entry is added, or replaced when it was published before, and a file the builder cannot read stops the publish instead of being overwritten. `versions.json` is the only machine file: `{ "version", "file", "digest" }` per version, oldest first because the list is the base's history, where `digest` is `sha256:` over the archive's own bytes. Order is not a selection rule: readers take the highest version whose digest verifies, so nothing depends on which entry comes last.

Nothing else is generated. The package's structure is already defined by this blueprint, so there is no per-publisher instruction document, no `/use` page and no required `llms.txt`; an agent that knows the base URL reads `versions.json` and lets the installer resolve the rest. A human landing page is optional and, when present, is a render of the manifest.

`digest` is what makes the package curable: a publisher on a static host has no git commit to pin, so the content is the pin. The builder refuses to publish a version it cannot digest. The same command with `--check` reports a stale tree and writes nothing, neither into `<base-dir>` nor into the package.
