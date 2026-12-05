# Upstream corrections U2-1–U2-9
Branch: codex/verify-filter-20261203; delivery: no commit, push or PR without explicit confirmation.
Verification: keyless focused tests and applicable suites; retain evidence and report pending checks.

## Specs
- S1: Address U2-1–U2-9 in `artifacts/upstream-report-cognnitive-20261203-v2.md`, safely and robustly, without modifying the primary cogNNitive checkout.
- S2: Approval design is being investigated in the separately requested session; do not preempt its domain-configuration decisions.
- S3: Never run tests or scripts with WAVESPEED_API_KEY or REPLICATE_API_TOKEN in the environment.
- S4: coNNtent blueprint changes belong in its source domain and package; upstream work here must remain generic engine or tooling behavior.

## Tasks
- T1 | S1,S3,S4 | inline | done | U2-9 worktree-path filtering; delivered by PR #1242 (merge 7a7046b53, commit 80194085c)
- T2 | S1,S2,S3,S4 | inline | done | assess and address U2-1–U2-8; delivered by PR #1242 (merge 7a7046b53, commit 80194085c)

## Log
- L1: “Esto hay que solucionarlo ya, pero de forma segura y robusta”
- L2: New isolated worktree based on locally available origin/main 552aed5d4. No network fetch, primary working tree unchanged.
- L3: 2026-12-05: U2-1..U2-9 verified shipped by #1242; the source report file was not found, mapping taken from the #1242 PR body; S2 approval design does not gate any U2 item.
