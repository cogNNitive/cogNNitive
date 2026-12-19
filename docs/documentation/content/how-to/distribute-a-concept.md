# Distribute a concept

Give each instance of a concept its own kNNowledge document: declare the storage in the
bluepriNNt, create instance models, move or rename them, extract instances out of an existing
compact document, and remove them as recorded changes. This guide uses the `library` shape: a
Shelf that contains Books.

Read [Storage and identity](../concepts/storage-and-identity.md) first if the terms *instance
model*, *placement pattern* or *hierarchical id* are new.

## Quick path

1. Declare `storage`, `container` and `placement` on the concept in the bluepriNNt.
2. Create each instance with `add_model` and a hierarchical id, container first.
3. Rename or move an instance with `move_model`, retargeting its referrers in the same changeset.
4. Convert instances that sit in a compact document with `extract_instance`.
5. Remove an instance with `remove_model`, clearing or retargeting its referrers in the same changeset.
6. Ask your agent to run the domain check and fix anything it reports.

> [!NOTE]
> You normally ask your agent in plain words and review the proposal in the console, as described
> in [Review changesets](review-changesets.md). The change blocks below show what the agent writes
> and what you will see in that review. Every operation here is applied atomically and recorded,
> like any other change.

Operation failures come back as `errors[]` entries, each with a stable `code` and a message that
starts with that code; the changeset is `rejected` and nothing is written unless the table says
otherwise. A domain-check finding carries a `severity` of `error` or `warning`, and a message of
the form `<CODE>: <path or subject> - <what is wrong>; <fix>`.

## 1. Declare storage on a concept

Add the three properties to the concept's definition and bump the bluepriNNt's `blueprint_version`.
The bluepriNNt must pin iNNfo `V_0-7-0` or later.

```markdown
## NN Concept Definition: Shelf
slug:: shelf
type:: list
storage:: distributed
placement:: "shelves/{slug}/"

## NN Concept Definition: Book
slug:: book
type:: list
storage:: distributed
container:: Shelf
placement:: "{container}/books/{slug}/"
```

- Leave `storage` out for a compact concept. `Chapter` and `Passage` stay compact: they are elements of
  the Book instance model.
- A contained concept names its container with `container::` and starts its pattern with
  `{container}`.
- The pattern ends in `/`, has exactly one `{slug}` and uses lowercase kebab-case literals.

Ask your agent to validate the bluepriNNt. These are the diagnostics you can meet:

| Diagnostic | Fix |
|---|---|
| `STORAGE_UNKNOWN_MODE` | Use `compact` or `distributed`, or remove the property. |
| `PLACEMENT_REQUIRED` | Add `placement` to the distributed concept. |
| `PLACEMENT_FORBIDDEN` | Remove `placement` and `container` from a compact concept, or make it distributed. |
| `PLACEMENT_INVALID` | Correct the pattern: one `{slug}`, `{container}` first, no reserved segment (`archive`, `staging`, `specs`, `backups`, `kNNowledge`), trailing `/`. |
| `CONTAINER_NOT_DISTRIBUTED` | Declare the container concept distributed, or remove `container`. |
| `CONTAINER_CYCLE` | Break the loop: a container cannot sit, directly or indirectly, under its own contents. |
| `PLACEMENT_OVERLAP` | Change a pattern so two concepts of the bluepriNNt never match the same folder. |

## 2. Create an instance model

`add_model` with a `concept` creates the instance model at its placement path. The target is the
hierarchical id; its last segment is the slug and the rest must be an existing container.

```markdown
## NN Change: c-01
op:: add_model
target:: fiction/new-book
concept:: Book
blueprint_name:: library
blueprint_url:: https://example.com/bluepriNNts/library/spec_NN.md
name:: New Book
evidence:: decision
author:: agent
```

Result:

```
shelves/fiction/books/new-book/new-book_library_NN.md
```

The file starts with its instance root already in it (`## NN Book: New Book` with the slug
`new-book`), so it is valid immediately. Nothing is written under `kNNowledge/`.

- Name the concept explicitly with `concept::`. A bluepriNNt that declares any distributed concept
  requires it: without it the model would be a compact document holding every concept in `kNNowledge/`,
  so the change is refused with the code the domain check reports for that file
  (`MIXED_INSTANCE_MODEL` for two or more distributed concepts, `DISTRIBUTED_CONCEPT_IN_COMPACT_MODEL`
  for one) and nothing is written. With a bluepriNNt whose concepts are all compact, `concept::` is
  optional and the target is a plain id with no `/`, so the file goes to `kNNowledge/` as before.
- **Create the container first.** In one changeset, an `add_model` for the Shelf must come before
  the `add_model` for `new-shelf/intro`. Otherwise `ADD_MODEL_ORDER`.
- Elements of the instance are added afterwards with `add_element` and `update_field`, as for any
  document.

| Diagnostic | Meaning | Fix |
|---|---|---|
| `MIXED_INSTANCE_MODEL` / `DISTRIBUTED_CONCEPT_IN_COMPACT_MODEL` | The bluepriNNt declares distributed concepts and the `add_model` names none, so the model would be a compact document holding them in `kNNowledge/`. The message names the concepts and their placements. Nothing is written. | Add `concept::` naming the concept to instantiate and address the model by its hierarchical id. |
| `CONTAINER_MISSING` | The id's prefix is not an existing instance, for example `no-such-shelf`. Nothing is written. | Create the container first, in the same or an earlier changeset. |
| `ADD_MODEL_ORDER` | The container is created later in the changeset. | Reorder so the container comes first. |
| `ADD_MODEL_INVALID_TARGET` | The id is unsafe, the `concept::` does not belong to the bluepriNNt, or the placement rule rejects the id. | Fix the target or the `concept::` named in the message. |
| `ADD_MODEL_DUPLICATE` | Two `add_model` changes target the same id. | Merge them, or give one a different slug. |
| `MODEL_EXISTS` | The id is taken, or the placement folder is occupied. The existing file is untouched and dependent changes are conflicted. | Pick another slug, or edit the existing instance. |
| `BLUEPRINT_NOT_INSTALLED` | The domaiNN does not carry the bluepriNNt and the global store does not hold it. (When the store does hold it, the apply hydrates it into the domaiNN first and reports it under `hydratedBlueprints`.) Nothing is written. | Run the `skills-manager.js install` command the message names, then apply again. |
| `BLUEPRINT_UNRESOLVED` | The bluepriNNt could not be resolved. Nothing is written. | Check `blueprint_name` and `blueprint_url`. |
| `VALIDATION_FAILED` | The created model fails whole-file validation. Nothing is written. | Read the diagnostics it carries and correct the change. |

## 3. Move or rename an instance

`move_model` changes an instance's slug, its container, or both, in one atomic step. It moves the
instance root folder, renames the file stem if the slug changed, and rewrites the root `slug::`.
Instances nested under it move with it. Its id, and the ids of those nested instances, change.

Rename `poetry/intro` to `poetry/welcome`:

```markdown
## NN Change: c-01
op:: move_model
target:: poetry/intro
to:: poetry/welcome
evidence:: decision
author:: agent
```

Move it to another shelf by changing the container part of `to`:

```markdown
## NN Change: c-01
op:: move_model
target:: poetry/intro
to:: fiction/intro
evidence:: decision
author:: agent
```

**Retarget every referrer in the same changeset.** A reference to the old id that is left
unchanged is rejected with `MOVE_LEAVES_DANGLING_REFERENCES`. Add one `update_field` per referrer.
`propose_changeset` runs the same check and returns the missing `update_field` changes ready to
merge, so you do not have to find them by hand. For a hypothetical field `related_book` in
`poetry/pitch`:

```markdown
## NN Change: c-02
op:: update_field
target:: poetry/pitch@opening&related_book
from:: poetry/intro
to:: fiction/intro
evidence:: decision
author:: agent
```

What to expect:

- Element slugs do not change: `poetry/intro@00-opening` becomes
  `fiction/intro@00-opening`.
- Earlier changes recorded against the old id keep resolving, and `check_domain` reports no drift
  because of the move. Sealed changesets are never edited.
- The moved model's version is bumped only if its body changed. Nested instances are relocated
  without a version change.
- Changing a **title** is not a move. Use `update_field` on the title, or `rename_element` on the
  root.

| Diagnostic | Meaning | Fix |
|---|---|---|
| `MOVE_REQUIRES_INSTANCE` | The target is a compact model, not an instance model. | `move_model` applies to instance models only. For elements of a compact model, use `extract_instance`. |
| `MOVE_INVALID_TARGET` | The target or `to` is not a usable id, or the placement rule rejects the new id. | Fix the id the message names. |
| `MODEL_EXISTS` | The new id is taken. Nothing changes. | Choose a different slug or container. |
| `CONTAINER_MISSING` | The new container does not exist. | Create it first. |
| `MOVE_DESTINATION_OCCUPIED` | The destination folder already exists. The original folder and file are untouched. | Choose another slug, or move the existing folder first. |
| `MOVE_LEAVES_DANGLING_REFERENCES` | A reference to the old id is not retargeted. | Add the `update_field` changes, or take them from `propose_changeset`. |
| `VALIDATION_FAILED` | The result would be invalid, for example the new name breaks the naming rule. No file or folder changes. | Fix what the diagnostic names. |

If the destination folder is already occupied, the move is rejected and the original folder and
file are left as they were.

## 4. Extract instances from a compact document

Use `extract_instance` when a compact document, such as a registry of Books, holds instances of a
concept that is now distributed. It creates the instance model, moves the element and its
descendants (for a Book: Chapters and Passages) into it with their slugs unchanged, and removes them
from the source.

```markdown
## NN Change: c-01
op:: extract_instance
target:: PoetryBooks@intro
to:: poetry/intro
blueprint_name:: library
blueprint_url:: https://example.com/bluepriNNts/library/spec_NN.md
evidence:: decision
author:: agent
```

`PoetryBooks` is the illustrative id of a compact registry. The target is
`<compact-id>@<slug>`, and `to` is the new instance id.

What to expect:

- Field values, descendant slugs and citations are copied unchanged. `poetry/intro@00-opening`
  keeps its slug.
- The operation is recorded, so the moved units raise neither `UNIT_WITHOUT_RECORD` nor
  `EDITED_WITHOUT_RECORD`. Doing the same move by hand does raise them.
- Targets recorded for `PoetryBooks@intro` keep resolving to `poetry/intro`.
- The source document is bumped once. Each new instance model records only a result version.
- Extractions of one changeset that share a source are all-or-nothing: if one destination is
  occupied, none is created and every element stays.

| Diagnostic | Meaning | Fix |
|---|---|---|
| `EXTRACT_INVALID_TARGET` | The target is not `<compact-id>@<slug>`, `to` is not a hierarchical id, or the destination placement rejects the id. | Fix the target or `to` the message names. |
| `EXTRACT_REQUIRES_COMPACT` | The source is already an instance model. | Use `move_model`; extraction converts a compact element only. |
| `EXTRACT_ELEMENT_NOT_FOUND` | The source holds no element with that slug; the message lists the slugs it holds. | Use one of the listed slugs. |
| `EXTRACT_NOT_DISTRIBUTED` | The element's concept is not distributed in the bluepriNNt. | Declare the concept distributed first, or do not extract. |
| `EXTRACT_SLUG_MISMATCH` | `to` does not end in the element's slug. | Keep the slug: extraction never renames an instance. |
| `CONTAINER_MISSING` | The destination container does not exist. | Create it first. |
| `MODEL_EXISTS` | The instance already exists, so the registry holds a duplicate. | Do not extract. Remove the registry copy with `remove_element`. |
| `EXTRACT_DESTINATION_OCCUPIED` | The destination folder exists but holds no model with that id. | Clear or move that folder first. |
| `DISTRIBUTED_CONCEPT_IN_COMPACT_MODEL` | Reported by the domain check for a distributed concept still stored in a compact document. | `extract_instance`, or `remove_element` when an instance model already exists. |

The operation is also rejected, naming the problem, when the destination container is missing, when
an element cannot become a valid instance model, or when the element belongs to a concept that is
not distributed.

## 5. Remove an instance model

`remove_model` removes one instance model as a recorded change. `target` is the model id and the
change carries nothing else; `to` would make it a move, and an element payload would make it an
element change.

```markdown
## NN Change: c-01
op:: remove_model
target:: fiction/intro
evidence:: decision
author:: agent
```

What to expect:

- The file is deleted inside the same atomic apply that records the change. No copy is kept in an
  archive folder: the change block, the model's earlier changes and git history hold the content.
- The id becomes a terminal state. `check_domain` stops reporting `MODEL_WITHOUT_FILE` for it, and
  its units leave the live graph. The change log still answers for the removed units.
- An address to the removed id is `REF_MODEL_NOT_FOUND`, and the message names the changeset that
  recorded the removal. There is no successor: a move names one, a removal does not.
- No version is bumped and the changeset records no version transition for the id — a removed model
  has no next version.
- The folder the removal empties is pruned, stopping at the first folder that still holds something.

**Clear or retarget every referrer in the same changeset.** A reference that addresses the removed
id (or a descendant) is rejected with `REMOVE_LEAVES_DANGLING_REFERENCES`. Add one `update_field`
per referrer, with `to::` empty to clear it or the new target to retarget it. `propose_changeset`
runs the same scan and returns the missing `update_field` changes ready to merge.

| Diagnostic | Meaning | Fix |
|---|---|---|
| `REMOVE_REQUIRES_INSTANCE` | The target is a compact model. | `remove_model` removes an instance model only. Remove its elements with `remove_element`. |
| `REMOVE_INVALID_TARGET` | The target or `to` is not a usable id. | Fix the id the message names. |
| `REMOVE_MODEL_HAS_DESCENDANTS` | The model's folder still holds other models. The message names them. | Remove the children first, in their own changes. |
| `REMOVE_LEAVES_DANGLING_REFERENCES` | A reference to the removed id is not cleared. | Add the `update_field` changes, or take them from `propose_changeset`. |
| `MODEL_NOT_FOUND` | No instance model has that id. | Check the id, or `list_knowledge`. |

## 6. Check the domaiNN

Ask your agent to run the domain check. Layout problems appear in its `layout` section. Each
message names the path, the id when there is one, and the fix.

| Diagnostic | Fix |
|---|---|
| `PLACEMENT_MISMATCH` | Move the file to the folder the message shows. |
| `INSTANCE_NAME_MISMATCH` | Rename the file to the expected name shown. |
| `INSTANCE_SLUG_MISMATCH` | Make the root element's `slug::` equal the folder slug. |
| `CONTAINER_MISSING` | Create the container instance, or move the instance under an existing one. |
| `DUPLICATE_MODEL_ID` | Two documents derive the same id. Give one a different slug through `move_model`. |
| `DISTRIBUTED_CONCEPT_IN_COMPACT_MODEL` | Extract the instances, or remove the duplicate elements. |
| `MIXED_INSTANCE_MODEL` | Keep one distributed concept per instance model. |
| `MODEL_UNADDRESSABLE` | Make the document's bluepriNNt resolvable. Such a document has no id. |
| `RESERVED_MODEL_ID` | The id starts with `specs`; rename the file or its folder. |
| `MODEL_ID_INVALID` | Fix the id: the message names the segment or segment count the concept expects. |
| `DUPLICATE_SLUG` | Give each element of the model its own `slug::`. |
| `INSTANCE_SHADOWS_ELEMENT_ASSETS` | Warning. Rename the element or the instance so they do not share an `assets/` folder. |
| `BLUEPRINT_VERSION_SKEW` | Ask your agent to run [nn-update](../skills/nn-update.md). It repins every document of the bluepriNNt, or none. |
| `MODEL_WITHOUT_FILE` | A document touched by changes has no file. Restore it, or record the removal with `remove_model`. See the limit below. |
| `STALE_TARGET_MOVED` | A pending change names an instance renamed after its `base_version`; retarget it to the id the message names. |

References have their own codes (`REF_MODEL_NOT_FOUND`, `ADDRESS_MALFORMED` and others), listed in
[Storage and identity](../concepts/storage-and-identity.md) under *Reference diagnostics*.

## Limitations

- **Merging or splitting models is out of scope.** `move_model` keeps one model, `extract_instance`
  splits along a concept boundary, and `remove_model` removes one. Merging two instance models into
  one has no operation.
- **A removal is not a cascade.** The children of a container are removed by their own changes, and a
  referrer must be cleared or retargeted in the same changeset.
- **Migrating existing domaiNNs is a separate change.** `move_model` and `extract_instance` are the
  tools it will use. Until then a domaiNN that stores a concept both ways fails the domain check.
- **Chapter and Passage cannot be split** into their own files.
- **Extraction only goes from compact to distributed.**

## See also

- [Storage and identity](../concepts/storage-and-identity.md)
- [Review changesets](review-changesets.md)
- [Validate a domaiNN](validate-domain.md)
- [nn-update](../skills/nn-update.md)
- [MCP tools](../reference/mcp-tools.md)
