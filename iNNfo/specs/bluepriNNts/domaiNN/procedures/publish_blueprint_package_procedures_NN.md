---
level: 3
parent_spec:
  name: "procedures_V_0-14-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-2-0"
title: "Publish a Blueprint Package Procedure"
slots:
  - name: name
    kind: value
    required: true
    type: string
    label: Owned bluepriNNt name
    description: Name of the packaged owned bluepriNNt to publish.
  - name: target
    kind: value
    required: true
    type: select
    options: [curated, third-party]
    default: curated
    label: Publish destination
    description: Choose curated to open a catalog PR, or third-party to print upload instructions.
  - name: address
    kind: value
    required: false
    default: ""
    type: string
    label: Third-party base URL
    description: Optional public base URL used when target is third-party.
---

> `skills-manager.js publish` delivers the candidate `generate` wrote and never builds bytes. Its gate is a completed `package-domain-as-blueprint` run whose `package-report` digest matches the candidate archive and includes a passing showcase check; no flag skips it.

# NN Procedure

## NN Procedure: Publish a Blueprint Package
slug:: publish-a-blueprint-package
short_name:: Publish a package
category:: transformation
summary:: Preview and confirm delivery of a packaged bluepriNNt that passed its packaging run, then publish to the curated catalog or generate third-party upload instructions.
tags:: [procedure, domain, blueprint, publish, release]

Covers delivering one verified candidate of the owned bluepriNNt `{name}` from a completed packaging run to either a pull request on `cogNNitive/cogNNitive_blueprints` or a third-party upload list. It does not cover building the archive or merging catalog pull requests. A run starts when `package-domain-as-blueprint` has completed for the candidate archive.

### NN Step: Preview Publication
slug:: preview-publication
step_type:: task
next:: @confirm-publication
input:: {name}
output:: @publish-preview
tool:: @ai-agent
executor:: agent

Run `node ~/.agents/skills/nn-skills-lifecycle/scripts/skills-manager.js publish {name} --domain <domaiNN> --to {target} --dry-run` (with `--address {address}` when provided) to verify the packaging gate and preview delivery without writing anything. Record the dry-run output on `@publish-preview`, or fail the step with the printed refusal code (`GATE_NOT_PASSED`, `VERSION_EXISTS`, `GH_UNAVAILABLE`).

### NN Step: Confirm Publication
slug:: confirm-publication
step_type:: decision
decision:: Does the dry-run preview confirm the intended candidate archive, version, and destination?
next:: [publish → @publish-the-package, cancel → @abort-publication]
input:: @publish-preview
tool:: @console
executor:: human

Review the dry-run summary, archive digest, and destination `{target}`. Record `publish` to deliver the package, or `cancel` to stop without publishing. This confirmation is performed by the bluepriNNt author.

### NN Step: Publish the Package
slug:: publish-the-package
step_type:: task
input:: @publish-preview
output:: @publish-report
tool:: @ai-agent
executor:: agent

Run `node ~/.agents/skills/nn-skills-lifecycle/scripts/skills-manager.js publish {name} --domain <domaiNN> --to {target}` (passing `--address {address}` when `{target}` is `third-party`). Record the printed pull request URL or upload list and install address on `@publish-report`, then close the run with outcome `completed`.

### NN Step: Abort Publication
slug:: abort-publication
step_type:: task
input:: @publish-preview
tool:: @ai-agent
executor:: agent

Record why publication was cancelled and finish the run with outcome `cancelled`. Leave the remote catalog untouched.

# NN Tools

## NN Tools: AI Agent
slug:: ai-agent
The agent running `skills-manager.js publish` and recording dry-run and delivery outputs.

## NN Tools: Console
slug:: console
The domaiNN console where the author reviews the dry-run preview and confirms publication.

# NN Artifact

## NN Artifact: Publish Preview
slug:: publish-preview
kind:: file
at:: runs/{run}/outputs/publish-preview/preview.md
verify:: human
The dry-run output from `skills-manager.js publish --dry-run` confirming gate status and delivery plan.

## NN Artifact: Publish Report
slug:: publish-report
kind:: file
at:: runs/{run}/outputs/publish-report/publish-report.md
verify:: human
The pull request URL, or the third-party upload list and install address printed by `publish`.
