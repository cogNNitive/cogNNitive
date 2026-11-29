---
level: 3
parent_spec:
  name: "procedures_V_0-9-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-4-0"
blueprint_version: "V_0-32-6"
title: "Using the coNNtent Blueprint"
---

# NN Procedure

## NN Procedure: Using the coNNtent Blueprint
slug:: using-the-conntent-blueprint
short_name:: Deliver a first episode
summary:: Walks a person from an empty folder to a delivered episode through six procedures, each run on its own.
Covers the walk from an empty folder to a delivered episode, through six procedures each run
on its own. The six are Set up the Domain, Define a Frame, Define a Character, Create a
Series, Plan an Episode and Produce an Episode. It does not cover the six themselves. It
covers no Deliver procedure: delivery is the automatic last stage of Produce an Episode. It
starts when a domaiNN folder still has to be set up and a first episode still has to be
delivered.

Each of the six is its own procedure document, and every step of this guide calls one of them.
In those documents every step declares its `executor`. `agent` names an agent, which reads,
proposes and runs a skill script once per value the run itself decided. `engine` is a script
under `~/.agents/skills/nn-conntent/scripts/`. `human` is a person's decision, or a person
acting in the domaiNN console section the step names.

A kNNowledge document changes only through a changeset. The four setup procedures are
conversational wizards. They ask one decision at a time, offer the default the current domaiNN
already implies, and summarise before proposing. Each ends in a sealed `proposed` changeset
that a person approves. Library files that are not kNNowledge documents may be written by the
wizard. They stay inert until an applied changeset references them.

Three companion procedures state how the wizards' decisions are written, field by field.
`create_series_procedures_NN.md` covers the Series document, the Scene Kind grammar, Chrome and
Presets. `configure_cascade_procedures_NN.md` sets a parameter at the domain, series or video
scope. `create_character_procedures_NN.md` covers the character folder, poses and voices. Two
more are generic production procedures a series may adopt.
`produce_video_procedures_NN.md` routes a video request that names no series.
`draft_scene_visuals_procedures_NN.md` drafts single-visual scenes on real material, behind a
media gate.

### NN Work: Set up the Domain
slug:: run-set-up-the-domain
call:: set_up_the_domain_procedures_NN.md
next:: @run-define-a-frame
Start a run of Set up the Domain on its own procedure document. This guide only orders the six.

### NN Work: Define a Frame
slug:: run-define-a-frame
call:: define_a_frame_procedures_NN.md
next:: @run-define-a-character
Start a run of Define a Frame on its own procedure document. This guide only orders the six.

### NN Work: Define a Character
slug:: run-define-a-character
call:: define_a_character_procedures_NN.md
next:: @run-create-a-series
Start a run of Define a Character on its own procedure document. This guide only orders the six.

### NN Work: Create a Series
slug:: run-create-a-series
call:: create_a_series_procedures_NN.md
next:: @run-plan-an-episode
Start a run of Create a Series on its own procedure document. This guide only orders the six.

### NN Work: Plan an Episode
slug:: run-plan-an-episode
call:: plan_an_episode_procedures_NN.md
next:: @run-produce-an-episode
Start a run of Plan an Episode on its own procedure document. This guide only orders the six.

### NN Work: Produce an Episode
slug:: run-produce-an-episode
call:: produce_an_episode_procedures_NN.md
Start a run of Produce an Episode on its own procedure document. This guide only orders the six.
