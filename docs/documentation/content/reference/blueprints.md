# bluepriNNts catalog

A **bluepriNNt** is a Level-2 (L2) domain schema: a specification file that declares the concepts, elements, fields, and matrices a domaiNN's kNNowledge documents must conform to. A kNNowledge document names its bluepriNNt in its `parent_spec`, and the validator resolves the schema from there. For the full abstraction chain, see [The four levels](../concepts/levels.md).

The catalog below is distributed with the ecosystem and is the authoritative list at [`iNNfo/specs/bluepriNNts/catalog.json`](../../../../iNNfo/specs/bluepriNNts/catalog.json). Each entry's **adopted** column is the `blueprint_version` currently published; the **tier** column is the distribution tier (`core` or `free`).

## Core bluepriNNts

The cogNNitive repository ships only the structural core bluepriNNts below. Domain bluepriNNts (vertical schemas) are authored and owned by their own domaiNNs and published independently as packages (`skills-manager.js publish`).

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
| `workspace` | `V_0-12-1` | free |

## Composing distributed bluepriNNts

BluepriNNt packages living in independent repositories (such as `cogNNitive_blueprints`) can be composed additively using `includes:` in local bluepriNNts. This enables extending canonical schemas with local concepts, fields, and cross-cutting matrices without copying or forking the upstream package. See [Compose distributed bluepriNNts](../how-to/compose-distributed-blueprints.md) for the complete pattern and walkthrough.

## See also

- [The four levels](../concepts/levels.md)
- [The specification chain](../concepts/specifications.md)
- [Compose distributed bluepriNNts](../how-to/compose-distributed-blueprints.md)
- [MCP tools](mcp-tools.md)
