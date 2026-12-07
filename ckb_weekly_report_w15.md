# Week 15 Report - ReuseLoop Community Review Follow-up, Reproducible Builds and Safer Transaction Tracking

**Reporting period:** 7 - 13 Dec 2026  
**Participant:** Pham Tan Thinh  
**Program:** CKB Builder Track

## 1. Courses and Topics Completed

Week 15 answered the first two community reviews of ReuseLoop. The main topics covered were:

- **Reproducible CKB Script Builds**
  - Pinning the Rust toolchain and dependency versions (`rust-toolchain.toml`, `Cargo.lock`, `--locked`).
  - Removing machine-specific paths from RISC-V binaries with `--remap-path-prefix` and `-ffile-prefix-map`.
  - Why the C part of `ckb-std` must be archived with LLVM `ar`, and how a host `ar` changes the code hash.
  - Building in a pinned Docker image (`scripts/reproducible_build_docker`) and comparing hashes across machines in CI.
- **CKB Indexer Queries**
  - Searching by Type Script (`prefix` and `exact` modes, lock filter) instead of scanning a wallet by lock.
  - How CCC's `findCells` pages results, and what its `limit` argument actually means.
- **Transaction Submission Semantics**
  - Telling apart "submitted", "refused by the node" and "unknown" after a failed `send_transaction`, using `get_transaction`.
  - Keeping submission state across reloads without ever resending automatically.

## 2. Exercises and Practical Work

### 2.1. Community Review Triage

Two reviews arrived around the end of Week 14:

- **Telegram (1 Dec):** prioritize reproducible builds, track the contract lockfile, watch the macOS host `ar`, and keep single-admin as a documented MVP limitation. Logged in Week 14 as F-007 to F-009.
- **Nervos Talk, `tun_tunn03` (30 Nov):** 13 points with links to specific lines at commit `cb8c8ac`, covering:
  - the contract model;
  - single-admin recovery;
  - reproducible builds;
  - transaction tracking;
  - wallet and RPC handling;
  - cycle measurement.

  The Week 14 report missed this review, and the thread had no reply.

All points are now in `docs/review-feedback.md` as **F-010 to F-021**, each with priority, type (App / Contract / Build / Process) and acceptance criteria. Contract-level items (F-015 to F-020) change the code hash and need a decision about a new deployment (section 5.2).

One finding was more nuanced than reported. The review said lookups "only scan the admin's latest 500 cells". In the locked `@ckb-ccc/core` 1.23.0, `500` is the indexer page size and `findCells` keeps paging, so items were not dropped. Every lookup still scanned the whole administrator wallet, though, and its cost grew with the number of cells, so the fix below was still worthwhile.

### 2.2. Reproducible Contract Build (F-007, F-008)

| Change | Purpose |
|---|---|
| `reuse-loop-contracts/rust-toolchain.toml` pins rustc 1.99.1 and the RISC-V target; `make prepare` installs it | Same compiler on every machine |
| `CARGO_ARGS := --locked` in the root and contract Makefiles | Cargo fails instead of silently changing `Cargo.lock` |
| `--remap-path-prefix` (checkout → `/reuse-loop-contracts`, `CARGO_HOME` → `/cargo`) and `TARGET_CFLAGS=-ffile-prefix-map…` | Panic and assertion strings no longer contain `/home/<user>/…` |
| New `check-tools` step before `make build` | Stops unless `AR` and `OBJCOPY` report an LLVM version, so a host `ar` cannot silently produce a different archive |
| `.gitattributes` (LF for scripts, Makefiles, TOML, checksum files) | The Windows checkout had CRLF copies of `scripts/find_clang` and `SHA256SUMS`, which WSL cannot run or check |
| `scripts/find_clang` and `reproducible_build_docker` marked executable in git | They were stored as `100644`; every fresh Linux clone (and CI) failed to build. Found by this week's clean-clone check, see 3.1 |
| `.github/workflows/contracts.yml` | Clean Ubuntu 24.04 build + tests + AR-guard check, compared with `checksums-native.txt`; Docker build with the pinned `nervos/llvm-n-rust` image, compared with `checksums.txt` |
| `scripts/verify-w15.ps1` / `verify-w15-contracts.sh` | Local check: two clean clones at different paths must produce identical binaries |

`docs/build-provenance.md` now lists the supported build paths: Docker (canonical for a deployment), native Linux/WSL with clang 16+, and macOS through Docker or Homebrew LLVM. It also sets the policy for any future deployment. CP11.1 itself still cannot be reproduced, because its toolchain was never recorded; the on-chain bytes remain canonical.

### 2.3. Lookup by Type Script (F-010)

`lookupItemById` no longer scans the wallet:

1. **Registry:** an indexer query on the Registry code hash (`data1`, args prefix `0x`), filtered by the administrator lock.
2. **State cell:** an `exact` query on the item's full State Type Script. Its 97-byte args are fully determined by the item ID, the Registry type hash and the administrator lock hash.

Each candidate is still re-checked with `get_live_cell`, and 0 or more than 1 match is reported as an error. Seven unit tests cover:
- one Registry query plus one exact State query, and never a lock scan;
- item IDs with and without the `0x` prefix, in either letter case;
- an item that is not registered;
- a missing State cell;
- duplicate State cells;
- a stale Registry cell;
- missing contract binaries.

### 2.4. Transaction Tracking Across Errors and Reloads (F-011, F-012)

- **Send failure resolution (`resolveSendFailure`):**

  | What the app sees after a send error | Result |
  |---|---|
  | `get_transaction(expectedHash)` returns pending, proposed or committed | **Submitted** |
  | The node refused the transaction, or reports it as `rejected` | **Not submitted**: the signature is cleared and the preview must be rebuilt |
  | Anything else (transport error with no answer from the node, or the status check itself fails) | **Unknown**: never retried automatically |

  A duplicate-transaction error counts as submitted.
- **Persistent pending record (`pendingTransaction.ts`):** before `sendTransaction`, the lifecycle flow saves the expected hash, the signed transaction JSON, the item and the transition to `localStorage`. After a reload, or after an unknown outcome, the panel shows the pending transaction with an Explorer link, a **Check status** button and **Discard local record** (with confirmation). New previews are blocked until it is resolved, which also prevents back-to-back previews from reusing a fee cell while one transaction is pending (part of F-014). Storage errors are caught; if saving fails the UI says so and asks to keep the tab open.
- 7 new tests for send-failure resolution and 4 for the storage record.

Scope note: this is implemented for the item lifecycle flow, the one reviewers and the demo use. Registration, Genesis and deployment are one-off admin flows and keep their existing "uncertain" handling.

## 3. Verification Results

All checks were run by `scripts/verify-w15.ps1` on 7 Dec 2026, against clean clones of branch `week-15`. Details: `docs/verification-w15.md`. No Testnet transaction was signed or sent this week.

| Check | Result |
|---|---|
| Contract build in two clean clones at different paths (WSL, Ubuntu 24.04, rustc 1.99.1, clang-18) | Passed; **identical binaries**: `registry` 55,136 B `6fbde949…61ae4d`, `state` 46,200 B `9506fd7f…c121` |
| Machine-specific paths in the stripped binaries | None; only the remapped `/reuse-loop-contracts` and `/cargo` prefixes remain |
| AR guard (`make build AR=/usr/bin/ar`) | Refused as intended |
| Contract tests (`make test`) | 77 passed |
| App tests (`npm test`, Vitest) | 94 passed in 12 files (76 existing + 18 new) |
| Lint (`npm run lint`) | Passed |
| App build (`npm run build`) | Passed; large-chunk warning remains (808.82 kB, 252.96 kB gzip) |
| CI `contracts.yml`, native job (clean GitHub `ubuntu-24.04` runner) | Passed; build, 77 tests and AR guard OK, and **`sha256sum -c checksums-native.txt` matched the local WSL hashes** |
| CI `contracts.yml`, Docker job (pinned `nervos/llvm-n-rust` image) | Passed; first `checksums.txt` generated (to be committed and compared with the native hashes in Week 16) |
| CI app job and CP11.1 artifact-hash job | Passed |
| Browser check of the new pending-transaction UI | Not run; covered by unit tests (a live check needs a signed transaction) |

### 3.1. Issue Found by the Clean-Clone Check

The first verification run failed every contract build. `scripts/find_clang` and `scripts/reproducible_build_docker` had been committed without the executable bit. Earlier builds only worked because they ran in the Windows checkout under `/mnt/d`, where WSL marks every file executable. A reviewer cloning on Linux, or any CI runner, could not have built the contracts. The new `check-tools` guard stopped the build with a clear error rather than continuing with an empty `CLANG`. The modes were fixed in `b98973e`. The same run also showed that the first version of the verify script reported a failed build as passed; it now checks exit codes and that both binaries exist.

## 4. Key Learnings

### 4.1. "Locked" Is Not the Same as "Reproducible"

Tracking `Cargo.lock` fixes dependency versions, but the binary still depended on rustc, the archiver and where the repository and the cargo registry live on disk. Each of these needs its own control: a pinned toolchain, an LLVM-tool check, and path remapping.

### 4.2. Check Library Semantics Before Accepting or Rejecting a Finding

The 500-cell limit looked like a silent data-loss bug, but reading the CCC 1.23.0 implementation showed it was a page size. The finding still pointed at a real cost problem. Recording the precise behavior keeps the fix and the explanation honest.

### 4.3. A Send Error Is a Question, Not an Answer

A failed `send_transaction` call can mean the node refused the transaction, or that the response was lost after the node accepted it. Asking `get_transaction` first, and treating only an unexplained transport failure as unknown, avoids both double-submission and false alarms.

### 4.4. Contract Feedback Has a Deployment Cost

The contract findings are cheap in code but expensive on chain. Because `admin_lock_hash` is in every State cell's args and burns are rejected, CP11.1 items cannot move to new code, so a CP12 needs a new Registry and new items.

## 5. Challenges and Open Questions

### 5.1. Open Items Carried to Week 16

- F-013 (cell-dep liveness), F-014 (fee-cell exclusion), F-004 to F-006 (UX).
- F-015 to F-017 and F-020 on a `cp12` branch; ADRs for F-018 (Registry contention) and F-019 (admin recovery).

### 5.2. Decision Needed: CP12 Deployment

| Option | Summary |
|---|---|
| A | Implement CP12 and deploy it with the Docker pipeline, so others can rebuild the deployed hash |
| B | Implement and test CP12 on a branch without deploying |
| C | Document the contract findings as ADRs only |

The decision depends on the final demo date, which is still pending from the program.

## 6. Plan for Week 16

1. Commit `checksums.txt` from the Docker job and compare it with the native hashes; merge `week-15` into `main`.
2. App: F-013, F-014, F-004 to F-006, with browser checks.
3. Contracts on `cp12`: remove the lifecycle duplicate scan, add `RETIRED` with burn-from-`RETIRED`, add the loan-reference hash, and measure cycles for 1/10/100 items.
4. ADRs for Registry contention and admin recovery; decide on CP12 deployment.
5. Follow up in the Nervos Talk thread with the results.

## Week 15 Final Result

ReuseLoop now answers both community reviews:
- **Feedback log:** all 13 Nervos Talk points and the Telegram points are tracked as F-007 to F-021, with acceptance criteria.
- **Reproducible contract build:**
  - pinned toolchain, `--locked`, path remapping, and an LLVM-tool guard;
  - two clean builds at different paths in WSL and a clean GitHub runner produce byte-identical binaries;
  - the pinned Docker build also runs in CI.
- **Clean-clone failure fixed:** the verification also caught and fixed a long-standing problem that would have stopped any fresh clone from building.
- **Item lookup:** uses exact Type Script queries instead of scanning the administrator wallet.
- **Lifecycle transactions:** they survive reloads, and a failed send is resolved against the node before anything is called "uncertain".

All 77 contract tests and 94 app tests pass, and lint and build are clean. The contract-level findings and the decision on a CP12 deployment are planned for Week 16.
