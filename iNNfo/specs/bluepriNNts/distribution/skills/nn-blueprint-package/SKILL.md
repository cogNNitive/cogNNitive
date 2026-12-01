---
name: nn-blueprint-package
description: |
  iNNfo-native skill for packaging a domaiNN as an independent, distributable bluepriNNt. Consolidates the structure the domaiNN already declares, interviews the author for the public copy, rebuilds the samples from a neutral theme with enforced coverage, gates private data, and writes one self-contained archive. This is the one skill that triggers when someone wants to extract their domain as a reusable blueprint, hand a package over by e-mail, sell one, or prepare it for publication. Triggers: package a domain as a blueprint, independent blueprint, extract a blueprint, blueprint package, distributable blueprint, nn-blueprint-package, publicar un blueprint, empaquetar el dominio.
version: "V_0-1-0"
last_updated: 2026-11-29
license: MIT
metadata:
  engine: "Distribution Blueprint Package Builder"
---

# nn Blueprint Package

Turns a domaiNN into one portable file: `spec_NN.md`, `blueprint.json`, `README.md`, `procedures/`, `samples/` and `skills/`, zipped, and optionally the published tree that serves it. No repository and no network.

## 0. Activation Gate

Execute the canonical activation gate defined in `nn-preflight` (session greeting + deterministic preflight integrity check), same as every other cogNNitive skill.

## 0b. What this skill is and is not

It **is** the byte producer. It runs `scripts/build-package.cjs` (generated from `scripts/lib/blueprint-package.js` in the cogNNitive repository — never edit it by hand) and reports what came out.

It **is not** the procedure. The steps, the questions, the consent and the privacy gate live in the `distribution` bluepriNNt procedure `package-a-domain-as-an-independent-blueprint`. Read it and follow it; this document only explains how to run the builder and what its failures mean.

It **does not decide where to publish.** Where a package lives — a static host, a repository, a paywall — is the package author's decision. Once it is made, `--publish <base>` writes the tree that host serves (section 1b); uploading it is the author's step.

## 1. Build

```bash
node <skill-dir>/scripts/build-package.cjs <package-dir>
node <skill-dir>/scripts/build-package.cjs <package-dir> --out <file.zip>
node <skill-dir>/scripts/build-package.cjs <package-dir> --strip-origin
node <skill-dir>/scripts/build-package.cjs <package-dir> --check
```

- `<package-dir>` is the assembled package tree: `spec_NN.md`, `blueprint.json`, `procedures/`, `samples/`, `skills/`.
- The builder writes `contents` (every authored file with its `sha256`), renders `README.md` from `public`, and writes `<package-dir>/<name>_<version>.zip`.
- `blueprint.json` is derived and cannot carry the hash of its own bytes, so it is never listed in `contents`. `README.md` is listed with the `sha256` of the rendered bytes: an installer copies a README only when `contents` vouches for it.
- `--strip-origin` removes the `origin` block from the manifest for a hand-off. It never changes the README.
- `--check` writes nothing and exits `1` naming what is stale. Use it in CI, never as the build.

## 1b. Publish

```bash
node <skill-dir>/scripts/build-package.cjs <package-dir> --publish <base>
node <skill-dir>/scripts/build-package.cjs <package-dir> --publish <base> --check
```

- Writes `<base>/<name>_<version>.zip` and `<base>/versions.json` (`{ "versions": [ { "version", "file", "digest" } ] }`, oldest first, `digest` = `sha256:` over the archive's bytes), and refreshes `blueprint.json` and `README.md` in the package.
- History is kept: an existing `versions.json` keeps every version it lists; this version's entry is added, or replaced when it was published before. A `versions.json` the builder cannot read, or one listing another package's archives, stops the publish before anything is written. One base publishes one package.
- `origin` is always stripped from the published archive, with or without `--strip-origin`; the package's own `blueprint.json` keeps it.
- With `--check` it writes nothing, neither into `<base>` nor into the package, and exits `1` naming the stale archive or `versions.json`.

## 2. What must be true before the build runs

| Fact | Where it is decided |
|---|---|
| The specification declares every concept and field the samples use | Consolidate the Declared Structure |
| Each public section was confirmed by the author | Confirm the Public Story |
| The samples cover one element per concept, every conditional field, every `select` option | Rebuild the Samples |
| The author reviewed the package for third-party data | Gate Private Data |

A missing public section is absent, not invented. A sample set that misses coverage does not ship.

## 3. When it fails

| Message | Meaning | Fix |
|---|---|---|
| `blueprint.json contents are stale` | The tree changed after the last build | Re-run without `--check` |
| `README.md is stale` | Same cause, README side | Same |
| `name "..." must be a lowercase slug` | The manifest is invalid | Fix the manifest; the builder will not guess |
| `contents[i].sha256 must be a 64-character hex digest` | A hand-edited manifest | Rebuild instead of editing |
| `unlisted` from a verifier | A file was added after the build | Rebuild |

## 4. Boundaries

- Never hand-edit `contents`, `README.md` or the archive. They are outputs.
- Never hand-edit `scripts/build-package.cjs`: it is generated from the library in the cogNNitive repository, and the generator's own check fails when the vendored copy drifts.
- Never add `origin` to a rendered document. It is the source domaiNN, and the package is what gets handed out.
