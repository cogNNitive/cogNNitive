# bluepriNNts catalog

A **bluepriNNt** is a Level-2 (L2) domain schema: a specification file that declares the concepts, elements, fields, and matrices a domaiNN's kNNowledge documents must conform to. A kNNowledge document names its bluepriNNt in its `parent_spec`, and the validator resolves the schema from there. For the full abstraction chain, see [The four levels](../concepts/levels.md).

The catalog below is distributed with the ecosystem and is the authoritative list at [`iNNfo/specs/bluepriNNts/catalog.json`](../../../../iNNfo/specs/bluepriNNts/catalog.json). Each entry's **adopted** column is the `blueprint_version` currently published; the **tier** column is the distribution tier (`core` or `free`).

## Core bluepriNNts

The cogNNitive repository ships only the structural core bluepriNNts below. Domain bluepriNNts (vertical schemas) are authored and owned by their own domaiNNs and packaged independently (`skills-manager.js generate`).

| bluepriNNt | Adopted version | Tier |
|---|---|---|
| `artifacts` | `V_0-5-3` | core |
| `blank` | `V_0-4-2` | core |
| `changes` | `V_0-17-0` | core |
| `domaiNN` | `V_0-4-2` | core |
| `executions` | `V_0-7-3` | core |
| `procedures` | `V_0-9-0` | core |
| `sidecar` | `V_0-2-2` | core |
| `sources` | `V_0-4-1` | core |

## Published bluepriNNts

Every other bluepriNNt is published as a package at
[blueprints.cognnitive.com](https://blueprints.cognnitive.com/). Each landing shows what the
bluepriNNt is for, its versions with their digests, and the phrase that installs it: tell your
agent `I want to use https://blueprints.cognnitive.com/<name>`.

| bluepriNNt | Landing |
|---|---|
| `analysis` | [blueprints.cognnitive.com/analysis](https://blueprints.cognnitive.com/analysis/) |
| `business` | [blueprints.cognnitive.com/business](https://blueprints.cognnitive.com/business/) |
| `business-model` | [blueprints.cognnitive.com/business-model](https://blueprints.cognnitive.com/business-model/) |
| `coNNtent` | [blueprints.cognnitive.com/coNNtent](https://blueprints.cognnitive.com/coNNtent/) |
| `design-presets` | [blueprints.cognnitive.com/design-presets](https://blueprints.cognnitive.com/design-presets/) |
| `documentation` | [blueprints.cognnitive.com/documentation](https://blueprints.cognnitive.com/documentation/) |
| `innovation` | [blueprints.cognnitive.com/innovation](https://blueprints.cognnitive.com/innovation/) |
| `metrics` | [blueprints.cognnitive.com/metrics](https://blueprints.cognnitive.com/metrics/) |
| `organization` | [blueprints.cognnitive.com/organization](https://blueprints.cognnitive.com/organization/) |
| `projects` | [blueprints.cognnitive.com/projects](https://blueprints.cognnitive.com/projects/) |
| `repository` | [blueprints.cognnitive.com/repository](https://blueprints.cognnitive.com/repository/) |
| `site` | [blueprints.cognnitive.com/site](https://blueprints.cognnitive.com/site/) |
| `source-package` | [blueprints.cognnitive.com/source-package](https://blueprints.cognnitive.com/source-package/) |
| `stakeholders` | [blueprints.cognnitive.com/stakeholders](https://blueprints.cognnitive.com/stakeholders/) |
| `visual-catalog` | [blueprints.cognnitive.com/visual-catalog](https://blueprints.cognnitive.com/visual-catalog/) |

## The `nature` block

A Level-2 bluepriNNt MAY declare a `nature` block in its frontmatter. It states how the
bluepriNNt's documents are structured and where their content comes from, so a consumer reads
the declaration instead of keeping a second compiled table of what each bluepriNNt is. The
block is optional: a bluepriNNt that declares none is treated as content, not as structure.

```yaml
nature:
  structure: catalog # optional role: see below
  ownership: derived
  role: catalog
```

### The three fields

| Field | Values | Required | Meaning |
|---|---|---|---|
| `structure` | `catalog` \| `members` \| `projection` | yes | Where a collection's elements come from. `catalog` keeps its instances as elements of one document; `members` gives each instance its own document; `projection` synthesises them from elsewhere. |
| `ownership` | `authored` \| `derived` | yes | Whether the content is authored and therefore proposable through a change, or `derived` and read-only because something else generates it. |
| `role` | `catalog` \| `changeset` \| `sidecar` \| `procedure` \| `procedure-execution` \| `knowledge` | **no** | The kind of document the bluepriNNt produces. |

`role` names what the bluepriNNt *produces*, which is a different question from what it
*installs*: it is the value `roleOf` reads to decide which surface renders the bluepriNNt's
documents (the console selects models by a `role` such as `procedure-execution`). It is
optional because a document's own name already decides its shape in several cases. A
bluepriNNt that declares no `role` falls back to its document shape — a `_procedures` catalog,
a changeset, a sidecar — and then to `knowledge`. Omitting `role` is therefore a declaration
that the fallback is correct, not a missing value.

### A role and a structure must not contradict each other

`role` and `structure` are validated as **one** declaration, the way `widget` and `type` are.
The allowed pairs are fixed:

| `role` | Required `structure` |
|---|---|
| `catalog` | `catalog` |
| `procedure` | `catalog` |
| `changeset` | `members` |
| `sidecar` | `members` |
| `procedure-execution` | `members` |
| `knowledge` | either one |

A contradiction is a hard error, not a warning: a `catalog` role on a `members` collection is
exactly how a view silently loses its elements. The validator reports
`NATURE_ROLE_STRUCTURE_MISMATCH` and resolves no nature at all, so the document is rejected
rather than rendered empty. An unknown value in any of the three fields is reported as
`NATURE_UNKNOWN_STRUCTURE`, `NATURE_UNKNOWN_OWNERSHIP` or `NATURE_UNKNOWN_ROLE`, and a `nature`
that is not a mapping is `NATURE_INVALID_SHAPE`.

### Why `domaiNN` and `blank` declare no collection

Of the core bluepriNNts, six declare their nature — `artifacts`, `sources`, `procedures`,
`changes`, `executions` and `sidecar` — and two declare **nothing on purpose**: `domaiNN`, the
container, and `blank`, the starting point.

Declaring a collection for either one would take the Knowledge view away from a domain created
from scratch. A blueprint that declares no `nature` carries no collection of its own, so the
new domaiNN keeps its Knowledge surface instead of inheriting an empty or wrong one. The
absence is the feature; do not "complete" these two blocks.

## Composing distributed bluepriNNts

BluepriNNt packages living in independent repositories (such as `cogNNitive_blueprints`) can be composed additively using `includes:` in local bluepriNNts. This enables extending canonical schemas with local concepts, fields, and cross-cutting matrices without copying or forking the upstream package. See [Compose distributed bluepriNNts](../how-to/compose-distributed-blueprints.md) for the complete pattern and walkthrough.

## See also

- [The four levels](../concepts/levels.md)
- [The specification chain](../concepts/specifications.md)
- [Compose distributed bluepriNNts](../how-to/compose-distributed-blueprints.md)
- [MCP tools](mcp-tools.md)
