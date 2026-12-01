---
level: 3
parent_spec:
  name: "procedures_V_0-1-0"
  url: "https://example.invalid/procedures_V_0-1-0.md"
knowledge_version: "V_0-1-0"
title: "Draft Chapter Outline"
slots:
  - { name: narrator_persona, kind: value, required: true, step: define-the-narrator }
  - { name: chapter_structure, kind: value, required: true, step: draft-the-chapters }
  - { name: tools_invocation, kind: value, required: true, step: generate-the-html-view }
---

# NN Procedure

## NN Procedure: Draft Single-Visual Chapters (Roll A) for {{shelf_name}}
slug:: draft-single-visual-chapters-roll-a-for-{{shelf_slug}}
summary:: Turn one manuscript into an volume of single-visual chapters resolved by a reviewed draft.

## NN Step: Define the narrator
Define the narrator image once, before the review: {{slot:narrator_persona}}

## NN Step: Draft the chapters
Split the narration into single-visual chapters. Keep the shelf structure: {{slot:chapter_structure}}

## NN Step: Generate the HTML view
Run {{slot:tools_invocation}} on the draft to produce one self-contained HTML file.

## NN Step: Approve
Wait for the human approval of the plan hash before spending anything. {{narrator}} stays the narrator of every portrait chapter.
