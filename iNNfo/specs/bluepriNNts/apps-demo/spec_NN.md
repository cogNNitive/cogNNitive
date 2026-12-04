---
spec_version: "V_0-5-0"
spec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/apps-demo/spec_NN.md"
level: 2
parent_spec:
  name: "iNNfo_V_0-6-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-6-0_NN.md"
blueprint_version: "V_0-1-0"
title: "Apps Demo (experimental)"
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
---

# NN index

* [[Note]]

# NN Concept Definition

## NN Concept Definition: Note
icon:: file-text
type:: text
color:: blue
weight:: 100

# NN Field Definition

## NN Field Definition: tags
concept:: *
type:: select
multiple:: true
description:: Open vocabulary ad-hoc tags and classification labels.

## NN Field Definition: summary
concept:: Note
type:: string
description:: Free-form one-line summary of the note.

# NN Matrix Definition

# Apps Demo

## The smallest blueprint that ships an app (experimental)

## Philosophy

This blueprint exists to show the experimental **app** concept end to end. Its knowledge model is a single free-form `Note` concept, only so a domaiNN built from it is valid; the point is `apps/file-lister/`, a console app that lists the files of a folder of the domaiNN. See the "Apps" page of the documentation for the contract.

## Objectives

- Ship one app (`apps/file-lister/app.json` + `view.js`) inside a blueprint package.
- Keep the knowledge model minimal and valid against the `iNNfo_V_0-6-0` meta-template.

## Specification

### Concepts

| Concept | Type | Purpose |
|---|---|---|
| **Note** | `text` | A free-form container for notes |

### Fields

| Field | Concept | Type | Purpose |
|---|---|---|---|
| `tags` | `*` | `select` (multiple) | Open vocabulary ad-hoc tags and classification labels |
| `summary` | Note | `string` | Free-form one-line summary of the note |

### Apps

| App | Runtime | Permissions | Purpose |
|---|---|---|---|
| `file-lister` | `browser` | `read` of the folder configured as `folder` (default `sources`) | Scan a folder of the domaiNN and list its files |

## Template

### Level 3 Model Template (Lightweight)

```yaml
---
level: 3
parent_spec:
  name: "apps-demo"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/apps-demo/spec_NN.md"
knowledge_version: "V_x-y-z"
title: "<Your Model Name>"
---

# NN index
* [[Note]]

# NN Note
Your opening note here.
```

# Concept Guidance Documentation

## Note

### Summary
A free-form note.

### Description
The only concept of the demo blueprint. It carries no domain meaning; it only gives the domaiNN something valid to hold next to the app.
