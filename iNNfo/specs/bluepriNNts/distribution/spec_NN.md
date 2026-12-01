---
spec_version: "V_0-5-0"
spec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/distribution/spec_NN.md"
level: 2
parent_spec:
  name: "iNNfo_V_0-6-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-6-0_NN.md"
blueprint_version: "V_0-2-6"
title: "Distribution App"
relationship_types:
  hierarchy:
    enabled: true
    via: "index block"
  evaluable_matrix:
    enabled: false
  graph_edge:
    enabled: false
  sequence:
    enabled: false
procedures:
  - id: "package-a-domain-as-an-independent-blueprint"
    name: "Package a domaiNN as an Independent Blueprint"
    path: "procedures/package_domain_as_blueprint_procedures_NN.md"
---

# NN index

* [[Package]]

# NN Concept Definition

## NN Concept Definition: Package
icon:: package
type:: text
color:: blue
weight:: 100

# NN Field Definition

## NN Field Definition: package_name
concept:: Package
type:: string
description:: The name a consumer installs; it is also the package folder name.

## NN Field Definition: package_version
concept:: Package
type:: string
description:: The version of the package that was produced, in the V_x-y-z shape.

## NN Field Definition: package_license
concept:: Package
type:: string
description:: The SPDX identifier published with the package.

## NN Field Definition: package_author
concept:: Package
type:: string
description:: The person or organisation that publishes the package.

# NN Matrix Definition

# Distribution Template

## Turning the structure a domaiNN already declares into one portable package

## Philosophy

A domaiNN that solved a problem already carries the blueprint of how it solved it: its models declare a parent specification, its `specs/` folder holds the specializations it grew, and every field its elements use is declared somewhere. Distribution is therefore **consolidation, not invention** — the procedure reads what is already declared and assembles it into one self-contained package. Nothing is inferred from element values, because the engine refuses a property no blueprint declares.

The package is also the unit of publication. It carries its Level 2 specification, its procedures, its embedded skills, its samples, its rendered README and one manifest; a consumer receives one file and needs neither a repository nor this domaiNN.

## Objectives

- Produce one portable archive from a domaiNN without network access and without deciding where it will be published.
- Keep the public copy and the package contents derived from a single manifest, so the README and any future landing page cannot drift.
- Keep the source domaiNN out of every published byte, while still recording where the package came from.
- Ship samples that exercise the schema instead of decorating it.

## Specification

### Concepts

| Concept | Type | Purpose |
|---|---|---|
| **Package** | `text` | The record of what this domaiNN published, and of the theme its samples were rebuilt from |

### Fields

| Field | Concept | Type | Purpose |
|---|---|---|---|
| `package_name` | Package | `string` | Install name of the package |
| `package_version` | Package | `string` | Version produced by the last build |
| `package_license` | Package | `string` | SPDX identifier |
| `package_author` | Package | `string` | Publisher |

### Relationship Types

| Type | Enabled | Representation |
|---|---|---|
| Hierarchy | ✅ | index block (wikilinks) |
| Evaluable matrix | ❌ | Not applicable |
| Graph edge | ❌ | Not applicable |
| Sequence | ❌ | Not applicable |

## Package contract

The package is a directory whose root is `spec_NN.md`, `blueprint.json`, `README.md`, `procedures/`, `samples/` and `skills/`. `blueprint.json` is the only manifest: `name`, `version`, `format_version`, `license`, `author`, `public`, `contents`, and optionally `origin` and `distribution_url`.

- `contents` lists every **authored** file with the `sha256` of its bytes, plus `README.md` with the `sha256` of its rendered bytes, so an installer can verify the README before installing it. `blueprint.json` cannot carry the hash of its own bytes, so it is expected without being listed.
- `public` holds the copy a reader sees: `tagline`, `problem`, `value`, `install`, `usage`. The `README.md` and any landing page are renders of it.
- `origin` records the `domain`, `blueprint_version`, `domain_commit` and `extracted_at` the package came from. It is private: renderers project it away, `--strip-origin` removes it for hand-off, and a published archive never carries it.
- `distribution_url` appears only when the package is published; a package built offline has none.

## Published tree

A published package is a directory, not a page. Its structure is already the one this blueprint defines, so a publisher who is compliant has nothing left to say, and an agent needs no instruction document from them: it needs to know where the package is and let the installer resolve the rest.

| File | Purpose |
|---|---|
| `versions.json` | The only machine file: what versions exist, which archive carries each, and the pin. |
| `<name>_<version>.zip` | One archive per listed version, with the structure above. |
| `index.html` | Optional human page. It is a render of the manifest, never a second contract. |

`versions.json` is `{ "versions": [ { "version", "file", "digest" } ] }`, oldest first because the list is the history of the base. Position does not decide what installs: the installer and every other reader take the **highest version whose digest verifies**, which one the file lists first is immaterial. `digest` is `sha256:<hex>` over the archive's own bytes. Publishing a version adds its entry, or replaces the entry of the same version, and keeps every other one: the list is the history of the base, and one base publishes one package.

`digest` replaces the 40-character git commit a repository-published blueprint pins: a publisher on a static host has no commit to name, so the pin is the content itself. A version that declares no digest cannot be curated, and the builder refuses to publish one.

There is no `/use` document and no required `llms.txt`. A predictable tree plus one machine file is the whole contract.

## Template

### Level 3 Model Template

```yaml
---
level: 3
parent_spec:
  name: "distribution"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/distribution/spec_NN.md"
knowledge_version: "V_x-y-z"
title: "<domaiNN> Distribution"
---

# NN index
* [[Package]]

# NN Package

package_name:: <name>
package_version:: V_0-1-0
package_license:: MIT
package_author:: <author>
```

## Examples

A package produced from a domaiNN that models music bands declares `music-bands` / `V_0-1-0`, ships three procedures and one embedded skill, and carries an `origin` naming the domaiNN it came from. Its README renders the tagline the author confirmed; it does not mention that domaiNN.

# Concept Guidance Documentation

## Package

### Summary
The record of one distribution build: what was published, under which version and license, and by whom.

### Description
The `Package` concept is the only concept this template declares, and it is optional in practice: a domaiNN may package itself without ever recording the result in its own knowledge. It exists so a domaiNN that ships repeatedly can keep the published name, version, license and author in one element instead of in the README.
