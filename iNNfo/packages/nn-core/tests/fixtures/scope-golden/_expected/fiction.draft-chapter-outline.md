---
level: 3
knowledge_version: "V_0-1-0"
title: "Single-visual chapters (Roll A) with a reviewed draft - Fiction (Ada)"
---

> This is an **iNNfo document**: open it with any text editor or view and edit it.

# NN Procedure

## NN Procedure: Draft Single-Visual Chapters (Roll A) for Fiction
slug:: draft-single-visual-chapters-roll-a-for-fiction
summary:: Turn one manuscript into an volume of single-visual chapters resolved by a reviewed draft.

## NN Step: Define the narrator
Define the narrator image once, before the review: Ada portrait (`shared/portraits/ada_<scenario>.png`), the SAME image for every portrait chapter.

## NN Step: Draft the chapters
Split the narration into single-visual chapters. Keep the shelf structure: `00 Opening -> 01 Intro (fixed) -> 02..N Chapters -> Closing`, every chapter a single visual.

## NN Step: Generate the HTML view
Run `node <nn-testlab>/scripts/build-draft-html.mjs <draft.json> --shelf shelves/fiction` on the draft to produce one self-contained HTML file.

## NN Step: Approve
Wait for the human approval of the plan hash before spending anything. Ada stays the narrator of every portrait chapter.
