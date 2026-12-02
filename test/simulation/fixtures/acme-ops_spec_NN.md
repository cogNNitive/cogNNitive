---
spec_version: "V_0-5-0"
spec_url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/test/simulation/fixtures/acme-ops_spec_NN.md"
level: 2
parent_spec:
  name: "iNNfo_V_0-6-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/iNNfo_V_0-6-0_NN.md"
blueprint_version: "V_0-1-0"
title: "Acme Ops"
relationship_types:
  hierarchy:
    enabled: true
    via: index block
  evaluable_matrix:
    enabled: true
  graph_edge:
    enabled: false
  sequence:
    enabled: false
---

# NN index

* [[Analysis]]
  * [[Assumptions]]
  * [[Risks]]
  * [[Keys]]

# NN Concept Definition

## NN Concept Definition: Analysis
icon:: microscope
type:: category
color:: red
weight:: 80

## NN Concept Definition: Assumptions
icon:: circle-help
type:: weight
color:: red
weight:: 50

## NN Concept Definition: Risks
icon:: shield-alert
type:: weight
color:: red
weight:: 90

## NN Concept Definition: Keys
icon:: key
type:: weight
color:: red
weight:: 50

# NN Field Definition

## NN Field Definition: tags
concept:: *
type:: select
multiple:: true
description:: Open vocabulary ad-hoc tags and classification labels.

# NN Matrix Definition

## NN Matrix Definition: Assumptions-Risks Matrix
source:: Assumptions
target:: Risks
values:: [Max, Very High, High, Slightly High, Neutral, Slightly Low, Low, Very Low, Min]
widget:: set
description:: Scores how strongly each Risk threatens each Assumption.

# Acme Ops Blueprint

A fixture-owned blueprint for the simulation harness. It declares only the concepts the Acme workspace model uses, so the scenarios exercise the engine without depending on any blueprint the repository does not ship.
