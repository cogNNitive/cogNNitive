---
level: 3
parent_spec:
  name: "procedures_V_0-9-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-3-0"
title: "Using the domaiNN Blueprint"
---

# NN Procedure

## NN Procedure: Using the domaiNN Blueprint
slug:: using-the-domain-blueprint
short_name:: Set up a domaiNN
category:: transformation
summary:: Getting started with the domaiNN blueprint: declare the root document, register the models and the bluepriNNts each one follows, bring the sources in, and validate the domaiNN.
inputs_required:: @domain-root
outputs_expected:: @validated-domain
tags:: [procedure, domain, setup, models, sources, validation]

Covers one domaiNN from an undefined root to a validated domain with its sources imported. It does not cover the blueprint content of the models it registers, and it does not cover upgrading a domaiNN built on older bluepriNNt versions. It starts when a domaiNN has to be set up and maintained.

### NN Work: Declare the domain root
slug:: declare-the-domain-root
step_type:: task
next:: @register-models-and-bluepriNNts
condition:: The domaiNN has no root document yet
input:: @domain-root
output:: @domain-root
tool:: @console
executor:: human
scope:: internal
Name the root document exactly `domaiNN_NN.md` and declare there the domain's title, its directory conventions and the indexes of the models, sources, procedures and artifacts it holds. Current tooling never loads a legacy `workspace*.md` name, so a root under another name is invisible to every command below.

### NN Work: Register models and bluepriNNts
slug:: register-models-and-bluepriNNts
step_type:: task
next:: @import-sources-and-run-procedures
condition:: The domain root is declared
input:: @domain-root
output:: @registered-domain
tool:: @console
executor:: human
scope:: internal
List each kNNowledge model in the root's Models index and declare the bluepriNNt it follows in its `parent_spec`. A model whose `parent_spec` resolves to nothing validates against no schema, so register the parent before the model that needs it.

### NN Work: Import sources and run procedures
slug:: import-sources-and-run-procedures
step_type:: task
next:: @validate-domain-integrity
condition:: The models and their bluepriNNts are registered
input:: @registered-domain
output:: @processed-sources
tool:: @ai-agent
executor:: agent
scope:: internal
Bring the domain's sources into `sources/import/` with their sidecars, running the format procedure each one needs, then run the procedures the domain declares.

### NN Work: Validate domain integrity
slug:: validate-domain-integrity
step_type:: task
condition:: The sources are imported and the procedures ran
input:: @processed-sources
output:: @validated-domain
tool:: @console
executor:: human
scope:: internal
Check the domaiNN for consistency, concept drift and linkage between its models, against the bluepriNNts they follow. Fix what the validator names before declaring the domain usable.

# NN Tools

## NN Tools: Console
slug:: console
scope:: internal
The domaiNN console, where a person configures and inspects the domain.

## NN Tools: AI Agent
slug:: ai-agent
scope:: internal
The AI agent that imports sources and runs procedures on the person's behalf.

# NN Artifact

## NN Artifact: Domain Root
slug:: domain-root
The `domaiNN_NN.md` document at the root of the domaiNN.

## NN Artifact: Registered Domain
slug:: registered-domain
The domaiNN with its models listed and each one's bluepriNNt declared.

## NN Artifact: Processed Sources
slug:: processed-sources
The imported sources and the results of the procedures run on them.

## NN Artifact: Validated Domain
slug:: validated-domain
The domaiNN after its integrity validation passed.
