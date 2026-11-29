---
level: 3
parent_spec:
  name: "procedures_V_0-9-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Using the Site Blueprint"
---

# NN Procedure

## NN Procedure: Using the Site Blueprint
slug:: using-the-site-blueprint
summary:: Getting started with the Site blueprint: choose the preset that carries every visual decision, declare the routes and their sections, then generate the pages with the generator that ships inside this same package.
inputs_required:: @site-idea
outputs_expected:: @generated-site

It starts when: Something has to be published as a website — a product, a course, a personal page — and the decision to make it look like something is still open.

### NN Work: Choose the Preset
slug:: choose-the-preset
step_type:: decision
next:: @declare-the-routes
condition:: One preset file in presets/ matches the tone the site needs
input:: @site-idea
tool:: @ai-agent
executor:: human
scope:: internal
decision:: Which of the six shipped presets carries this site? Open demo/ and compare them side by side rather than reading the token files one at a time; the choice sets every colour, type scale and spacing step the site will use.
Record the answer in `primary_preset` on the `Site` element. Do not restate a colour, a font or a spacing value anywhere in the model: if a token is wrong, the preset file is wrong and the fix belongs there.

### NN Work: Declare the Routes
slug:: declare-the-routes
step_type:: task
next:: @generate-and-verify
input:: @site-idea
output:: @site-structure
output_status:: verified
tool:: @ai-agent
executor:: agent
scope:: internal
Create one `Page` per route, with `page_path` in posix form and `page_purpose` written as a test the finished page must pass. Under each page, add the `Section` elements in reading order, then the `Component` elements each section is built from, with `component_source` pointing into `components/` of the embedded skill rather than at a file you invented.
A page whose `page_purpose` cannot be checked by a reader is not declared yet.

### NN Work: Generate and Verify
slug:: generate-and-verify
step_type:: task
condition:: Every page resolves its preset and every component_source exists
input:: @site-structure
output:: @generated-site
output_status:: verified
tool:: @ai-agent
executor:: agent
scope:: internal
Generate the pages from the model with the `nn-site-generator` skill embedded in this package — one generated file per `Page`, sections in declaration order, tokens read from the preset named by `primary_preset` or by `preset_override`.
Then verify the result against the schema rather than against the previous render: every route in the model exists on disk, no route exists that the model does not declare, and no generated page carries an analytics tag while `analytics_provider` is `none`.
