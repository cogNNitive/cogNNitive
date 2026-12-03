# Upstream corrections U2-1–U2-9
Branch: codex/verify-filter-20261203; delivery: no commit, push or PR without explicit confirmation.
Verification: keyless focused tests and applicable suites; retain evidence and report pending checks.

## Specs
- S1: Address U2-1–U2-9 in `artifacts/upstream-report-cognnitive-20261203-v2.md`, safely and robustly, without modifying the primary cogNNitive checkout.
- S2: Approval design is being investigated in the separately requested session; do not preempt its domain-configuration decisions.
- S3: Never run tests or scripts with WAVESPEED_API_KEY or REPLICATE_API_TOKEN in the environment.
- S4: coNNtent blueprint changes belong in its source domain and package; upstream work here must remain generic engine or tooling behavior.

## Tasks
- T1 | S1,S3,S4 | inline | in progress | U2-9 worktree-path filtering; no commit authorized
- T2 | S1,S2,S3,S4 | inline | pending | assess and address U2-1–U2-8, respecting approval-design dependency

## Log
- L1: “Esto hay que solucionarlo ya, pero de forma segura y robusta”
- L2: New isolated worktree based on locally available origin/main 552aed5d4. No network fetch, primary working tree unchanged.
