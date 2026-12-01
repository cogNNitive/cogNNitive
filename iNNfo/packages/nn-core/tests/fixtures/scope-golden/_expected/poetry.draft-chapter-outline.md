---
level: 3
knowledge_version: "V_0-1-3"
title: "Single-visual chapters (Roll A) with a reviewed draft - Poetry (Grace)"
---

> This is an **iNNfo document**: open it with any text editor and view and edit it.

# NN Procedure

## NN Procedure: Draft Single-Visual Chapters (Roll A) for Poetry
slug:: draft-single-visual-chapters-roll-a-for-poetry
summary:: Turn one manuscript into an volume of single-visual chapters resolved by a reviewed draft.

## NN Step: Define the narrator
Define the narrator image once, before the review: Grace portrait with a topic-related outfit and background, the SAME image for every portrait chapter (`books/<slug>/media/portrait_grace.png`).

## NN Step: Draft the chapters
Split the narration into single-visual chapters. Keep the shelf structure: `00 Opening -> 02..N Chapters -> Closing`, every chapter a single visual.

## NN Step: Generate the HTML view
Run `node tools/build-draft-html.mjs <draft.json>` on the draft to produce one self-contained HTML file.

## NN Step: Approve
Wait for the human approval of the plan hash before spending anything. Grace stays the narrator of every portrait chapter.
