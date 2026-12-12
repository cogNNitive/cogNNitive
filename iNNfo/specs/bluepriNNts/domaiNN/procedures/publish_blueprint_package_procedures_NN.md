---
level: 3
parent_spec:
  name: "procedures_V_0-10-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Publish a Blueprint Package Procedure"
slots:
  - { name: name, kind: value, required: true }
---

> `skills-manager.js publish` delivers the candidate `generate` wrote and never builds anything. Its gate is a completed `package-domain-as-blueprint` run of the same bluepriNNt whose `package-report` digest equals the candidate archive's and which recorded a passing showcase check; no flag skips it.

# NN Procedure

## NN Procedure: Publish a Blueprint Package
slug:: publish-a-blueprint-package
short_name:: Publish a package
summary:: Deliver the candidate of an owned bluepriNNt that passed its packaging run: a pull request to the curated catalog, or the files a third-party publisher uploads.
inputs_required:: @packaging-run
outputs_expected:: @publish-report
Covers one candidate of the owned bluepriNNt `{name}`, from a completed packaging run to a pull request on `cogNNitive/cogNNitive_blueprints` or an upload list. It does not cover merging that pull request, which the catalog maintainers decide. It starts when `package-domain-as-blueprint` completed for the candidate in `<parent of the domaiNN>/_packages/<slug>/`.

### NN Work: Publish the Package
slug:: publish-the-package
step_type:: task
input:: @packaging-run
output:: @publish-report
output_status:: verified
tool:: @ai-agent
executor:: agent
scope:: internal
Ask the author where the package goes, then preview the delivery, writing nothing:

```
node ~/.agents/skills/nn-skills-lifecycle/scripts/skills-manager.js publish {name} --domain <this domaiNN> --to curated --dry-run
```

For the curated catalog, run the same command without `--dry-run`. It needs `gh` installed and authenticated, opens one pull request from the branch `publish/<slug>-<version>` and prints its URL; it never pushes to `main` and never merges. For a third-party host, run `publish {name} --domain <this domaiNN> --to third-party [--address <base-url>]`: it prints the files to upload and, with `--address`, the package address `install --blueprint-url` accepts.

Complete this step with `procedure_record` (`action: complete`, `finish: true`), passing the `publish-report` output: the pull request URL, or the upload list and address the command printed. A refusal (`GATE_NOT_PASSED`, `VERSION_EXISTS`, `GH_UNAVAILABLE`) is recorded with `procedure_record` (`action: fail`) and the printed code.

# NN Tools

## NN Tools: AI Agent
slug:: ai-agent
scope:: internal
The agent running the procedure, which runs `skills-manager.js` and asks the author.

# NN Artifact

## NN Artifact: Packaging Run
slug:: packaging-run
kind:: file
required:: false
summary:: The completed run of `package-domain-as-blueprint` for `{name}` under `executions/`.

## NN Artifact: Publish Report
slug:: publish-report
kind:: file
verify:: human
summary:: The pull request URL, or the upload list and package address, as `publish` printed them.
