# Decision: blueprint distribution contract

Scope: documents only. This record accompanies the delta specs under
`openspec/changes/blueprint-distribution-contract/` and ships no product code.

## The problem it settles

`odd/tasks/blueprint-package.md` L18 records T3 as blocked on a decision its own tracker
could not make: the catalog decides every blueprint through
`nn-core/src/workspace/integrity/versionStatus.ts`, so a third-party unit still reads
`unlisted`, while `scripts/lib/blueprint-provenance.js` already resolves units from their
own origin. Two resolution authorities, one answer each. Separately, S13 required a
publisher to serve a manifest beside a landing page, which makes an agent read
publisher-authored prose and turns every publisher into an injection surface.

This design chooses one pin, one published tree, and one precedence rule.

## Decisions

### D1. Three trust tiers, and only one of them says "reviewed"

Tiers are stated by consequence, not by file shape: core is curated and installed by
name from the catalog; curated third-party is admitted only by a person of the
organization, and catalog presence *is* that record; uncurated third-party is installed by
URL with no guarantee and no update source. The label follows the record, never the
manifest, so a package cannot award itself a tier.

### D2. The pin is `sha256` of the package, not a commit

The 40-hex commit pin forces Git on the client and on the publisher, and a publisher on a
static host can produce a correct zip and still never be curated. A content digest is the
same guarantee with none of the hosting assumptions, and the archive already carries
per-file digests in `contents[]`, so the package-level digest is one hash over bytes that
are already verified individually.

Measured, today: `blueprint-provenance.js:364` accepts an entry only when
`/^[0-9a-f]{40}$/` matches its `commit`, and `:372` then rejects the whole list with
`no entry carries a verifiable commit`. The digest is therefore an *additional* pin for
packages, not a replacement: an entry that carries `commit` keeps the existing path
unchanged, which is what keeps core and the PoC repository working without a migration.

A package with no digest can be installed by URL and cannot be curated. That asymmetry is
the point: curation is a claim, and a claim needs something to point at.

### D3. The published tree is the machine contract

`<base>/versions.json` + `<base>/<file>.zip` + an optional `index.html` replaces "serve a
manifest next to the landing page". The structure is predictable, so the instructions can
live in the installer, where they are versioned and reviewed, instead of in prose the
publisher writes. That also removes the injection surface: nothing the publisher writes
is ever read as an instruction.

The wrong thing to require here is an exception for convenience — a publisher that wants
a `/use` page can still publish one, but nothing checks it and nothing needs it.

### D4. The installer owns the warning, the origin URL is the identity

The unofficial warning and the disclaimer are printed by the installer on every URL
install, never read from the package. They are a property of the *act*, not of the
artifact, and an artifact-supplied disclaimer is one a publisher can omit or soften.

The registry indexes by origin because the name is publisher-chosen. Indexing by name
guarantees that the second publisher to use a common name either overwrites the first or
is silently shadowed — and the user cannot tell which happened.

### D5. One precedence rule, tested once

Provenance applies only when a local record exists. A core unit without a record is
byte-for-byte today's behaviour, catalog included; a recorded unit takes its published
version from its origin; `unlisted` survives only for a name no known source carries. The
rule is stated once so the preflight CLI and `check_domain` cannot drift apart again —
the divergence `blueprints-p1-provenance.md:154` and L18 both measured.

`versionStatus.ts` stays pure (`purity.spec.ts` forbids `fs`, `crypto`, `fetch`), so
provenance arrives through the existing port, and the fetch stays a deliberate opt-in,
never a boot dependency.

## Rejected alternatives

| Alternative | Why it was rejected |
|---|---|
| **Commit pinning for every package** | Forces Git on publisher and client; a static-host publisher can never be curated. Kept only as the unchanged path for entries that already carry `commit`. |
| **A separate `libraries.json` beside `channels.json`** | Two registries and two resolution orders for one question — the exact second-source-of-truth defect `blueprint-channels.js:7-11` exists to refuse. The channel model gains the curated entry instead. |
| **Translating `versions.json` into the catalog** | Makes the catalog a copy of every publisher's release state, so it drifts on every publish and the catalog stops being a reviewable record. The catalog carries a pointer and a pin; the publisher's `versions.json` carries its own versions. |

## What this record does not decide

- The publisher-side generator for `versions.json` lives in `scripts/release/*`, another
  session's surface.
- Refusing an update that a local digest shows as modified stays P3.
- The `third-party` flag on the channel model and the registry level are follow-ups
  (L18 options a/b); this change fixes the contract they must satisfy.
