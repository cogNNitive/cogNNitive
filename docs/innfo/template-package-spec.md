# bluepriNNt Package Structure Specification

This document specifies the standard directory structure, asset organization, resolution rules, and composition semantics for **Level 2 bluepriNNt packages** across the `cogNNitive` ecosystem.

---

## 1. Directory Layout

A Level 2 bluepriNNt package consolidates a blueprint specification alongside its associated samples, SOP procedures, and agent skills into a single directory tree. In this repository the layout is flat (the version lives in the spec frontmatter as `blueprint_version`, not in a directory segment):

```
iNNfo/specs/bluepriNNts/<blueprint-name>/
├── spec_NN.md                # Canonical L2 blueprint spec document
├── samples/                  # Sample L3 kNNowledge files instantiating this bluepriNNt
├── procedures/               # Bundled SOP procedure spec files (*_NN.md)
└── skills/<skill-name>/      # Embedded agent skills (SKILL.md, scripts/, references/, test/)
```

### Path Conventions
- `<blueprint-name>`: Lowercase identifier of the bluepriNNt (e.g. `business`, `projects`, `organization`).
- Version: the `blueprint_version` frontmatter field of `spec_NN.md` (e.g. `V_0-5-0`). Resolvers that hydrate a package remotely store it under a `<version>/` directory.
- Main Spec File: `spec_NN.md`.

---

## 2. Asset Subdirectories

### `samples/`
Contains sample Level 3 kNNowledge files (`*.md`) that instantiate the parent bluepriNNt package. These serve as authoritative reference documents for visual preview, automated testing, and agent scaffolding context.

### `procedures/`
Contains Standard Operating Procedure (SOP) spec files (`*_procedures_NN.md`). Procedures declared in the bluepriNNt frontmatter under `procedures:` reference paths relative to this package directory or domaiNN root:

```yaml
procedures:
  - id: "relevar-vivienda"
    name: "Relevamiento de Vivienda"
    path: "procedures/relevamiento_vivienda_NN.md"
```

### `skills/`
Contains agent skills embedded in the package, one folder per skill (`skills/<skill-name>/SKILL.md` plus its scripts, references and tests). The folder name is the skill identity. `list_blueprint_skills` discovers these folders and returns each one with `embedded: true` and a resolved absolute `path`. Installing the bluepriNNt projects each embedded skill into the user's skills directory (`~/.agents/skills/<skill-name>/`), and any change under `skills/**` requires a `blueprint_version` bump of the owning package. Embedded skills must be text-only, because remote hydration writes UTF-8.

Skills that live outside the package are declared in frontmatter under `skills:`. They are **referenced**, not vendored: they are fetched at install time from their upstream repo, so each entry MUST pin a `commit` (40-hex) and declare a `license` (SPDX):

```yaml
skills:
  - name: "external-thing"
    repo: "owner/repo"
    path: "skills/external-thing"
    commit: "9f2c1a…40-hex…"
    license: "MIT"
```

**Guarantee tiers.** An `embedded` skill (vendored under `skills/`) is curated by the maintainer and guaranteed by the package version. A `referenced` external skill gets a **bounded** guarantee only: reproducible (the pinned `commit`) and license-declared. cogNNitive does **not** vouch for a referenced skill's author. Install it with `skills-manager install-external --name … --repo … --path … --commit …`.

---

## 3. Frontmatter Schema & Composition Syntax

bluepriNNt frontmatter in `spec_NN.md` declares metadata, additive `includes`, explicit `alias` maps, bundled `procedures`, and attached `skills`:

```yaml
---
level: 2
spec_version: "V_0-5-0"
title: "Composite Business & Project Spec"
parent_spec:
  name: "iNNfo_V_0-5-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-5-0_NN.md"
includes:
  - name: "business"
    url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/business/spec_NN.md"
    alias:
      concepts:
        "Task": "BusinessTask"
      fields:
        "Item.status": "Item.business_status"
  - name: "projects"
    url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/projects/spec_NN.md"
    alias:
      concepts:
        "Task": "ProjectTask"
procedures:
  - id: "audit-process"
    name: "Audit Process"
    path: "procedures/audit_NN.md"
skills:
  - name: "nn-audit"
    repo: "cogNNitive/cogNNitive-web"
    path: "skills/nn-audit"
    commit: "9f2c1a…40-hex…"
    license: "MIT"
---
```

---

## 4. Multi-Tier Resolution Order

When resolving a bluepriNNt package by name and optional version, `nn-mcp` searches across four local tiers in order:

1. **DomaiNN Package Directory**: `./specs/bluepriNNts/<name>/<version>/`
2. **DomaiNN Flat Fallback**: `./specs/bluepriNNts/<name>/spec_NN.md` or `./specs/`
3. **Global User Cache**: `~/.agents/bluepriNNts/<name>/<version>/`
4. **Installed Skills Directory**: `~/.agents/skills/*/specs/bluepriNNts/<name>/<version>/`

### Immutability & Hydration
- Remote package downloads write to temporary staging directories (`specs/bluepriNNts/<name>/.staging-<pid>-<time>/`) and perform atomic rename operations to guarantee write completeness.
- Hydrated packages are **write-once immutable**: once a versioned package directory exists, existing contents are preserved without redundant re-downloads or overwrites.

---

## 5. Transitive Discovery & Collision Safety

- **Transitive Discovery**: Invoking `list_blueprint_procedures` or `list_blueprint_skills` recursively traverses composite `includes` and `parent_spec` trees up to a maximum depth of 10. Skills are deduplicated by `name`. Procedures are not dropped on an `id` clash: every definition is returned with a `status`, the nearest package `selected` and each loser `shadowed` with `shadowed_by` naming the winner. With a `path` (a document or scope directory) the listing is scope-aware, ordered model > nearest scope > ... > root (including the root `procedures/`) > the bluepriNNt package, and is bound to the server domain root.
- **Composition Collision Safety**: When composing peer bluepriNNts via `includes`, duplicate concept or field names must be explicitly renamed via frontmatter `alias` maps. Un-aliased collisions trigger a blocking `[COMPOSITION_COLLISION]` validation error.

## 6. Authoring a blueprint in this repository

Adding a package under `iNNfo/specs/bluepriNNts/<name>/` is four obligations. Each one is enforced by a gate, and until now none of them was written down anywhere except in the failure a gate prints.

| Obligation | Enforced by | What it checks |
|---|---|---|
| Declare the package in `manifest/source.yaml` under `blueprints:` with `repo`, `path` and `ref_key` | Template Inventory Guard | Every folder in `iNNfo/specs/bluepriNNts/` is declared, and every declared package exists |
| Ship `procedures/usage_procedures_NN.md` whenever the package ships any procedure | Usage Procedure Convention | A procedure-bearing package explains how to start using it |
| Regenerate `iNNfo/specs/bluepriNNts/catalog.json` | `check:versions` (`blueprint-catalog --check`) | The catalog matches the tree. The regenerating `regen` job is tolerant; this check is not |
| Update the counts in `scripts/verify-inventory.test.js` | the test itself | The declared set and the published set are asserted by count (10 core blueprints, 24 published) |

The last row is the one that ages worst: a hardcoded count makes every new package edit a test. It is the only obligation here that a generator could remove.

A package also declares its procedures in its own frontmatter (`procedures: [{ id, name, path }]`) so they are discoverable before installation, and an embedded skill under `skills/<name>/` must be self-contained: it cannot reference a script that lives in this repository, because a consumer installs the package without a checkout. Vendor what the skill runs, and generate it (see `scripts/build-package-primitives.mjs`) rather than copying it by hand.
