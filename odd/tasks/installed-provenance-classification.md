# Installed provenance classification

Objective: let the shared classifier know an installed unit's provenance, without breaking
`versionStatus.ts` / `report.ts` purity.
Branch: `t3/installed-provenance-classification`. Delivery: one slice, one PR.
Tests: `node node_modules/vitest/vitest.mjs run <file>` (nn-core, nn-mcp); `node --test <file>` (scripts).

## Specs

S1. `classifyAgainstCatalog(parentUrl, catalog, provenance?)` — third parameter OPTIONAL. When a
record exists and names `published`, the published version wins over the catalog. Without
provenance the classification is byte-identical to today.

S2. A core unit with no provenance record classifies exactly as today (explicit test).

S3. `unlisted` only when NO known source carries the name/URL — a recorded unit keyed by its
origin URL is never `unlisted`, even when the catalog does not carry it.

S4. `WorkspaceIntegrityPorts` gains an OPTIONAL `readProvenance?(model)`. An omitted port
degrades exactly like the other optional ports ("not performed on this platform").

S5. `blueprint-channels.js`: a channel entry MAY declare `third_party: true`; every other
unknown key is still refused. The resolver propagates `third_party` on the hit. A `third_party`
channel resolves ONLY with explicit consent, and every listing labels it unverified.

S6. The catalog entry may carry `package_url`, `digest`, `author`; a third-party entry without a
`digest` cannot be admitted (validation refuses it, naming the entry).

S7. Identity is the origin URL; a name is a label. No lookup indexes by name.

S8. Providers: `check_domain` (nn-mcp) and the preflight CLI link their models by the unit's
origin URL from the workspace lock, so a recorded unit classifies from its own origin and the
two surfaces cannot diverge.

## Tasks

| ID | Specs | Route | Status |
| --- | --- | --- | --- |
| T1 | S1, S2, S3, S4 | inline | done — 84 nn-core integrity tests |
| T2 | S5 | inline | done — channels `third_party` + consent, 23 tests |
| T3 | S6 | inline | done — `blueprint-catalog-entry.js`, 12 tests, wired into the generator |
| T4 | S7, S8 | inline | done — `provenanceLink.ts` (pure) + two providers |

## Log

L1 (verbatim, maintainer brief): see the change request for `installed-provenance-classification`
— classifier learns installed-unit provenance through an optional third parameter and an
optional port; providers supply it; channels gain `third_party`; catalog entry gains
`package_url`/`digest`/`author`; origin URL is the identity.
