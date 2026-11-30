# Week 14 Report - ReuseLoop Artifact Provenance, Review Readiness and Testnet Re-verification

**Reporting period:** 30 Nov - 6 Dec 2026  
**Participant:** Pham Tan Thinh  
**Program:** CKB Builder Track

## 1. Courses and Topics Completed

Week 14 focused on making ReuseLoop reviewable and verifiable by someone other than me, and on re-checking every claim in the documentation against CKB Testnet. The main topics covered were:

- **Contract Artifact Provenance**
  - How `hash_type: data1` binds live cells to the exact deployed bytes.
  - Recovering deployed binaries from code cells and verifying them against pinned hashes.
  - Why a rebuild can be repeatable on one machine yet differ from an earlier deployment.
- **On-chain Auditing with RPC and Indexer Queries**
  - `get_transaction`, `get_live_cell`, `get_cells` and `get_transactions` to reconstruct deployments, the Registry and each item's history.
- **Browser-level Failure Testing**
  - Simulating RPC drops and outages inside the page, JoyID rejection, and pending/confirmed submission states.
- **Review Packaging and CI**
  - A 10-minute review path, a feedback log with acceptance criteria, and GitHub Actions for the app and artifact hashes.

## 2. Exercises and Practical Work

### 2.1. On-chain Audit and Artifact Recovery

The pinned CP11.1 binaries were kept in `%TEMP%`, which was found empty. Querying Testnet showed:

- **Two deployments** by the administrator: the canonical `0xeffd3bff…a40c` (block 22,997,921), used by Genesis, both registrations and every lifecycle transaction, and a duplicate `0xdc8890aa…ced9c` (block 23,084,185, 16 Nov) with identical bytes, used by nothing. The Week 12 demo guide had cited the duplicate.
- Both deployments still hold the exact CP11.1 bytes (SHA-256 `C45C0EDE…5A88` / `376A80EE…8A03`).
- **One Registry** with two items: item 1 (`0xe10d…f134`, an earlier registration test that was undocumented) and item 2 (`0x9f2e…48c2`, the demo item).

I added `scripts/recover-cp11-artifacts.mjs`, which downloads the code cells, verifies SHA-256 before writing, and produced `artifacts/cp11/` with `SHA256SUMS`. All transactions, cells and code hashes are now in `docs/onchain-references.md`.

### 2.2. Duplicate-Deployment Bug and Read-only Lookup

The duplicate deployment left two live copies of each code cell. The app treated that as an error, so **lifecycle and registration previews had been failing since 16 Nov**. Changes:

- Previews now select the canonical code cell when duplicates are live.
- Building a deployment preview is refused when the same code is already live.
- Lookup and lifecycle preview load the CP11.1 binaries directly from the canonical code cells, with the same SHA-256 check as a selected file. Read-only lookup now needs no wallet and no files.
- Binary verification moved to `contractBinary.ts`; 14 unit tests were added.
- Three pre-existing lint errors were fixed, so `npm run lint` is clean.

### 2.3. Reproducible Contract Build

`scripts/find_clang` now detects the versioned `llvm-strip-18/17/16` packages, so `make build` works in Ubuntu 24.04/WSL without `CLANG`, `AR` or `OBJCOPY` overrides. `Cargo.lock` is now tracked. The rebuilt binaries (`76093815…` / `98db8bed…`) are identical to the Week 13 build, so the build is repeatable with this toolchain, but they differ from CP11.1 because the CP11.1 toolchain and dependency versions were not recorded and the binaries embed absolute paths. `docs/build-provenance.md` records the toolchain and the policy: the on-chain bytes are canonical and are never replaced by a rebuild.

### 2.4. Browser, JoyID and Testnet Verification

Run in Chrome against the local dev server:

- Read-only lookup of both items without a wallet.
- RPC WebSocket drops: the client fell back to HTTPS and the lookup still succeeded. Full outage: a clear failure within 10 s and a working retry.
- JoyID connection to the administrator address, then a rejected signature: no transaction, preview kept, retry possible.
- A full lifecycle on item 1 with JoyID approval and user-confirmed submission:

| Step | Transaction | Block |
|---|---|---:|
| Borrow | `0xce6e201e…ad435c` | 23,235,236 |
| Confirm Return | `0xb50f0662…bdfcc37` | 23,235,262 |
| Make Available | `0x97e12b05…921426` | 23,235,293 |

Each preview used the canonical State code cell, and the UI showed the pending ("do not resubmit") and confirmed states correctly. Item 1 is `AVAILABLE` again; the Registry and item 2 were unchanged.

### 2.5. Review Package

- `REVIEW.md`: clone, run, look up the demo item, verify hashes, and four focused review questions.
- `docs/review-feedback.md`: findings with priority, owner, acceptance criteria and status.
- `.github/workflows/ci.yml`: app lint, tests and build, plus a check that `artifacts/cp11` matches `SHA256SUMS` and the hashes pinned in the app.

## 3. Verification Results

| Check | Result |
|---|---|
| CP11.1 artifact recovery from Testnet | Passed; SHA-256 matches pinned values |
| WSL contract build (`make build`, no overrides) | Passed; same hashes as Week 13 |
| Contract tests (`make test`) | 77 passed |
| App tests (`npm test`) | 76 passed in 10 files |
| Lint (`npm run lint`) | Passed |
| App build (`npm run build`) | Passed; large-chunk warning remains (802 kB, 251 kB gzip) |
| Read-only lookup without wallet/files | Passed |
| RPC drop / outage / retry | Passed (raw error text noted as F-004) |
| JoyID connect and rejection | Passed |
| Lifecycle on item 1 (3 Testnet transactions) | Passed; blocks 23,235,236 / 23,235,262 / 23,235,293 |
| Community feedback | First review received on 2026-12-01 (see 5.1); follow-up planned for Weeks 15–16 |

## 4. Key Learnings

### 4.1. The Chain Is the Artifact Store for `data1` Scripts

Because the scripts are referenced by data hash, the deployed bytes are permanent and recoverable. Keeping a local copy is convenient, but the provenance record must point to the code cells.

### 4.2. Small On-chain Mistakes Can Break Off-chain Assumptions

A second deployment did not affect the contracts at all, but it broke an app rule that assumed one live code cell. Code that searches for cells should prefer a known canonical out-point and treat duplicates as expected.

### 4.3. "Repeatable" and "Reproducible" Are Different Claims

The build now produces the same bytes on this machine, but not the CP11.1 bytes. Pinning the toolchain, tracking `Cargo.lock` and removing embedded paths are needed before a future deployment can be reproduced by others.

### 4.4. Documentation Must Be Checked Against the Chain

Two documentation errors (the wrong deployment and an undocumented item) were only found by querying Testnet directly. The on-chain reference page is now the single source for hashes and out-points.

## 5. Challenges and Open Questions

### 5.1. First Community Feedback (2026-12-01)

A community reviewer, drawing on the same issue in another CKB project (CrowdCell), replied to the review questions:

- **Prioritize reproducible builds.** Of the three open areas, reproducible builds are the cheapest to fix and should come first.
- **Track the contract lockfile.** `reuse-loop-contracts/.gitignore` contained `/Cargo.lock`, so anyone rebuilding gets whatever dependency versions resolve that day and can end up with a different code hash. Tracking the contract lockfiles is what made deployed hashes reproducible for them.
- **Host `ar` on macOS.** Building outside the Docker script on a Mac, the host `ar` can drop `libc.o` from the `ckb-std` link and change the hash.
- **Single administrator is acceptable** for a Testnet MVP, because the README states the limitation plainly.

Response: the lockfile point is already partly addressed. Week 14 removed `/Cargo.lock` from `.gitignore` and committed the lockfile (branch `week-14`, not yet pushed when the feedback arrived). The remaining points will be checked and the code and documentation updated in **Weeks 15–16**; they are tracked as F-007 to F-009 in `docs/review-feedback.md`.

### 5.2. Other Open Items

- **Public indexer latency:** previews built right after a confirmation took 40–110 s (F-006).
- **UX polish (P2):** friendlier RPC error text (F-004), the Submit button label while JoyID is open (F-005), long Cell Data, and bundle size.
- **Program decisions pending:** final demo date, possible extension, and whether a hosted app is required.

## 6. Plan for Weeks 15–16

1. **Reproducible builds first (F-007).** Push the tracked `Cargo.lock`, pin the Rust toolchain, remove path dependence (`--remap-path-prefix` or the Docker script), and confirm that two independent builds (local WSL and CI) produce identical SHA-256 values. Record the result in `docs/build-provenance.md`.
2. **Archiver check (F-008).** Verify how the Makefile selects `AR` on macOS and Linux, make the build fail or warn when a non-LLVM `ar` is used, and document the supported build paths.
3. **Keep the single-administrator limitation explicit (F-009)** in the README and `REVIEW.md`; no change to the authorization model for the MVP.
4. Continue collecting feedback in Nervos Talk and Telegram, then decide on the P2 items (F-004 to F-006) and the bundle warning.
5. If a new deployment is ever needed, follow the policy in `docs/build-provenance.md` first.

## Week 14 Final Result

ReuseLoop's deployed contract code is now recoverable from Testnet and committed with verified hashes, the documentation matches the chain, and a reviewer can run the read-only demo without a wallet or files. A bug caused by a duplicate deployment, which had blocked every lifecycle and registration preview since 16 Nov, was fixed and verified with a full Borrow → Return → Available cycle on Testnet. The contract build works without overrides, all 77 contract tests and 76 app tests pass, lint is clean, and CI is ready. The first community review prioritized reproducible builds and accepted the single-administrator scope; its build findings will be checked and addressed in Weeks 15–16.
