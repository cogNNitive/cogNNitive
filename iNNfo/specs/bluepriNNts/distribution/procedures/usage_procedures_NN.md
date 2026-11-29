---
level: 3
parent_spec:
  name: "procedures_V_0-9-0"
  url: "https://raw.githubusercontent.com/cogNNitive/cogNNitive-web/main/iNNfo/specs/bluepriNNts/procedures/spec_NN.md"
knowledge_version: "V_0-1-0"
title: "Using the Distribution Blueprint"
---

# NN Procedure

## NN Procedure: Using the Distribution Blueprint
slug:: using-the-distribution-blueprint
short_name:: Use the distribution blueprint
summary:: Getting started with the Distribution blueprint: decide that the domaiNN is worth packaging, run the packaging procedure, and keep the produced package as the unit you hand out.
inputs_required:: @domaiNN-directory
outputs_expected:: @blueprint-package-archive
Covers the first pass through the Distribution blueprint: deciding that a domaiNN is worth packaging, running the packaging procedure, and keeping the package as the unit handed out. It does not cover publishing a package, and it does not cover a domaiNN whose concepts still change with every model. It starts when a domaiNN has solved a problem another person could reuse.

### NN Work: Confirm the Domain Is Ready to Package
slug:: confirm-the-domain-is-ready-to-package
step_type:: decision
next:: @run-the-packaging-procedure
condition:: The domaiNN validates and its models resolve their parent specifications
input:: @domaiNN-directory
tool:: @ai-agent
executor:: agent
scope:: internal
decision:: Is the structure stable enough to publish? A blueprint whose concepts still change with every model is a blueprint others will have to re-learn; finish the structure first, package second.
Validate the domaiNN before answering: a domain with unresolved `parent_spec` links has no structure to consolidate. Answer yes only once the concepts have stopped changing with every model.

### NN Work: Run the Packaging Procedure
slug:: run-the-packaging-procedure
step_type:: task
next:: @store-and-hand-out
input:: @domaiNN-directory
output:: @blueprint-package-archive
output_status:: verified
tool:: @ai-agent
executor:: agent
scope:: internal
Run `package-a-domain-as-an-independent-blueprint` from this same package.

### NN Work: Store and Hand Out
slug:: store-and-hand-out
step_type:: task
condition:: The package verifies with no stale artifact
input:: @blueprint-package-archive
output:: @published-package
tool:: @ai-agent
executor:: human
scope:: internal
Keep the archive where it can be found — a folder, a repository, a page — and hand it out. Publishing (a landing page, a catalog entry, a paywall) is a separate decision and a separate step; the package is complete before it.

Record the result in a `Package` element of this blueprint, with `package_name`, `package_version`, `package_license` and `package_author`, when the domaiNN has to remember what it published.
