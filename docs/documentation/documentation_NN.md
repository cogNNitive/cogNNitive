---
level: 3
parent_spec:
  name: "documentation_V_0-4-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/documentation/spec_NN.md"
knowledge_version: "V_0-4-0"
title: "cogNNitive Documentation"
---

# NN index

* [[DocSite]]
* [[Section]]
* [[Page]]
* [[NavbarItem]]

# NN DocSite

## NN DocSite: cogNNitive Documentation
slug:: cognnitive-documentation
site_title:: cogNNitive Documentation
site_description:: The canonical documentation for the cogNNitive ecosystem: the iNNfo specification chain, the nn-core engine, the nn-mcp server, the domain console, and the agent skills.
base_path:: docs/documentation/
site_logo:: ../logo.svg
repo_url:: https://github.com/cogNNitive/cogNNitive
nav_enabled:: true

# NN Section

## NN Section: Tutorials
slug:: tutorials
title:: 🚀 Tutorials
section_order:: 1
parent:: [[cogNNitive Documentation]]

## NN Section: How-To Guides
slug:: how-to
title:: 📖 How-To Guides
section_order:: 2
parent:: [[cogNNitive Documentation]]

## NN Section: Architecture & Concepts
slug:: concepts
title:: 💡 Architecture & Concepts
section_order:: 3
parent:: [[cogNNitive Documentation]]

## NN Section: Reference
slug:: reference
title:: 🛠 Reference
section_order:: 4
parent:: [[cogNNitive Documentation]]

## NN Section: Canonical Skills
slug:: skills
title:: ⚡ Agent Skills
section_order:: 5
parent:: [[cogNNitive Documentation]]

# NN Page

## NN Page: Home
slug:: home
title:: Home
source:: README.md
route:: README.md
order:: 1
parent:: [[cogNNitive Documentation]]
tags:: [docs, home, overview]

Entry point: what cogNNitive is, how this documentation is organized, and where to start.

## NN Page: Master document
slug:: master
title:: Master document: every page in one file
source:: master.md
route:: master.md
order:: 100
parent:: [[cogNNitive Documentation]]
tags:: [docs, master, single-file, offline, llm]

The whole documentation suite concatenated into one file, in sidebar order, generated from this model: for offline reading and for handing the docs to an agent in a single read.

## NN Page: Create your first domaiNN
slug:: first-domain
title:: Create your first domaiNN
source:: content/tutorials/first-domain.md
route:: content/tutorials/first-domain.md
order:: 10
parent:: [[Tutorials]]
tags:: [docs, tutorial, quickstart, domain]

A five-minute happy path from installing the ecosystem to a validated domaiNN.

## NN Page: Model a domain from scratch
slug:: domain-from-scratch
title:: Model a domain from scratch
source:: content/tutorials/domain-from-scratch.md
route:: content/tutorials/domain-from-scratch.md
order:: 20
parent:: [[Tutorials]]
tags:: [docs, tutorial, modeling, sources]

A hands-on walkthrough: scaffold a domaiNN, ingest a source, model it with citations, and read the lineage record.

## NN Page: Install and connect an AI agent
slug:: install-agent
title:: Install and connect an AI agent
source:: content/how-to/install-agent.md
route:: content/how-to/install-agent.md
order:: 10
parent:: [[How-To Guides]]
tags:: [docs, how-to, install, mcp, agents]

Register the nn-mcp server and download the agent skills into Claude Code, OpenCode, Antigravity, or Cursor.

## NN Page: Validate a domaiNN
slug:: validate-domain
title:: Validate a domaiNN
source:: content/how-to/validate-domain.md
route:: content/how-to/validate-domain.md
order:: 20
parent:: [[How-To Guides]]
tags:: [docs, how-to, validation, diagnostics]

Run the deterministic validator, read its diagnostics, and fix the common failures.

## NN Page: Import and cite sources
slug:: import-sources
title:: Import and cite sources
source:: content/how-to/import-sources.md
route:: content/how-to/import-sources.md
order:: 30
parent:: [[How-To Guides]]
tags:: [docs, how-to, sources, citations, sidecar]

Bring raw documents into a domaiNN and reference their headings from kNNowledge.

## NN Page: Cognitivize documents with sidecars
slug:: cognitivize
title:: Cognitivize documents with sidecars
source:: content/how-to/cognitivize.md
route:: content/how-to/cognitivize.md
order:: 40
parent:: [[How-To Guides]]
tags:: [docs, how-to, sidecar, hash, provenance]

Generate a sidecar that hashes a source and makes every heading a citable unit.

## NN Page: Use the domain console
slug:: domain-console
title:: Use the domain console
source:: content/how-to/domain-console.md
route:: content/how-to/domain-console.md
order:: 50
parent:: [[How-To Guides]]
tags:: [docs, how-to, console, review]

Generate and open the offline domain console to browse and review a domaiNN.

## NN Page: Review changesets
slug:: review-changesets
title:: Review changesets
source:: content/how-to/review-changesets.md
route:: content/how-to/review-changesets.md
order:: 60
parent:: [[How-To Guides]]
tags:: [docs, how-to, changeset, review, mutation]

Propose, review, and apply changesets — the supported way to mutate a domaiNN.

## NN Page: Distribute a concept
slug:: distribute-a-concept
title:: Distribute a concept
source:: content/how-to/distribute-a-concept.md
route:: content/how-to/distribute-a-concept.md
order:: 65
parent:: [[How-To Guides]]
tags:: [docs, how-to, storage, distributed, instance-model, move, extract]

Declare storage on a concept, create instance models, move or rename them, and extract instances from a compact document.

## NN Page: Compose distributed bluepriNNts
slug:: compose-distributed-blueprints
title:: Compose distributed bluepriNNts
source:: content/how-to/compose-distributed-blueprints.md
route:: content/how-to/compose-distributed-blueprints.md
order:: 68
parent:: [[How-To Guides]]
tags:: [docs, how-to, bluepriNNts, composition, includes, distributed, packages]

Compose distributed bluepriNNt packages using includes, avoiding the copy-paste trap, defining local concepts, and wiring cross-cutting matrices.

## NN Page: Sync lineage and back up a domaiNN
slug:: sync-and-backup
title:: Sync lineage and back up a domaiNN
source:: content/how-to/sync-and-backup.md
route:: content/how-to/sync-and-backup.md
order:: 70
parent:: [[How-To Guides]]
tags:: [docs, how-to, lineage, backup, drift]

Keep the lineage record in sync, detect drift, and back a domaiNN up safely.

## NN Page: Synchronize an external origin
slug:: synchronize-an-origin
title:: Synchronize an external origin
source:: content/how-to/synchronize-an-origin.md
route:: content/how-to/synchronize-an-origin.md
order:: 75
parent:: [[How-To Guides]]
tags:: [docs, how-to, synchronization, sources, mirror]

Declare a Synchronization, refresh it on request with `--sync`, and reference a mirrored element.

## NN Page: Collaborate with Git
slug:: collaborate-git
title:: Collaborate with Git
source:: content/how-to/collaborate-git.md
route:: content/how-to/collaborate-git.md
order:: 80
parent:: [[How-To Guides]]
tags:: [docs, how-to, git, collaboration, review]

Use Git as an optional review and collaboration layer on top of a private domaiNN.

## NN Page: Execute a procedure
slug:: execute-procedure
title:: Execute a procedure
source:: content/how-to/execute-procedure.md
route:: content/how-to/execute-procedure.md
order:: 90
parent:: [[How-To Guides]]
tags:: [docs, how-to, procedures, execution]

Ask your agent to run a declared procedure and review its outputs.

## NN Page: The mental model
slug:: mental-model
title:: The mental model: from raw source to audited knowledge
source:: content/concepts/mental-model.md
route:: content/concepts/mental-model.md
order:: 5
parent:: [[Architecture & Concepts]]
tags:: [docs, concept, mental-model, provenance, sidecar, changesets]

How cogNNitive works under the hood: immutable raw sources, clean knowledge units, changesets as the sole provenance, and the human-AI loop.

## NN Page: The four levels
slug:: levels
title:: The four levels
source:: content/concepts/levels.md
route:: content/concepts/levels.md
order:: 10
parent:: [[Architecture & Concepts]]
tags:: [docs, concept, levels, grammar]

The L0–L3 abstraction chain: defiNNition, iNNfo, bluepriNNt, kNNowledge — and the domaiNN container.

## NN Page: The entity-relationship model
slug:: entity-relationship
title:: The entity-relationship model
source:: content/concepts/entity-relationship.md
route:: content/concepts/entity-relationship.md
order:: 15
parent:: [[Architecture & Concepts]]
tags:: [docs, concept, entity-relationship, model, mermaid]

The schema-and-data map of the model as Mermaid entity-relationship diagrams: concepts, fields, matrices, elements, values, and the domaiNN inventory around them.

## NN Page: Ecosystem architecture
slug:: ecosystem
title:: Ecosystem architecture
source:: content/concepts/ecosystem.md
route:: content/concepts/ecosystem.md
order:: 20
parent:: [[Architecture & Concepts]]
tags:: [docs, concept, ecosystem, architecture]

How the engine, the MCP server, the console, the skills, and the domains fit together.

## NN Page: The specification chain
slug:: specifications
title:: The specification chain
source:: content/concepts/specifications.md
route:: content/concepts/specifications.md
order:: 30
parent:: [[Architecture & Concepts]]
tags:: [docs, concept, specifications, semver]

How a document resolves its parent chain and why every level is versioned.

## NN Page: Canonical vocabulary
slug:: vocabulary
title:: Canonical vocabulary
source:: content/vocabulary.md
route:: content/vocabulary.md
order:: 40
parent:: [[Architecture & Concepts]]
tags:: [docs, concept, vocabulary, terms]

The canonical terms and the retired aliases they replace.

## NN Page: The knowledge lifecycle
slug:: knowledge-lifecycle
title:: The knowledge lifecycle
source:: content/concepts/knowledge-lifecycle.md
route:: content/concepts/knowledge-lifecycle.md
order:: 50
parent:: [[Architecture & Concepts]]
tags:: [docs, concept, lifecycle, provenance]

How knowledge enters, is modelled, changed, and traced, end to end.

## NN Page: Sources, citations and lineage
slug:: sources-citations-lineage
title:: Sources, citations and lineage
source:: content/concepts/sources-citations-lineage.md
route:: content/concepts/sources-citations-lineage.md
order:: 60
parent:: [[Architecture & Concepts]]
tags:: [docs, concept, sources, citations, lineage]

The three terms behind provenance: Source, Citation, and Lineage.

## NN Page: Storage and identity
slug:: storage-and-identity
title:: Storage and identity
source:: content/concepts/storage-and-identity.md
route:: content/concepts/storage-and-identity.md
order:: 65
parent:: [[Architecture & Concepts]]
tags:: [docs, concept, storage, identity, references, placement, versions]

Compact and distributed storage, hierarchical ids, the unified reference grammar, placement validation, and version uniformity.

## NN Page: Tags and open taxonomy
slug:: tags-and-taxonomy
title:: Tags and open taxonomy
source:: content/concepts/tags-and-taxonomy.md
route:: content/concepts/tags-and-taxonomy.md
order:: 70
parent:: [[Architecture & Concepts]]
tags:: [docs, concept, tags, taxonomy]

Cross-cutting classification with the ordinary `tags` Field — no reserved primitive.

## NN Page: Validator behavior
slug:: validator-behavior
title:: Validator behavior
source:: content/concepts/validator-behavior.md
route:: content/concepts/validator-behavior.md
order:: 80
parent:: [[Architecture & Concepts]]
tags:: [docs, concept, validator, diagnostics]

Deterministic validation, severity, diagnostics, and resolution order.

## NN Page: Upgrade contract and compatibility
slug:: upgrade-contract
title:: Upgrade contract and compatibility
source:: content/concepts/upgrade-contract.md
route:: content/concepts/upgrade-contract.md
order:: 85
parent:: [[Architecture & Concepts]]
tags:: [docs, concept, upgrade, compatibility, contract, expectations]

What a domaiNN guarantees across releases, what an upgrade may ask of you, and where the responsibility for backups sits.

## NN Page: Integrations and discipline overlaps
slug:: integrations
title:: Integrations and discipline overlaps
source:: content/concepts/integrations.md
route:: content/concepts/integrations.md
order:: 90
parent:: [[Architecture & Concepts]]
tags:: [docs, concept, integrations, disciplines]

MCP vs CLI, external tools, and where cogNNitive overlaps established disciplines.

## NN Page: MCP tools
slug:: mcp-tools
title:: MCP tools
source:: content/reference/mcp-tools.md
route:: content/reference/mcp-tools.md
order:: 10
parent:: [[Reference]]
tags:: [docs, reference, mcp, tools]

The tools the nn-mcp server exposes to AI agents.

## NN Page: bluepriNNts catalog
slug:: blueprints
title:: bluepriNNts catalog
source:: content/reference/blueprints.md
route:: content/reference/blueprints.md
order:: 20
parent:: [[Reference]]
tags:: [docs, reference, blueprints, catalog]

The Level-2 bluepriNNts distributed with the ecosystem.

## NN Page: CLI and scripts
slug:: cli
title:: CLI and scripts
source:: content/reference/cli.md
route:: content/reference/cli.md
order:: 30
parent:: [[Reference]]
tags:: [docs, reference, cli, scripts]

The nn-sources CLI and the repository scripts that build and verify the ecosystem.

## NN Page: Glossary
slug:: glossary
title:: Glossary
source:: content/reference/glossary.md
route:: content/reference/glossary.md
order:: 40
parent:: [[Reference]]
tags:: [docs, reference, glossary]

## NN Page: User Interface Glossary
slug:: ui-glossary
title:: User Interface Glossary
source:: content/ui-glossary.md
route:: content/ui-glossary.md
order:: 50
parent:: [[Reference]]
tags:: [docs, reference, glossary, console, ux-copy]
description:: Plain-English guidance for consistent terminology and English copy in the domain console, skills, and procedures.

Short definitions of the terms used across the documentation.

## NN Page: Agent skills overview
slug:: skills-overview
title:: Agent skills overview
source:: content/skills/README.md
route:: content/skills/README.md
order:: 2
parent:: [[cogNNitive Documentation]]
tags:: [docs, skills, overview]

What an agent skill is, how the ecosystem is composed, and how to install them.

## NN Page: nn
slug:: nn
title:: nn
source:: content/skills/nn.md
route:: content/skills/nn.md
order:: 10
parent:: [[Canonical Skills]]
tags:: [docs, skills, nn, front-controller]

The primary front controller and job-loop entry point.

## NN Page: nn-sources
slug:: nn-sources
title:: nn-sources
source:: content/skills/nn-sources.md
route:: content/skills/nn-sources.md
order:: 20
parent:: [[Canonical Skills]]
tags:: [docs, skills, sources, ingestion]

Document ingestion, normalization, and lineage synchronization.

## NN Page: nn-innfo
slug:: nn-innfo
title:: nn-innfo
source:: content/skills/nn-innfo.md
route:: content/skills/nn-innfo.md
order:: 30
parent:: [[Canonical Skills]]
tags:: [docs, skills, innfo, modeling, wizard]

Author, edit, and validate iNNfo knowledge with the Model Creation Wizard.

## NN Page: nn-preflight
slug:: nn-preflight
title:: nn-preflight
source:: content/skills/nn-preflight.md
route:: content/skills/nn-preflight.md
order:: 40
parent:: [[Canonical Skills]]
tags:: [docs, skills, preflight, readiness]

The environment readiness gate and skill-location reference.

## NN Page: nn-update
slug:: nn-update
title:: nn-update
source:: content/skills/nn-update.md
route:: content/skills/nn-update.md
order:: 50
parent:: [[Canonical Skills]]
tags:: [docs, skills, upgrade, migration]

Consent-gated migration of a domaiNN to the latest bluepriNNts.

## NN Page: nn-skills-lifecycle
slug:: nn-skills-lifecycle
title:: nn-skills-lifecycle
source:: content/skills/nn-skills-lifecycle.md
route:: content/skills/nn-skills-lifecycle.md
order:: 80
parent:: [[Canonical Skills]]
tags:: [docs, skills, lifecycle, manifest]

Audit, update, and maintain cogNNitive skills.

## NN Page: Interaction flows
slug:: interaction-flows
title:: Interaction flows
source:: content/skills/interaction-flows.md
route:: content/skills/interaction-flows.md
order:: 95
parent:: [[Architecture & Concepts]]
tags:: [docs, skills, statechart, routing]

How the skills hand off to one another, from the `nn` entry point.

## NN Page: Query languages
slug:: query-languages
title:: Query languages
source:: content/reference/query-languages.md
route:: content/reference/query-languages.md
order:: 50
parent:: [[Reference]]
tags:: [docs, reference, query, search]

Two query languages answer different questions, and the boundary between them is a rule.

## NN Page: Apps (experimental)
slug:: apps
title:: Apps (experimental)
source:: content/reference/apps.md
route:: content/reference/apps.md
order:: 60
parent:: [[Reference]]
tags:: [docs, reference, console, apps, experimental]

An app is a console view shipped in a bluepriNNt package, behind a consent notice and a folder contract.

# NN NavbarItem

## NN NavbarItem: Website
slug:: website
label:: 🌐 **Website**: cognnitive.com
url:: https://cognnitive.com
order:: 1
parent:: [[cogNNitive Documentation]]

## NN NavbarItem: GitHub
slug:: github
label:: 🐙 **GitHub**: cogNNitive/cogNNitive
url:: https://github.com/cogNNitive/cogNNitive
order:: 2
parent:: [[cogNNitive Documentation]]

## NN NavbarItem: Bootstrap
slug:: bootstrap
label:: 🚀 **Bootstrap**: install in your agent
url:: https://cognnitive.com/use/
order:: 3
parent:: [[cogNNitive Documentation]]
