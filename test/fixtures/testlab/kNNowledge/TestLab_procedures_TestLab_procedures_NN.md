---
level: 3
parent_spec:
  name: "procedures_V_0-8-0"
  url: "iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-3-0"
title: "TestLab Verification Procedures"
---

# NN Procedure

## NN Procedure: TestLab Guided Verification
slug:: testlab-guided-verification
category:: audit
summary:: Walk through the generated domain console and confirm that Element 1B of the coverage model shows its changeset lineage.
End-to-end walkthrough that proves the changeset lineage pipeline: open the generated domain console, enable Review mode, open Element 1B of the TestLab Coverage Model, and confirm that it shows the applied review change fb-001. It then shows how a reviewer proposes a new change.

### NN Step: Open the Domain Console
slug:: open-the-domain-console
executor:: human
step_type:: task
next:: @enable-review-mode
scope:: internal

Precondition: A generated console exists at the domain root.
Open domaiNN_console.html at the domain root. It is a single self-contained file: double-click it and it runs offline in any browser.

### NN Step: Enable Review Mode
slug:: enable-review-mode
executor:: human
step_type:: task
next:: @open-element-1b
scope:: internal

Precondition: The domain console is open.
Click "Review mode" in the top banner. Until this is on, element field anchors are not clickable and the review modal cannot be opened.

### NN Step: Open Element 1B
slug:: open-element-1b
executor:: human
step_type:: task
next:: @read-the-changeset-lineage
scope:: internal

Precondition: Review mode is enabled.
Open the TestLab Coverage Model and click a field row of Element 1B (for example the "photo" row). The element modal opens with two tabs: Edit and History & Provenance.

### NN Step: Read the Changeset Lineage
slug:: read-the-changeset-lineage
executor:: human
step_type:: decision
next:: @propose-a-change-in-the-console
scope:: internal

Precondition: The element modal is open on Element 1B.
Switch to the "History & Provenance" tab. Under "Changeset Lineage & Revision History" you must see the applied review change fb-001: author "reviewer", the UTC timestamp 2026-10-10T12:00:00.000Z, and its note. If the section reads "No recorded prior changesets", the change did not reach the console and the lineage pipeline is broken.

### NN Step: Propose a Change in the Console
slug:: propose-a-change-in-the-console
executor:: human
step_type:: task
next:: @copy-the-changeset-prompt
scope:: internal

Precondition: Review mode is enabled.
Change a field value or leave a comment in the element modal to record a draft. This is how a reviewer proposes a change without editing the model by hand.

### NN Step: Copy the Changeset Prompt
slug:: copy-the-changeset-prompt
executor:: human
step_type:: task
scope:: internal

Precondition: At least one draft is pending.
Click "Export changes", then "Copy Changeset Prompt", and paste the result to the agent. The agent writes the changeset into changes/ and applies it; the engine seals the proposal and rewrites the touched field's citation, so the lineage grows with the next regeneration.
