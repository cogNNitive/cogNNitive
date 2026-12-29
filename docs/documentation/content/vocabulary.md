# Vocabulary: Canonical Terms

The cogNNitive ecosystem pins a canonical vocabulary so every editor label, doc, and
skill refers to the same concept by the same name. The authoritative source is the
machine-readable dictionary at
[`iNNfo/specs/vocabulary.json`](https://github.com/cogNNitive/cogNNitive-web/blob/main/iNNfo/specs/vocabulary.json);
this page is the human-readable rendering of it.

## Level Hierarchy & Canonical Terms

| Level | Canonical Term | Deprecated / Former Aliases | Sense |
|---|---|---|---|
| Level 0 | **defiNNition** | `defiNNe` | Level-0 meta-specification language (formerly defiNNe) |
| Level 1 | **iNNfo** | *(none)* | Level-1 concrete specification meta-template defining root primitives (Concept Definition, Field Definition, Matrix Definition) |
| Ecosystem / Role | **tag** | *(none)* | A value of the `tags` Field, an ordinary multi-valued select Field; there is no reserved `tags` property and no Marker primitive |
| Level 1 | **meta-bluepriNNt** | `meta-template` | Level-1 specification describing the structure of bluepriNNts |
| Level 2 | **bluepriNNt** | `app`, `template` | Level-2 domain schema specification file (formerly Template / App; e.g. specs/bluepriNNts/procedures/spec_NN.md) |
| Level 3 | **kNNowledge** | `model` | Level-3 domain data model (formerly Model). Uncountable noun. The version lives in the `knowledge_version` frontmatter, never in the filename (`_V_` names are retired). |
| Level 3 | **domaiNN** | `workspace` | Container of kNNowledge, bluepriNNts, sources, procedures and related assets (formerly Workspace). A domaiNN is itself a kNNowledge document. |
| Ecosystem / Role | **compact storage** | *(none)* | Storage form in which every instance of a concept is an element of one kNNowledge document. A concept with no `storage` declaration is compact. A kNNowledge-level concept, not a new level: the document that holds the elements is an ordinary kNNowledge document. |
| Ecosystem / Role | **distributed storage** | *(none)* | Storage form in which each instance of a concept is the root element of its own kNNowledge document, called an instance model, in its own folder placed by the concept's placement rule. Declared with `storage:: distributed`. A kNNowledge-level concept, not a new level. |
| Ecosystem / Role | **instance model** | *(none)* | A kNNowledge document that is itself one instance of a distributed concept: its root element is that concept and its `slug::` equals its folder slug. Addressed by a hierarchical id. It is a kNNowledge document, not a new level. |
| Ecosystem / Role | **collection** | *(none)* | The domaiNN-wide set of instances of one concept, ordered by id and identical whatever the storage form: instance models and compact elements are members alike. Same word and one meaning as the `members` collection of the `changes` bluepriNNt: the set of units of one kind, grouped by the concept or document that defines them. A kNNowledge-level concept, not a new level. |
| Ecosystem / Role | **placement rule** | *(none)* | The `placement::` path pattern a distributed concept declares: where each of its instance models lives relative to the domaiNN root, with exactly one `{slug}` and an optional leading `{container}`. It says where an instance lives, never what it inherits. A kNNowledge-level declaration, not a new level. |
| Ecosystem / Role | **write policy** | *(none)* | The `write_policy` a concept declares: which kinds of write its instances accept. `mutable` accepts adding, updating and removing; `append-only` accepts adding instances and filling values that are still empty, never overwriting or removing; `read-only` accepts none. Declared on the Concept Definition or as a bluepriNNt default, and only tightened by the domaiNN scope chain. A kNNowledge-level rule, not a new level. |
| Ecosystem / Role | **icon catalog** | *(none)* | The closed set of names a Concept Definition's `icon::` may take: the generated console catalog at `iNNfo/specs/bluepriNNts/console/nn-icons.js`, written from the pinned `lucide-static` package by `scripts/generate/generate-nn-icons.mjs` together with the name list the engine validates against. A member is lowercase kebab-case; a name it does not carry is `INVALID_ICON`. Declared on the Field Definition with `options_source::`, because inlining 2,490 names into the meta-spec would version the specification on every upstream icon release. |
| Ecosystem / Role | **concept extension** | *(none)* | A Level-1 primitive (`## NN Concept Extension: <Concept>`, iNNfo V_0-11-0) by which a composite bluepriNNt adds Field Definitions to a Concept in its `includes` closure. It only adds fields: it never removes, renames or redefines one, nor changes storage, placement, write policy or icon. Instances stay instances of the original Concept, and upstream tools ignore extension fields they do not know. |
| Ecosystem / Role | **synchronization** | *(none)* | A concept of the sources catalog that declares an origin (a file, a folder or a URL) landed into a domaiNN on demand by `nn-sources --sync [alias]`. Models land as mirrors, other files as sources. A kNNowledge-level concept, not a new level. |
| Ecosystem / Role | **mirror** | *(none)* | A read-only copy of an origin's kNNowledge document under `sources/sync/<alias>/`, replaced in place on each synchronization. A consumer addresses its elements with a `reference` path such as `sources/sync/org/organization_NN.md@manager`. Never a model of the consumer domaiNN. |
| Ecosystem / Role | **hierarchical id** | `model id` | The identity of a kNNowledge document, derived only from its own path and the declarations of its bluepriNNt: the stem without `_NN` for a compact model, or a container chain plus slug (`<container-id>/<slug>`) for an instance model. A stem, a title and a path are never ids. A kNNowledge-level concept, not a new level. |
| Ecosystem / Role | **title** | *(none)* | The human label of a kNNowledge document or element. Display-only: it never resolves an address, and two documents may share a title without conflict. Addressing always uses the hierarchical id and the element slug. |
| Ecosystem / Role | **ageNNt** | `actioNN` | Skill ecosystem, execution engine, and dynamic AI persona framework for cogNNitive |
| Ecosystem / Role | **referenced skill** | `external skill` | A third-party agent skill a bluepriNNt declares in its frontmatter `skills:` array, pinned to a commit with an SPDX license, and fetched from its upstream repo at install time (never vendored, never fetched at runtime). Its guarantee is bounded to reproducible + license-declared; the maintainer does not vouch for the author. Distinct from an embedded skill, which is vendored and curated. |
| Level 3 | **sidecar** | *(none)* | Co-located <file>.<ext>_sidecar_NN.md document that carries a file's hash, size, metadata and, for binary files, a normalized body. A concept, not a new level: a kNNowledge-level document that is never a model and is never mirrored into a separate `sources/nn/` tree (that tree is retired). |
| Ecosystem / Role | **cognitivize** | *(none)* | Operation that creates or refreshes a sidecar in place, leaving the original file untouched. One @cognnitive/nn-core operation (cognitivize), surfaced through the nn-sources CLI (--cognitivize <file|dir>) and the nn-mcp tool; raw imports land verbatim in sources/import/ and are cognitivized there. |
| Ecosystem / Role | **artifacts** | *(none)* | The single write destination for every producer output (consoles, reports, curated CSVs, briefs). Replaces the retired `export/` folder: one rename, no fallback. A non-_NN.md file is an artifact lineage node only if it is a timestamped write-once family member, declares upstream sources, or is recorded by a producer (a `produce_artifact` change or a run's `Run Artifact` row). |
| Ecosystem / Role | **artifact view** | *(none)* | The derived, read-only inventory of produced files: one entry per artifact, naming the run and step that produced it, the digest its record pinned, the sha256 on disk now, and whether the two disagree (stale). Derived from the change log (`produce_artifact` with its `run:: <run-id>@<step-slug>` and `evidence::`) and the `Run Artifact` rows of the runs; never curated by hand. |
| Ecosystem / Role | **write-once** | *(none)* | Producer rule: each output is a new family member named with a UTC suffix _YYYYMMDDTHHmmssZ (with -2, -3... same-second tie-breaks) placed before the extension; existing bytes are never overwritten, and latest-of-family is resolved by name. GC only proposes deletions and deletes only with explicit user consent. |
| Ecosystem / Role | **assistant** | `coach`, `architecture coach` | Interactive architecture mentor and modeling guide persona in iNNfo |
| Ecosystem / Role | **console** | *(none)* | User-facing UI that shows and reviews a domaiNN: the domain console (`domaiNN_console.html`, one per domaiNN) whose specialized surfaces are views shown as tabs. Replaces the retired Vue "editor" and the retired hosted web app. |
| Ecosystem / Role | **lineage** | *(none)* | The computed view of a domaiNN: the inventory of sources, models, artifacts and changes, with edges derived from the applied changes (live evidence by default, all-time on request). Nothing is persisted, so there is nothing to drift. |
| Ecosystem / Role | **author** | *(none)* | A person who edits an owned bluepriNNt inside an authoring domaiNN. Owning a domaiNN does not make one an author of the bluepriNNts it installed. |
| Ecosystem / Role | **publisher** | *(none)* | The identity that hosts blueprint packages at a package address. It decides the trust of a package, not its content. |
| Ecosystem / Role | **consumer** | *(none)* | A person who installs a blueprint package and uses it in their own domaiNN. |
| Ecosystem / Role | **authoring domaiNN** | *(none)* | A domaiNN that owns at least one bluepriNNt. A relation, not a type: the same domaiNN can also be a consumer domaiNN. Replaces "origin domaiNN" for this meaning, because an origin domaiNN is the domaiNN a synchronization mirrors from. |
| Ecosystem / Role | **consumer domaiNN** | *(none)* | A domaiNN that uses at least one installed bluepriNNt. A relation, not a type. |
| Ecosystem / Role | **owned bluepriNNt** | *(none)* | A bluepriNNt that lives in a domaiNN at `specs/bluepriNNts/<name>/` with no entry in that domaiNN's blueprint lock, and is edited in place. Only an owned bluepriNNt can be published (`NOT_OWNED` otherwise). |
| Ecosystem / Role | **installed bluepriNNt** | *(none)* | A bluepriNNt the skills-manager placed in the global store, recorded in the global store's blueprint lock with its source, version and commit or digest. |
| Ecosystem / Role | **hydrated bluepriNNt** | *(none)* | A copy of an installed bluepriNNt that `hydrate_blueprint` placed in a domaiNN's `specs/bluepriNNts/`. It is not owned: changing it means forking it. |
| Ecosystem / Role | **forked bluepriNNt** | *(none)* | An owned copy of an installed bluepriNNt under a new name (`skills-manager.js fork <installed-name> --as <new-name> --domain <dir>`). From then on it evolves independently. |
| Ecosystem / Role | **blueprint package** | *(none)* | The deterministic ZIP archive of one owned bluepriNNt, written by `skills-manager.js generate` together with its version index, and installable by file or by URL. |
| Ecosystem / Role | **version index** | *(none)* | `versions.json` at a package address: one entry per published version of a bluepriNNt with its archive file and digest. |
| Ecosystem / Role | **digest** | *(none)* | `sha256:<hex>` of a blueprint package archive. The version index records it and an install pins it, the way a core bluepriNNt pins a commit. |
| Ecosystem / Role | **package address** | *(none)* | The https base where a version index and its archives are served; what `--blueprint-url` and a channel point to. |
| Ecosystem / Role | **channel** | *(none)* | A named package address that install consults by bluepriNNt name: `official`, `blueprints`, or one the user adds. A third-party channel needs `--third-party`. |
| Ecosystem / Role | **global store** | *(none)* | `~/.agents/bluepriNNts`: where the skills-manager installs bluepriNNts for every domaiNN on the machine, with its own blueprint lock. |
| Ecosystem / Role | **blueprint lock** | *(none)* | `.blueprint-lock.json`: the provenance record of bluepriNNts that were installed rather than authored where they live (source, version, commit or digest). A bluepriNNt with no entry is owned. |
| Ecosystem / Role | **cogNNitive installation** | *(none)* | The skills, `nn-mcp` and the core bluepriNNts that bootstrap sets up and the manifest pins. Never called "bundle": that word names the JavaScript bundles such as `nn-mcp.bundle.js`. |
| Ecosystem / Role | **curator** | *(none)* | cogNNitive, when it admits a third-party blueprint package to the curated catalog. A package cannot curate itself. |
| Ecosystem / Role | **showcase domaiNN** | *(none)* | The single public, fictional domaiNN that uses every catalog bluepriNNt. It is the integration test bench for a candidate and the public demo; no package derives samples from it. |
| Ecosystem / Role | **throwaway domaiNN** | *(none)* | The temporary domaiNN `generate` creates outside any git checkout to prove a candidate: install, one instance of every distributed concept, `check_domain`. Deleted on success, kept for inspection on failure. |
| Ecosystem / Role | **internal bluepriNNt** | *(none)* | An owned bluepriNNt with no `blueprint.json`: it is not meant for distribution, and `generate` refuses it. |
| Ecosystem / Role | **composite bluepriNNt** | *(none)* | An owned bluepriNNt that `includes` other bluepriNNts and may add concepts, fields and matrices over theirs. |
| Ecosystem / Role | **package manifest** | *(none)* | The `blueprint.json` of a bluepriNNt: name, version, `public`, `requires` and, in a package, `contents[]` with one sha256 per file. |
| Ecosystem / Role | **candidate** | *(none)* | A blueprint package `generate` built and proved that has not been published yet. |
| Ecosystem / Role | **output folder** | *(none)* | The local folder `generate` writes a candidate and its version index to (`--out`, default `<parent of the domaiNN>/_packages/`). One per package. |
| Ecosystem / Role | **generate** | *(none)* | Builds the blueprint package of an owned bluepriNNt, proves it in a throwaway domaiNN and writes it to the output folder (`skills-manager.js generate <name> --domain <dir>`). `--list` prints what the archive would carry and writes nothing. |
| Ecosystem / Role | **showcase check** | *(none)* | Installs a candidate into a copy of the showcase domaiNN, reconciles it and runs `check_domain`, so the author reviews the candidate against every other catalog bluepriNNt before publishing. |
| Ecosystem / Role | **publish** | *(none)* | Delivers a candidate to its package address: a pull request to `cogNNitive_blueprints` for the curated catalog, or the files a third-party publisher uploads. Building is `generate`, never `publish`. |

## Level Terms Detail

### **defiNNition**

- **Sense**: Level-0 meta-specification language (formerly defiNNe)
- **Deprecated Aliases**: `defiNNe`
- **Excluded Senses** (not renamed): `ordinary-english-definition`

### **iNNfo**

- **Sense**: Level-1 concrete specification meta-template defining root primitives (Concept Definition, Field Definition, Matrix Definition)

### **tag**

- **Sense**: A value of the `tags` Field, an ordinary multi-valued select Field; there is no reserved `tags` property and no Marker primitive
- **Excluded Senses** (not renamed): `git-tag`, `release-tag`, `html-tag`

### **meta-bluepriNNt**

- **Sense**: Level-1 specification describing the structure of bluepriNNts
- **Deprecated Aliases**: `meta-template`

### **bluepriNNt**

- **Sense**: Level-2 domain schema specification file (formerly Template / App; e.g. specs/bluepriNNts/procedures/spec_NN.md)
- **Deprecated Aliases**: `app`, `template`
- **Excluded Senses** (not renamed): `vue-sfc-template`, `generic-english`

### **kNNowledge**

- **Sense**: Level-3 domain data model (formerly Model). Uncountable noun. The version lives in the `knowledge_version` frontmatter, never in the filename (`_V_` names are retired).
- **Deprecated Aliases**: `model`
- **Grammar Rule**: Uncountable noun. Written as `N kNNowledge documents`.
- **Distinct Senses**: "knowledge unit"
- **Excluded Senses** (not renamed): `llm-model`, `statistical-model`

### **domaiNN**

- **Sense**: Container of kNNowledge, bluepriNNts, sources, procedures and related assets (formerly Workspace). A domaiNN is itself a kNNowledge document.
- **Deprecated Aliases**: `workspace`
- **Container Nature**: A domaiNN is itself a kNNowledge document containing other documents.
- **Excluded Senses** (not renamed): `npm workspace`, `VS Code workspace`, `git worktree`, `IndexedDB workspace`, `subject-area domain`

### **compact storage**

- **Sense**: Storage form in which every instance of a concept is an element of one kNNowledge document. A concept with no `storage` declaration is compact. A kNNowledge-level concept, not a new level: the document that holds the elements is an ordinary kNNowledge document.
- **Excluded Senses** (not renamed): `compressed-storage`, `database-storage`

### **distributed storage**

- **Sense**: Storage form in which each instance of a concept is the root element of its own kNNowledge document, called an instance model, in its own folder placed by the concept's placement rule. Declared with `storage:: distributed`. A kNNowledge-level concept, not a new level.
- **Excluded Senses** (not renamed): `distributed-database`, `object-storage`

### **instance model**

- **Sense**: A kNNowledge document that is itself one instance of a distributed concept: its root element is that concept and its `slug::` equals its folder slug. Addressed by a hierarchical id. It is a kNNowledge document, not a new level.
- **Excluded Senses** (not renamed): `instance-in-an-object-model`

### **collection**

- **Sense**: The domaiNN-wide set of instances of one concept, ordered by id and identical whatever the storage form: instance models and compact elements are members alike. Same word and one meaning as the `members` collection of the `changes` bluepriNNt: the set of units of one kind, grouped by the concept or document that defines them. A kNNowledge-level concept, not a new level.
- **Excluded Senses** (not renamed): `data-structure-collection`, `database-table`

### **placement rule**

- **Sense**: The `placement::` path pattern a distributed concept declares: where each of its instance models lives relative to the domaiNN root, with exactly one `{slug}` and an optional leading `{container}`. It says where an instance lives, never what it inherits. A kNNowledge-level declaration, not a new level.
- **Excluded Senses** (not renamed): `css-placement`, `ad-placement`

### **write policy**

- **Sense**: The `write_policy` a concept declares: which kinds of write its instances accept. `mutable` accepts adding, updating and removing; `append-only` accepts adding instances and filling values that are still empty, never overwriting or removing; `read-only` accepts none. Declared on the Concept Definition or as a bluepriNNt default, and only tightened by the domaiNN scope chain. A kNNowledge-level rule, not a new level.
- **Excluded Senses** (not renamed): `file-permissions`, `access-control`

### **icon catalog**

- **Sense**: The closed set of names a Concept Definition's `icon::` may take: the generated console catalog at `iNNfo/specs/bluepriNNts/console/nn-icons.js`, written from the pinned `lucide-static` package by `scripts/generate/generate-nn-icons.mjs` together with the name list the engine validates against. A member is lowercase kebab-case; a name it does not carry is `INVALID_ICON`. Declared on the Field Definition with `options_source::`, because inlining 2,490 names into the meta-spec would version the specification on every upstream icon release.
- **Excluded Senses** (not renamed): `emoji-icon`, `font-awesome`, `custom-svg-icon`

### **concept extension**

- **Sense**: A Level-1 primitive (`## NN Concept Extension: <Concept>`, iNNfo V_0-11-0) by which a composite bluepriNNt adds Field Definitions to a Concept in its `includes` closure. It only adds fields: it never removes, renames or redefines one, nor changes storage, placement, write policy or icon. Instances stay instances of the original Concept, and upstream tools ignore extension fields they do not know.
- **Excluded Senses** (not renamed): `inheritance`, `specializes`, `satellite-concept`, `fork`

### **synchronization**

- **Sense**: A concept of the sources catalog that declares an origin (a file, a folder or a URL) landed into a domaiNN on demand by `nn-sources --sync [alias]`. Models land as mirrors, other files as sources. A kNNowledge-level concept, not a new level.
- **Excluded Senses** (not renamed): `sync_domain_manifest`, `file-sync-daemon`

### **mirror**

- **Sense**: A read-only copy of an origin's kNNowledge document under `sources/sync/<alias>/`, replaced in place on each synchronization. A consumer addresses its elements with a `reference` path such as `sources/sync/org/organization_NN.md@manager`. Never a model of the consumer domaiNN.
- **Excluded Senses** (not renamed): `git-mirror`, `network-mirror`

### **hierarchical id**

- **Sense**: The identity of a kNNowledge document, derived only from its own path and the declarations of its bluepriNNt: the stem without `_NN` for a compact model, or a container chain plus slug (`<container-id>/<slug>`) for an instance model. A stem, a title and a path are never ids. A kNNowledge-level concept, not a new level.
- **Deprecated Aliases**: `model id`
- **Excluded Senses** (not renamed): `database-id`, `uuid`

### **title**

- **Sense**: The human label of a kNNowledge document or element. Display-only: it never resolves an address, and two documents may share a title without conflict. Addressing always uses the hierarchical id and the element slug.
- **Excluded Senses** (not renamed): `html-title`, `frontmatter-property`

### **ageNNt**

- **Sense**: Skill ecosystem, execution engine, and dynamic AI persona framework for cogNNitive
- **Deprecated Aliases**: `actioNN`
- **Excluded Senses** (not renamed): `generic-agent`, `subagent-runtime`

### **referenced skill**

- **Sense**: A third-party agent skill a bluepriNNt declares in its frontmatter `skills:` array, pinned to a commit with an SPDX license, and fetched from its upstream repo at install time (never vendored, never fetched at runtime). Its guarantee is bounded to reproducible + license-declared; the maintainer does not vouch for the author. Distinct from an embedded skill, which is vendored and curated.
- **Deprecated Aliases**: `external skill`
- **Excluded Senses** (not renamed): `embedded skill`, `vendored skill`

### **sidecar**

- **Sense**: Co-located <file>.<ext>_sidecar_NN.md document that carries a file's hash, size, metadata and, for binary files, a normalized body. A concept, not a new level: a kNNowledge-level document that is never a model and is never mirrored into a separate `sources/nn/` tree (that tree is retired).
- **Excluded Senses** (not renamed): `motorcycle-sidecar`, `sidecar-container`

### **cognitivize**

- **Sense**: Operation that creates or refreshes a sidecar in place, leaving the original file untouched. One @cognnitive/nn-core operation (cognitivize), surfaced through the nn-sources CLI (--cognitivize <file|dir>) and the nn-mcp tool; raw imports land verbatim in sources/import/ and are cognitivized there.

### **artifacts**

- **Sense**: The single write destination for every producer output (consoles, reports, curated CSVs, briefs). Replaces the retired `export/` folder: one rename, no fallback. A non-_NN.md file is an artifact lineage node only if it is a timestamped write-once family member, declares upstream sources, or is recorded by a producer (a `produce_artifact` change or a run's `Run Artifact` row).
- **Excluded Senses** (not renamed): `git-artifacts`, `build-artifacts`

### **artifact view**

- **Sense**: The derived, read-only inventory of produced files: one entry per artifact, naming the run and step that produced it, the digest its record pinned, the sha256 on disk now, and whether the two disagree (stale). Derived from the change log (`produce_artifact` with its `run:: <run-id>@<step-slug>` and `evidence::`) and the `Run Artifact` rows of the runs; never curated by hand.
- **Excluded Senses** (not renamed): `artifact catalog`, `artifacts catalog`, `manual artifacts list`

### **write-once**

- **Sense**: Producer rule: each output is a new family member named with a UTC suffix _YYYYMMDDTHHmmssZ (with -2, -3... same-second tie-breaks) placed before the extension; existing bytes are never overwritten, and latest-of-family is resolved by name. GC only proposes deletions and deletes only with explicit user consent.
- **Excluded Senses** (not renamed): `write-once-memory`

### **assistant**

- **Sense**: Interactive architecture mentor and modeling guide persona in iNNfo
- **Deprecated Aliases**: `coach`, `architecture coach`
- **Excluded Senses** (not renamed): `system-prompt-generic`

### **console**

- **Sense**: User-facing UI that shows and reviews a domaiNN: the domain console (`domaiNN_console.html`, one per domaiNN) whose specialized surfaces are views shown as tabs. Replaces the retired Vue "editor" and the retired hosted web app.
- **Excluded Senses** (not renamed): `terminal-console`, `browser-dev-console`, `game-console`

### **lineage**

- **Sense**: The computed view of a domaiNN: the inventory of sources, models, artifacts and changes, with edges derived from the applied changes (live evidence by default, all-time on request). Nothing is persisted, so there is nothing to drift.
- **Excluded Senses** (not renamed): `lineage-cache`

### **author**

- **Sense**: A person who edits an owned bluepriNNt inside an authoring domaiNN. Owning a domaiNN does not make one an author of the bluepriNNts it installed.
- **Excluded Senses** (not renamed): `git-commit-author`, `document-author-field`

### **publisher**

- **Sense**: The identity that hosts blueprint packages at a package address. It decides the trust of a package, not its content.
- **Excluded Senses** (not renamed): `npm-publisher`

### **consumer**

- **Sense**: A person who installs a blueprint package and uses it in their own domaiNN.
- **Excluded Senses** (not renamed): `message-queue-consumer`

### **authoring domaiNN**

- **Sense**: A domaiNN that owns at least one bluepriNNt. A relation, not a type: the same domaiNN can also be a consumer domaiNN. Replaces "origin domaiNN" for this meaning, because an origin domaiNN is the domaiNN a synchronization mirrors from.
- **Excluded Senses** (not renamed): `synchronization-origin`

### **consumer domaiNN**

- **Sense**: A domaiNN that uses at least one installed bluepriNNt. A relation, not a type.
- **Excluded Senses** (not renamed): `mirror-consumer`

### **owned bluepriNNt**

- **Sense**: A bluepriNNt that lives in a domaiNN at `specs/bluepriNNts/<name>/` with no entry in that domaiNN's blueprint lock, and is edited in place. Only an owned bluepriNNt can be published (`NOT_OWNED` otherwise).

### **installed bluepriNNt**

- **Sense**: A bluepriNNt the skills-manager placed in the global store, recorded in the global store's blueprint lock with its source, version and commit or digest.

### **hydrated bluepriNNt**

- **Sense**: A copy of an installed bluepriNNt that `hydrate_blueprint` placed in a domaiNN's `specs/bluepriNNts/`. It is not owned: changing it means forking it.

### **forked bluepriNNt**

- **Sense**: An owned copy of an installed bluepriNNt under a new name (`skills-manager.js fork <installed-name> --as <new-name> --domain <dir>`). From then on it evolves independently.
- **Excluded Senses** (not renamed): `git-fork`

### **blueprint package**

- **Sense**: The deterministic ZIP archive of one owned bluepriNNt, written by `skills-manager.js generate` together with its version index, and installable by file or by URL.
- **Excluded Senses** (not renamed): `npm-package`, `workspace-package`

### **version index**

- **Sense**: `versions.json` at a package address: one entry per published version of a bluepriNNt with its archive file and digest.
- **Excluded Senses** (not renamed): `catalog`

### **digest**

- **Sense**: `sha256:<hex>` of a blueprint package archive. The version index records it and an install pins it, the way a core bluepriNNt pins a commit.
- **Excluded Senses** (not renamed): `per-file-hash`

### **package address**

- **Sense**: The https base where a version index and its archives are served; what `--blueprint-url` and a channel point to.

### **channel**

- **Sense**: A named package address that install consults by bluepriNNt name: `official`, `blueprints`, or one the user adds. A third-party channel needs `--third-party`.
- **Excluded Senses** (not renamed): `release-channel`, `chat-channel`

### **global store**

- **Sense**: `~/.agents/bluepriNNts`: where the skills-manager installs bluepriNNts for every domaiNN on the machine, with its own blueprint lock.
- **Excluded Senses** (not renamed): `domain-specs-folder`

### **blueprint lock**

- **Sense**: `.blueprint-lock.json`: the provenance record of bluepriNNts that were installed rather than authored where they live (source, version, commit or digest). A bluepriNNt with no entry is owned.
- **Excluded Senses** (not renamed): `package-lock`

### **cogNNitive installation**

- **Sense**: The skills, `nn-mcp` and the core bluepriNNts that bootstrap sets up and the manifest pins. Never called "bundle": that word names the JavaScript bundles such as `nn-mcp.bundle.js`.
- **Excluded Senses** (not renamed): `js-bundle`

### **curator**

- **Sense**: cogNNitive, when it admits a third-party blueprint package to the curated catalog. A package cannot curate itself.
- **Excluded Senses** (not renamed): `publisher`

### **showcase domaiNN**

- **Sense**: The single public, fictional domaiNN that uses every catalog bluepriNNt. It is the integration test bench for a candidate and the public demo; no package derives samples from it.

### **throwaway domaiNN**

- **Sense**: The temporary domaiNN `generate` creates outside any git checkout to prove a candidate: install, one instance of every distributed concept, `check_domain`. Deleted on success, kept for inspection on failure.

### **internal bluepriNNt**

- **Sense**: An owned bluepriNNt with no `blueprint.json`: it is not meant for distribution, and `generate` refuses it.

### **composite bluepriNNt**

- **Sense**: An owned bluepriNNt that `includes` other bluepriNNts and may add concepts, fields and matrices over theirs.

### **package manifest**

- **Sense**: The `blueprint.json` of a bluepriNNt: name, version, `public`, `requires` and, in a package, `contents[]` with one sha256 per file.

### **candidate**

- **Sense**: A blueprint package `generate` built and proved that has not been published yet.

### **output folder**

- **Sense**: The local folder `generate` writes a candidate and its version index to (`--out`, default `<parent of the domaiNN>/_packages/`). One per package.

### **generate**

- **Sense**: Builds the blueprint package of an owned bluepriNNt, proves it in a throwaway domaiNN and writes it to the output folder (`skills-manager.js generate <name> --domain <dir>`). `--list` prints what the archive would carry and writes nothing.

### **showcase check**

- **Sense**: Installs a candidate into a copy of the showcase domaiNN, reconciles it and runs `check_domain`, so the author reviews the candidate against every other catalog bluepriNNt before publishing.

### **publish**

- **Sense**: Delivers a candidate to its package address: a pull request to `cogNNitive_blueprints` for the curated catalog, or the files a third-party publisher uploads. Building is `generate`, never `publish`.
- **Excluded Senses** (not renamed): `npm-publish`

## Retired Identifiers (Documentation Only)

The following table lists retired identifiers and their canonical replacements.
This mapping is documentation-only; no runtime aliases exist.

| Old Identifier / Name | Canonical Replacement | Kind | Notes |
|---|---|---|---|
| `Marker Definition` | ``tags` Field value (flag) or a declared Field (valued)` | primitive | Retired in iNNfo V_0-5-0: a flag marker becomes a value of the tags Field, a valued marker becomes a normal Field; a document that still carries one fails with MARKERS_REMOVED |
| `item-markers matrix` | `declared Fields + concept-level values` | primitive | Retired in iNNfo V_0-5-0: removed with remove_matrix; cells become field values and concept rows become concept-level values |
| `set_marker` | `update_field / update_concept_field` | operation | Retired schema operation; apply_change now rejects it with UNKNOWN_OPERATION |
| `specs/templates/` | `specs/bluepriNNts/` | path | Relocated under iNNfo/specs/bluepriNNts/ and domain specs/bluepriNNts/ |
| `models/` | `kNNowledge/` | path | Domain models directory renamed to kNNowledge/ |
| `export/` | `artifacts/` | path | Producer output folder renamed once to artifacts/, with no fallback; runtime never resolves export/ |
| `sources/nn/` | `sources/import/ + co-located sidecars` | path | Retired mirror tree; raw files live in sources/import/ and are cognitivized in place |
| `sources/original/` | `sources/import/` | path | Retired legacy fallback; sources/import/ is the only canonical raw-import location |
| `sources/export/` | `artifacts/` | path | Retired promotion folder; an artifact reused as input is cognitivized where it lives |
| `sources/archive/` | `write-once families` | path | Retired; a changed source becomes a new suffixed family member, so no snapshot is needed. Any pre-existing content is inert |
| `<name>_V_<x-y-z>_<bp>_NN.md` | `knowledge_version frontmatter` | naming | kNNowledge names drop _V_; the version lives in the knowledge_version frontmatter key |
| `~/.agents/templates` | `~/.agents/bluepriNNts` | path | Global template storage location renamed to bluepriNNts |
| `model_version` | `knowledge_version` | key | Level-3 frontmatter version property |
| `template_version` | `blueprint_version` | key | Level-2 frontmatter version property |
| `template_name` | `blueprint_name` | key | Level-2 schema name property |
| `models_dir` | `knowledge_dir` | key | Domain layout configuration key |
| `templates_dir` | `blueprints_dir` | key | Domain layout configuration key |
| `target_template` | `target_blueprint` | key | Field definition property naming target blueprint |
| `type:: model` | `type:: knowledge` | keyword | Grammar keyword for submodel references |
| `workflow: model` | `workflow: knowledge` | key | Manifest workflow definition key |
| `workflow: template` | `workflow: blueprint` | key | Manifest workflow template parameter key |
| `INNFO_MODELS_DIR` | `INNFO_DOMAIN_DIR` | env_var | Domain root environment variable (no fallback) |
| `templates-v*` | `blueprints-v*` | tag_namespace | Tag namespace for blueprint releases |
| `workspace_NN.md` | `domaiNN_NN.md` | entrypoint | Domain container entrypoint document |
| `nn-workspace-git` | `nn-domain-git` | skill | Skill renamed to reflect domaiNN terminology |
| `capability_folders` | `capability_folders` | mapping | Openspec capability folders retain their existing kebab-case names per D13 |
| `13 legacy tool names` | `12 canonical blueprint/knowledge tool names` | mcp_tools | undefined |
| `editor` | `console` | ui_term | Retired user-facing UI term: the Vue editor app is replaced by the domain console (see the console term). Not used in user-facing copy. |
| `hosted app` | `console` | ui_term | Retired user-facing UI term for the hosted web application; the domain console replaces it. Distinct from the "app" alias of bluepriNNt, which keeps its entry and is untouched. |
| `innfo-mcp` | `nn-mcp` | release_key | Distribution prefix rename. Existing `innfo-mcp-v*` git tags, published CDN files and stamped exports remain valid and are not renamed; only new releases use `nn-mcp-v*`. |
| `innfo-console` | `nn-console` | release_key | Distribution prefix rename. Existing `innfo-console-v*` git tags, published CDN files and stamped exports remain valid and are not renamed; only new releases use `nn-console-v*`. |
| `@cognnitive/innfo-core` | `@cognnitive/nn-core` | package | npm workspace package renamed to the nn- prefix; workspace-only, never published to the npm registry. |
| `@cognnitive/innfo-mcp` | `@cognnitive/nn-mcp` | package | npm workspace package renamed to the nn- prefix. |
| `@cognnitive/innfo-console` | `@cognnitive/nn-console` | package | npm workspace package renamed to the nn- prefix. |
| `iNNfo/packages/innfo-core` | `iNNfo/packages/nn-core` | path | Package directory renamed to the nn- prefix. |
| `iNNfo/packages/innfo-mcp` | `iNNfo/packages/nn-mcp` | path | Package directory renamed to the nn- prefix. |
| `innfo-mcp` | `nn-mcp` | mcp_server | The MCP `bin` name and the `Server({name})` identity. The old bundle `bin/innfo-mcp.bundle.js` is deleted; existing `innfo-mcp-v*` CDN files and stamped exports remain valid and resolvable. |
| `innfo-mcp_` | `nn-mcp_` | tool_prefix | The MCP tool prefix in skills and documentation. The client builds the prefix from the registered server name; tool names after the prefix are unchanged. |
| `@innfo-console-v` | `@nn-console-v` | console_pin | The console shell pin. Readers still accept `@innfo-console-v*` so already-stamped exports keep resolving; nothing emits it. |
| `innfo-` | `nn-` | prefix | Console assets, generated mirrors and wrapper scripts renamed to the nn- prefix. Existing published files under the old name are never moved or deleted, so old stamps and CDN URLs keep resolving. |
| `[[Title :: Name]]` | `<hierarchical-id>@<slug> address` | reference_syntax | Removed by distributed-storage: a type:: reference value is an address, and a title is display-only. The parser reports ADDRESS_MALFORMED naming the removed form. |
| `key:: [[Name]]` | `@slug (same document) or <hierarchical-id>@<slug>` | reference_syntax | Removed by distributed-storage for typed reference fields. Prose and index wikilinks stay display text and are untouched. |
| `<stem> used as a model id` | `<hierarchical-id>` | identity | A bare stem such as intro_video-script is not an id and never resolves. The stem derives from the folder slug and equal stems in different folders are legal. |
| `a model id rewritten to a path when two stems collided` | `<hierarchical-id>, never rewritten` | identity | The old collision flip is gone: an id depends only on the file's own path and its bluepriNNt declarations. Two documents that derive the same id are DUPLICATE_MODEL_ID. |
| `AMBIGUOUS_MODEL_ID` | `REF_MODEL_NOT_FOUND with the candidate ids` | diagnostic_code | Retired by distributed-storage together with the package-stem alias and the stem-collision module. An unresolved address lists the candidate ids that share its last segment. |
| `samples/ in a blueprint package` | `the showcase domaiNN` | package | Blueprint packages ship no samples: `generate` never reads the domaiNN's kNNowledge models. The showcase domaiNN is the test bench and the demo. |
| `specializes:` | `includes: (with concept extension)` | key | Reserved and inert in bluepriNNt frontmatter; removed with the concept extension work. |
| `independent blueprint` | `blueprint package` | package | The archive of one owned bluepriNNt is a blueprint package. |
| `artifacts_NN.md (Artifact rows curated by hand)` | `the derived Artifact view (read_lineage + runs)` | artifact | The manual catalog duplicated what the change log and the runs already record. Retired with the derived Artifacts view; an existing artifacts_NN.md keeps validating as an ordinary model. |
| `skills-manager.js publish <name> --domain <dir>` | `skills-manager.js generate <name> --domain <dir>` | operation | Building a package is `generate`; `publish` is reserved for delivering a candidate to its package address. |
| `executions/` | `runs/` | path | Retired run placement folder. Hard cutover: legacy domains carrying `executions/` are refused with an actionable diagnostic pointing to `migrate-domain.js --import-as-source`. |
| `executions` | `runs` | blueprint | Core blueprint renamed from `executions` to `runs` (`specs/bluepriNNts/runs/spec_NN.md`, role `procedure-run`). |
| `Procedure Execution` | `Procedure Run` | concept | Root concept of the `runs` blueprint, renamed from `Procedure Execution` to unify terminology on the Run family. |
| `Input` | `Run Input` | concept | External input row concept on `runs`, renamed from `Input` to match `Step Run` and `Run Artifact`. |
| `Work` | `Step` | concept | Step concept on `procedures` (`### NN Work:` -> `### NN Step:`, matrices `work-roles` / `work-tools` / `work-artifacts` -> `step-roles` / `step-tools` / `step-artifacts`). Standalone procedures with no run history can be updated with `migrate-domain.js --procedure-steps`. |

## Consumer Notes

- **Editor labels**: read `vocabulary.json` (read-only) to drive user-facing copy.
- **Skill copy**: references the same dictionary for consistency.
- **Agent Ubiquitous Language**: `AGENTS.md` points to this dictionary and vocabulary page.
