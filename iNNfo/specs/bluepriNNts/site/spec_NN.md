---
spec_version: "V_0-5-0"
spec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/site/spec_NN.md"
level: 2
parent_spec:
  name: "iNNfo_V_0-6-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-6-0_NN.md"
blueprint_version: "V_0-1-0"
title: "Site App"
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
  - id: "build-a-site"
    name: "Build a Site"
    path: "procedures/usage_procedures_NN.md"
---

# NN index

* [[Site]]
* [[Page]]
* [[Section]]
* [[Component]]

# NN Concept Definition

## NN Concept Definition: Site
icon:: globe
type:: text
color:: blue
weight:: 100

## NN Concept Definition: Page
icon:: file
type:: category
color:: blue
weight:: 90

## NN Concept Definition: Section
icon:: layout
type:: category
color:: blue
weight:: 80

## NN Concept Definition: Component
icon:: box
type:: category
color:: blue
weight:: 70

# NN Field Definition

## NN Field Definition: site_name
concept:: Site
type:: string
description:: Human-readable name of the site, used as the title and the default brand label.

## NN Field Definition: site_url
concept:: Site
type:: string
description:: Production origin the site is served from, written as an absolute https URL without a trailing path.

## NN Field Definition: tagline
concept:: Site
type:: markdown_inline
description:: One-sentence promise the landing page leads with.

## NN Field Definition: primary_preset
concept:: Site
type:: select
options:: [glassmorphism, morado-nazareno, neo-brutalism, nn-shad-cn, nordic-warm-editorial, sleek-dark]
description:: The design preset that supplies every visual token on the site. The six values are the presets shipped in presets/ inside this package's embedded skill.

## NN Field Definition: analytics_provider
concept:: Site
type:: select
options:: [none, plausible, umami, google]
description:: Script the generated pages load for traffic measurement. Absent or `none` means no analytics tag is emitted.

## NN Field Definition: contact_endpoint
concept:: Site
type:: string
description:: Absolute URL or mailto address the contact form posts to. Absent when the site ships no contact form.

## NN Field Definition: page_path
concept:: Page
type:: string
description:: Site-root-relative route the page is rendered at, in posix form, starting with a slash. `/` is the landing page.

## NN Field Definition: page_title
concept:: Page
type:: string
description:: Title of the page, used for the tab, the heading and the navigation label.

## NN Field Definition: page_purpose
concept:: Page
type:: markdown_inline
description:: What the visitor must be able to do after reading this page. It is the test the page is written against.

## NN Field Definition: preset_override
concept:: Page
type:: select
options:: [glassmorphism, morado-nazareno, neo-brutalism, nn-shad-cn, nordic-warm-editorial, sleek-dark]
description:: Optional preset that overrides the site preset for this page only. Absent means the site preset applies.

## NN Field Definition: section_kind
concept:: Section
type:: select
options:: [hero, feature, grid, proof, cta, faq, footer]
description:: The layout role of the section, which decides where it sits in the page and how it reads.

## NN Field Definition: section_heading
concept:: Section
type:: string
description:: Visible heading of the section. Absent for a section whose content speaks for itself, such as a logo grid.

## NN Field Definition: component_type
concept:: Component
type:: select
options:: [nav, card, badge, table, kpi, form, chart]
description:: The reusable element the section is built from.

## NN Field Definition: component_source
concept:: Component
type:: string
description:: Repository-relative path of the reference implementation the component is generated from, inside components/ of the embedded skill.

# NN Matrix Definition

# Site Template

## Turning a named promise into pages a visitor can read

## Philosophy

A site is an argument, not a folder of HTML. This blueprint declares the argument as structure — one `Site` holding its name, origin, preset and the two integrations a small site actually needs, a tree of `Page` elements for the routes, `Section` elements for the order of each page, and `Component` elements for the pieces that repeat.

The visual half lives in exactly one place. The six presets ship as token files inside `presets/` in this package's embedded skill, and `primary_preset` names which one applies. Nothing in the schema restates a colour, a font or a spacing step: a preset is referenced, never copied. That is why this blueprint can ship a design system without owning one.

## Objectives

- Declare the site's structure so its pages can be written, regenerated and reviewed without reading the generated markup.
- Keep design tokens in a single source — the presets shipped with the embedded skill — so a schema change cannot desynchronise a palette.
- Model only the integrations a small site needs (analytics, contact), so the generated output carries no tag nobody asked for.
- Ship the generator with the thing it generates, so a consumer installs one package and gets both the schema and the skill that fills it.

## Specification

### Concepts

| Concept | Type | Purpose |
|---|---|---|
| **Site** | `text` | One site: its name, origin, preset and integrations |
| **Page** | `category` | One route of the site |
| **Section** | `category` | One block of a page, in order |
| **Component** | `category` | A reusable element a section is built from |

### Fields

| Field | Concept | Type | Purpose |
|---|---|---|---|
| `site_name` | Site | `string` | Title and default brand label |
| `site_url` | Site | `string` | Production origin |
| `tagline` | Site | `markdown_inline` | The promise the landing page leads with |
| `primary_preset` | Site | `select` | Which shipped preset supplies every token |
| `analytics_provider` | Site | `select` | Which measurement script, if any |
| `contact_endpoint` | Site | `string` | Where the contact form posts |
| `page_path` | Page | `string` | Route, posix, starting with `/` |
| `page_title` | Page | `string` | Tab, heading and navigation label |
| `page_purpose` | Page | `markdown_inline` | What the visitor must be able to do |
| `preset_override` | Page | `select` | Per-page preset override |
| `section_kind` | Section | `select` | Layout role of the section |
| `section_heading` | Section | `string` | Visible heading |
| `component_type` | Component | `select` | Kind of reusable element |
| `component_source` | Component | `string` | Reference implementation inside the embedded skill |

### Relationship Types

| Type | Enabled | Representation |
|---|---|---|
| Hierarchy | ✅ | index block (wikilinks) |
| Evaluable matrix | ❌ | Not applicable |
| Graph edge | ❌ | Not applicable |
| Sequence | ❌ | Not applicable |

## Package contract

The package root is `spec_NN.md`, `blueprint.json`, `procedures/` and `skills/`. It is a blueprint package rather than a standalone skill: `skills/nn-site-generator/` is embedded, so installing the blueprint delivers the generator, and there is no separate `skills/nn-site-generator` entry in `manifest/source.yaml`.

The embedded skill owns three folders, and the schema points at them instead of duplicating them:

- `presets/` holds one Markdown token file per preset, named after the `primary_preset` and `preset_override` values. Adding a preset is a file plus an `options::` entry together, never an option without a file.
- `components/` holds the reference implementation and guidance for each `component_type`.
- `demo/` is the interactive showcase a consumer opens to compare presets before choosing one.

## Template

### Level 3 Model Template

```yaml
---
level: 3
parent_spec:
  name: "site"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/site/spec_NN.md"
knowledge_version: "V_x-y-z"
title: "<site_name> Site"
---

# NN index
* [[Site]]
* [[Page]]
* [[Section]]
* [[Component]]

# NN Site

site_name:: <name>
site_url:: https://<host>
tagline:: <one sentence>
primary_preset:: nordic-warm-editorial
analytics_provider:: none

# NN Page

page_path:: /
page_title:: <title>
page_purpose:: <what the visitor can do>

# NN Section

section_kind:: hero
section_heading:: <heading>

# NN Component

component_type:: nav
component_source:: components/deployment.md
```

## Examples

A site that sells one course declares `/` with a hero, a proof section and a call to action, `/curriculum` with a grid, and `/contact` with a form whose `contact_endpoint` is a mailto address. It sets `primary_preset:: nordic-warm-editorial`, overrides the preset on `/curriculum` with `nn-shad-cn` because the grid needs denser type, and emits no analytics tag because `analytics_provider` is `none`.

# Concept Guidance Documentation

## Site

### Summary
The root element: what the site is called, where it lives, how it looks, and which two integrations it carries.

### Description
`primary_preset` is the only place a visual decision is recorded. It exists so that the six token files in the embedded skill can change without a schema change, and so that regenerating the site never means re-deciding its palette.

## Page

### Summary
One route. Its `page_purpose` is a test, not a description: a page whose reader cannot do what the purpose names is not finished, whatever it looks like.

## Section

### Summary
One block in the page's argument. `section_kind` decides placement and rhythm; the order the sections appear in the model is the order they render in.

## Component

### Summary
The repeatable unit. `component_source` points into `components/` of the embedded skill so the generator reads one canonical implementation instead of improvising a second one.
