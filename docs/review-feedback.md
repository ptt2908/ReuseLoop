# Review Feedback Log

Each item records where the feedback came from and how it will be closed. Priority: **P0** blocks the demo or is a correctness/security issue · **P1** should be fixed before final review · **P2** improvement, decided after triage.

| ID | Date | Source | Summary | Priority | Owner | Acceptance criteria | Status |
|---|---|---|---|---|---|---|---|
| F-001 | 2026-11-30 | Internal review (Week 14) | Second deployment on 2026-11-16 created duplicate live code cells, so lifecycle and registration previews failed with "Multiple live … code cells". | P0 | Pham Tan Thinh | Previews prefer the canonical out-points; duplicate deployment is refused; covered by unit tests; lifecycle transaction confirmed on Testnet. | Fixed and verified: three lifecycle transactions on item 1 confirmed 2026-12-01 ([verification log](verification-w14.md)) |
| F-002 | 2026-11-30 | Internal review (Week 14) | Read-only lookup required selecting binary files that only existed in `%TEMP%`, which had been cleared. | P0 | Pham Tan Thinh | Lookup works with no files and no wallet; binaries recoverable from chain and committed with SHA256SUMS. | Fixed in Week 14 |
| F-003 | 2026-11-30 | Internal review (Week 14) | Demo guide cited the duplicate deployment and an unreachable local report path; item 1 was undocumented. | P1 | Pham Tan Thinh | References match the chain; [on-chain references](onchain-references.md) added. | Fixed in Week 14 |
| F-004 | 2026-11-30 | Browser check 4.3b | When the RPC is unreachable the lookup shows the raw transport error ("Failed to fetch"). | P2 | Pham Tan Thinh | Network errors are shown as "Cannot reach CKB Testnet RPC/indexer; check the connection and retry", with the raw error in details. | Open |
| F-005 | 2026-11-30 | Browser check 4.2 | While JoyID is open, the disabled Submit button reads "Submitting or checking confirmation...", although nothing has been signed or submitted. | P2 | Pham Tan Thinh | The Submit label reflects the real state (e.g. "Waiting for signature") until a signed transaction exists. | Open |
| F-006 | 2026-12-01 | Browser check 4.7 | Building the next lifecycle preview right after a confirmation took 40–110 s while the public indexer caught up. | P2 | Pham Tan Thinh | The UI states that it is waiting for the indexer, or the demo guide sets that expectation. | Open |

## Community and program feedback

| ID | Date | Source | Summary | Priority | Owner | Acceptance criteria | Status |
|---|---|---|---|---|---|---|---|
| F-007 | 2026-12-01 | Community reviewer | Do reproducible builds first. `/Cargo.lock` in `reuse-loop-contracts/.gitignore` lets rebuilders resolve different dependency versions and get a different code hash; tracking contract lockfiles made deployed hashes reproduce in CrowdCell. | P1 | Pham Tan Thinh | `Cargo.lock` tracked (done in Week 14, `46ded62`); toolchain pinned; path-independent build; two independent builds (WSL and CI) give identical SHA-256, recorded in [build provenance](build-provenance.md). | Partly done; check and update in Weeks 15–16 |
| F-008 | 2026-12-01 | Community reviewer | Building outside the Docker script on macOS, the host `ar` can drop `libc.o` from the `ckb-std` link and change the hash. | P1 | Pham Tan Thinh | Makefile behavior verified; build fails or warns when `AR` is not LLVM `ar`; supported build paths documented. | Check and update in Weeks 15–16 |
| F-009 | 2026-12-01 | Community reviewer | Single administrator is acceptable for a Testnet MVP because the README states it plainly. | — | Pham Tan Thinh | README and `REVIEW.md` keep the limitation explicit. | Accepted; keep wording in Weeks 15–16 |
