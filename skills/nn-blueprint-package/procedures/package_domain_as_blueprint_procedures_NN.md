---
level: 3
parent_spec:
  name: "procedures_V_0-9-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-2-0"
title: "Package a domaiNN as an Independent Blueprint Procedure"
---

> The procedure owns the decisions and the consent; `skills-manager.js publish` owns the bytes and the throwaway verification. Nothing here computes a hash, renders copy, or writes an archive by hand — those are one reproducible engine command.

# NN Procedure

## NN Procedure: Package a domaiNN as an Independent Blueprint
slug:: package-a-domain-as-an-independent-blueprint
short_name:: Package a domaiNN
summary:: Consolidate what a domaiNN already declares into an owned bluepriNNt and publish a verified portable package.
inputs_required:: @domaiNN-directory
outputs_expected:: @blueprint-package-archive; @published-tree
Covers one domaiNN directory from its declared structure to a portable bluepriNNt package and the predictable tree (`<slug>_<version>.zip` + `versions.json`) that makes it installable by file or URL. Publishing — where the tree lives and who may read it — stays the author's separate decision. It starts when an owned bluepriNNt is ready to leave its origin domaiNN as a distributable package.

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
Read the `parent_spec` chain of every model, the domaiNN's own `specs/bluepriNNts/<name>/spec_NN.md` declarations, and the fields the models actually use. The result is one Level 2 specification inside `<domain>/specs/bluepriNNts/<name>/spec_NN.md` (with no `.blueprint-lock.json` entry) that declares every concept and field the package will ship — nothing is inferred from element values, because the engine refuses a property no bluepriNNt declares.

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
Draft each public section in `<domain>/specs/bluepriNNts/<name>/blueprint.json` — `tagline`, `problem`, `value`, `install`, `usage`, `license`, `author` — from what the domaiNN actually contains (its procedures, its artifacts, its applied changes, its concepts), then ask the author to confirm or correct each one. Package metadata lives exclusively in `blueprint.json`. No section is published unconfirmed; a blank section stays absent rather than invented.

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
Write compact kNNowledge sample models in the domaiNN referencing the owned bluepriNNt with the shape of real elements and values from the chosen theme. Coverage should exercise every concept, conditional field, and `select` option declared by the specification.

### NN Work: Gate Private Data
slug:: gate-private-data
step_type:: decision
next:: @publish-and-verify-the-package
input:: @sample-set
tool:: @ai-agent
executor:: agent
scope:: internal
decision:: Does the package contain anything that belongs to a third party — a client name, a price, a quotation, a URL, a citation to a private source?
Walk the samples, the procedures, the embedded skills, and the specification with that question. The author answers; the package is theirs and the responsibility for what it carries is theirs. `origin` is always stripped from published bytes, but it is not a substitute for this review.

### NN Work: Publish and Verify the Package
slug:: publish-and-verify-the-package
step_type:: task
input:: @sample-set
output:: @published-tree
output_status:: verified
tool:: @ai-agent
executor:: agent
scope:: internal
Run the engine publisher:

```
node ~/.agents/skills/nn-skills-lifecycle/scripts/skills-manager.js publish <name> --domain <dir> [--out <base-dir>]
```

It builds the package from `<domain>/specs/bluepriNNts/<name>/` and the domaiNN's compact kNNowledge samples, computes `contents[]` SHA-256 digests, renders `README.md` from `public`, strips `origin`, and packs a deterministic store-only ZIP (`<slug>_<version>.zip`).

Before writing anything to `--out` (default `<parent of --domain>/_packages/`), it installs the archive into a throwaway domaiNN created with `init_domain` outside any git repository, validates every packaged sample with `validate_knowledge`, creates one probe instance per distributed concept declared by the spec, and runs `check_domain`. Only when all checks pass does it write `<slug>_<version>.zip` and `versions.json` (`{ "versions": [ { "version", "file", "digest" } ] }`, oldest first, `digest` = `sha256:` over the archive bytes) and remove the throwaway domaiNN. On failure nothing is written and the throwaway domaiNN is kept on disk for inspection.

Nothing else is generated. There is no per-publisher instruction document, no `/use` page, and no required `llms.txt`; an agent that knows the base URL reads `versions.json` and lets the installer resolve the rest. `digest` is what makes the package verifiable on any static host.
