# User Interface Glossary

This glossary guides English copy in the cogNNitive domain console and related
skills and procedures. The canonical vocabulary remains defined in
[`iNNfo/specs/vocabulary.json`](../../../iNNfo/specs/vocabulary.json); this page
explains how to use those terms in user-facing copy.

## Product terms

| Term | Meaning in the interface | Copy guidance |
|---|---|---|
| **domaiNN** | A container for knowledge documents, bluepriNNts, sources, procedures, and related files. | Keep the canonical spelling. Explain it as “your domaiNN” or “the domain container” when first introducing it. |
| **bluepriNNt** | A schema that defines concepts and their fields. | Keep the canonical spelling. Explain its role when the person needs to choose or manage one. |
| **kNNowledge** | The structured information represented by a knowledge document. | Treat it as uncountable. For concrete actions, say “document” rather than “a kNNowledge.” |
| **concept** | A type of content defined by a bluepriNNt. | Use when the distinction between a type and an individual item matters; otherwise give the specific type name. |
| **element** | One item inside a knowledge document. | Do not use as a synonym for a document or a file. |
| **collection** | The domaiNN-wide set of instances of one concept. | Use when referring to the set; use “items” for a general audience if the technical distinction is not needed. |
| **draft** | A proposed change retained by the console until it is reviewed or exported. | Say what is pending and what action will carry it forward. Avoid “unsent” unless the product actually sends it. |
| **change** | A proposed addition, correction, or other update to domain content. | Describe the affected item or outcome when possible, such as “Review 2 pending changes.” |
| **procedure** | A defined sequence of steps for completing a task. | Use a task-specific title that distinguishes it from other procedures. |
| **run** | One execution of a procedure. | Prefer “procedure run” when “run” alone could mean running software. |

## Labels and messages

- Start action labels with a verb and name the result: **Download response file**,
  **Review pending changes**, **Browse files**.
- Match the button to the behavior. Use “Send” only when the interface sends
  something to a recipient; use “Download” or “Save” when it creates a file.
- Describe a view by the task it supports, not by its layout. Prefer
  **Processing stages** to “Pipeline Flow” and **Browse files** to “Split Explorer.”
- Explain advanced search syntax in concise English help. Keep tokens such as
  `concept:` only when they are part of the actual search grammar.
- Keep button labels, placeholders, tooltips, empty states, errors, confirmations,
  and accessible names in English. Use the same term for the same object in every
  view.
- Accept deprecated vocabulary as a search or routing alias where needed, but
  use the canonical term in new interface copy. Preserve API names and file-format
  identifiers when changing them would alter behavior or compatibility.
