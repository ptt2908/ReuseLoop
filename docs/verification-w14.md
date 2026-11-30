# Week 14 Verification Log

Runner: `D:\CKB_prj\w14\run-w14.ps1` (PowerShell on Windows; contract steps through WSL). Branch `week-14`. No transaction was signed or sent by these checks.

## Build and test — 2026-11-30 23:21–23:23 (UTC+7)

| Step | Command | Result |
|---|---|---|
| Recover CP11.1 artifacts | `node scripts/recover-cp11-artifacts.mjs` | Passed. Registry 57,304 B and State 47,320 B downloaded from `0xeffd3bff…a40c`; SHA-256 matched the pinned values; written to `artifacts/cp11/` |
| Toolchain | `scripts/find_clang`, `rustc -vV`, `cargo -V` | `clang-18` detected without overrides; rustc/cargo 1.99.1; RISC-V target installed; Docker not installed. Details in [build provenance](build-provenance.md) |
| Contract build | `make build` | Passed in 14 s. `registry` 55,272 B `76093815…6a3f70`, `state` 46,312 B `98db8bed…a41502e8` (same as Week 13) |
| Contract tests | `make test` | **77 passed**, 0 failed |
| App tests | `npm test` | **76 passed** in 10 files (62 existing + 14 new in `canonicalContracts.test.ts`) |
| Lint | `npm run lint` | Passed with no findings (3 pre-existing errors fixed in Week 14) |
| App build | `npm run build` | Passed (`tsc -b` + Vite). Main chunk 802.20 kB, 251.04 kB gzip; existing large-chunk warning remains |

## Browser and JoyID checks

Recorded in the next section after the Day 4 session.
