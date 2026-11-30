# Review Feedback Log

Each item records where the feedback came from and how it will be closed. Priority: **P0** blocks the demo or is a correctness/security issue · **P1** should be fixed before final review · **P2** improvement, decided after triage.

| ID | Date | Source | Summary | Priority | Owner | Acceptance criteria | Status |
|---|---|---|---|---|---|---|---|
| F-001 | 2026-11-30 | Internal review (Week 14) | Second deployment on 2026-11-16 created duplicate live code cells, so lifecycle and registration previews failed with "Multiple live … code cells". | P0 | Pham Tan Thinh | Previews prefer the canonical out-points; duplicate deployment is refused; covered by unit tests; lifecycle transaction confirmed on Testnet. | Fixed in Week 14; Testnet confirmation in [verification log](verification-w14.md) |
| F-002 | 2026-11-30 | Internal review (Week 14) | Read-only lookup required selecting binary files that only existed in `%TEMP%`, which had been cleared. | P0 | Pham Tan Thinh | Lookup works with no files and no wallet; binaries recoverable from chain and committed with SHA256SUMS. | Fixed in Week 14 |
| F-003 | 2026-11-30 | Internal review (Week 14) | Demo guide cited the duplicate deployment and an unreachable local report path; item 1 was undocumented. | P1 | Pham Tan Thinh | References match the chain; [on-chain references](onchain-references.md) added. | Fixed in Week 14 |

## Community and program feedback

| ID | Date | Source | Summary | Priority | Owner | Acceptance criteria | Status |
|---|---|---|---|---|---|---|---|
| — | — | Nervos Talk / Telegram / program | No feedback received yet (Talk thread public since 2026-11-24; Telegram request sent). | — | — | — | Waiting |
