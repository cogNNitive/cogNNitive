---
spec_version: "V_0-5-0"
spec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/artifacts/spec_NN.md"
level: 2
parent_spec:
  name: "iNNfo_V_0-6-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-6-0_NN.md"
blueprint_version: "V_0-9-0"
title: "Artifacts Catalog Blueprint"
relationship_types:
  hierarchy:
    enabled: true
    via: "index block"
  evaluable_matrix:
    enabled: true
  graph_edge:
    enabled: false
  sequence:
    enabled: false
nature:
  structure: catalog
  ownership: derived
  role: catalog
---

# NN index

* [[Artifact]]
  * [[Template]]
    * [[Collection]]

# NN Concept Definition

## NN Concept Definition: Artifact
icon:: file-output
type:: list
color:: teal
weight:: 100

## NN Concept Definition: Template
icon:: file-text
type:: list
color:: teal
weight:: 90
description:: A template file and the declaration that makes it renderable. One element per template; a new version is a new write-once file reached by moving `file`, never a second element. Its variables are the Field Definitions of the `target_concept`: `{{field}}` is the field `field`, `{{ref_field.alias}}` is a field of the element that reference field points at, and `{{#collection}}` is one of its `Collection` children. The template file is never accompanied by a sidecar: the render reads and hashes the file itself.

## NN Concept Definition: Collection
icon:: list-ordered
type:: list
color:: teal
weight:: 80
description:: One collection a `Template` reads, declared as a child element of that template. Members are every instance of `concept` across the domaiNN whose fields equal the instance's fields on each `match` pair; the pair is structured equality, never a query string, so a value holding `&` or `=` cannot change the filter.

# NN Field Definition

## NN Field Definition: tags
concept:: *
type:: select
multiple:: true
description:: Open vocabulary ad-hoc tags and classification labels.

## NN Field Definition: format
concept:: Artifact
type:: select
options:: [model, markdown, html, json, csv, binary]
description:: Format of the deliverable or output artifact.

## NN Field Definition: summary
concept:: Artifact
type:: string
description:: Recommended concise summary of the artifact contents for progressive disclosure. A missing summary is valid, and it forces the reader to open the model instead of routing from the catalog.

## NN Field Definition: status
concept:: Artifact
type:: select
options:: [draft, verified, published, deprecated]
description:: Lifecycle and verification state of the artifact.

## NN Field Definition: artifact_knowledge
concept:: Artifact
type:: knowledge
description:: Link to structured output model in artifacts/models/ when format is model.

## NN Field Definition: file_path
concept:: Artifact
type:: string
description:: Relative path to generated deliverable file when format is non-model.

## NN Field Definition: file
concept:: Template
type:: string
description:: Domain-relative path of the template file (`.md`, `.html`, `.txt` or `.docx`). It is the only attachment the render reads; no sidecar is used. A new version is a new write-once file and this field moves to it.

## NN Field Definition: target_concept
concept:: Template
type:: string
description:: Name of the Concept whose element is the only root of the render context. Every placeholder is resolved against that Concept's Field Definitions, the element's reference fields and its declared `Collection` children.

## NN Field Definition: required
concept:: Template
type:: string
description:: Inline list of the fields this template needs a value for. At render, a listed field whose value is empty (`''`, `null`, absent or an empty list) is an error; `0` and `false` count as values. A listed field the file never references is a warning.

## NN Field Definition: template_version
concept:: Template
type:: string
description:: The declared template version, `V_x-y-z`. It moves when the file or the declaration (target Concept, `required`, collections) changes; a procedure points at the template, never at a version.

## NN Field Definition: concept
concept:: Collection
type:: string
description:: Name of the Concept the collection reads. Members are every instance of it in the domaiNN, whether the concept is stored compact or distributed.

## NN Field Definition: match
concept:: Collection
type:: string
description:: Equality pairs `<member field> = <instance field>`, separated by commas. Each pair filters members whose member field equals the instance field's full value; the value is compared as written, so a value containing `&` or `=` never alters the filter.

## NN Field Definition: sort
concept:: Collection
type:: string
description:: Optional field of the collection's Concept the members are ordered by. Without it, members keep the index's deterministic order.

# Artifacts Catalog Blueprint

## A level-2 blueprint for indexing derivative deliverables, generated reports, structured models, and export artifacts with progressive disclosure summaries

## Philosophy

The Artifacts Catalog registers all tangible and digital outputs generated within an iNNfo workspace. Artifacts encompass interactive web consoles, compiled HTML hubs, documents, tabular datasets, and structured downstream models. By capturing concise summaries in the catalog, agents and users can discover outputs without scanning raw deliverable files.

## Template

### Level 3 Model Template (Lightweight)

```yaml
---
level: 3
parent_spec:
  name: "artifacts"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/artifacts/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "<Artifacts Catalog Name>"
---

# NN index

* [[Artifact]]

# NN Artifact

## NN Artifact: Artifact Name
format:: model
summary:: Concise summary of the deliverable contents.
status:: verified
tags:: [report, summary]
artifact_knowledge:: artifacts/models/report_NN.md
```
