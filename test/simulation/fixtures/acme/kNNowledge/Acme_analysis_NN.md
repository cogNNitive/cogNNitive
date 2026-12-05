---
level: 3
parent_spec:
  name: "acme-ops_V_0-1-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/test/simulation/fixtures/acme-ops_spec_NN.md"
blueprint_version: "V_0-1-0"
knowledge_version: "V_0-1-0"
title: "Acme Operational Analysis"
---

# NN Analysis

Operational analysis for the Acme simulation workspace.

# NN Assumptions

## NN Assumptions: Demand Grows In Q4
tags:: [market, seasonality]
sources:: [sources/import/market-report-2026.txt_sidecar_NN.md@## Q4 Outlook]
Seasonal demand in the north-east region grows during the fourth quarter.

## NN Assumptions: Unit Cost Falls
tags:: [cost]
sources:: [sources/import/market-report-2026.txt_sidecar_NN.md@## Cost Curve, sources/import/unit-costs.csv@SKU-014]
Unit cost declines as production volume increases.

# NN Risks

## NN Risks: Supplier Concentration
tags:: [supply-chain]
sources:: [sources/import/market-report-2026.txt_sidecar_NN.md@## Supplier Landscape]
A single supplier covers most of the critical component volume.

# NN Keys

## NN Keys: Logistics Capacity
tags:: [operations]
Warehouse throughput must absorb the Q4 peak without overtime.

# NN matrices: assumptions-risks matrix
| Assumptions \ Risks | Supplier Concentration |
| :--- | :---: |
| Demand Grows In Q4 | High |
| Unit Cost Falls | Low |
