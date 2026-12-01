---
level: 3
parent_spec:
  name: "procedures_V_0-9-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Draft Chapter Outline"
slots:
  - { name: shelf_profile, kind: value, required: false, step: split-the-book-into-chapters, default: "Keep the structure the shelf document declares." }
  - { name: narrator_recipe, kind: value, required: false, step: choose-the-narrator, default: "Use the same narrator for every chapter." }
---

# NN Procedure

## NN Procedure: Draft Chapter Outline
slug:: draft-chapter-outline
short_name:: Draft chapter outline
summary:: Turns one manuscript into a Book outline of Chapters.

## NN Step: Choose the narrator
executor:: human
{{slot:narrator_recipe}}

## NN Step: Split the book into chapters
executor:: agent
{{slot:shelf_profile}}
