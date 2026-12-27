# published-specs

## ADDED Requirements

### Requirement: Unpinned published specs are not served

The repository MUST NOT publish the following unpinned specification files under `https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/` or its `cogNNitive/cogNNitive` equivalent:
- `iNNfo/specs/business-model_V_0-3-0_NN.md`
- `iNNfo/specs/metrics_V_0-3-0_NN.md`
- `iNNfo/specs/organization_V_0-3-0_NN.md`
- `iNNfo/specs/projects_V_0-3-0_NN.md`
- `iNNfo/specs/defiNNe_V_0-1-0_NN.md`
- `iNNfo/specs/iNNfo_V_0-1-0_NN.md`
- `iNNfo/specs/iNNfo_V_0-2-0_NN.md`
- `iNNfo/specs/iNNfo_V_0-2-1_NN.md`
- `iNNfo/specs/iNNfo_V_0-2-2_NN.md`
- `iNNfo/specs/iNNfo_V_0-4-0_NN.md`

#### Scenario: A removed path is requested

- **WHEN** a client requests one of the listed paths on the `main` branch
- **THEN** the path does not exist
