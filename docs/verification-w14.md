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

## Browser and JoyID checks — 2026-11-30 23:35 to 2026-12-01 00:06 (UTC+7)

Chrome with the local Vite dev server (`npm run dev`) on branch `week-14`. RPC failures were simulated inside the page only, by patching `WebSocket.prototype.send` and `fetch` for the CKB RPC hosts; the Vite HMR socket was left untouched.

| # | Scenario | Result |
|---|---|---|
| 4.0 | Read-only lookup, fresh page, no wallet, no files | **Pass.** Item 2 `AVAILABLE` with 4 committed history entries; item 1 `AVAILABLE`. The CP11.1 code was loaded from the canonical code cells on first lookup (about 15–20 s) |
| 4.3a | RPC WebSocket drops every request | **Pass.** ccc fell back from `wss://testnet.ckb.dev/ws` to `https://testnet.ckb.dev/`; the UI stayed in its loading state and the lookup succeeded after about 40 s. No false "not found" |
| 4.3b | RPC fully unreachable (WebSocket and HTTPS) | **Pass with note.** Within 10 s the UI showed "Item lookup failed." and re-enabled the button. The message is the raw transport error ("Failed to fetch"); see F-004 |
| 4.3c | Retry after the network returns | **Pass.** Same lookup succeeded |
| 4.1 | Connect JoyID | **Pass.** Connected address equals the administrator address in [on-chain references](onchain-references.md#administrator) |
| 4.2 | Build Borrow preview for item 1, then reject in JoyID | **Pass.** Preview used the canonical State code cell `0xeffd…a40c:1` despite the duplicate deployment (the Week 13 code failed here). After rejection the UI showed "Lifecycle signing failed. User Rejected", kept the preview, kept Submit disabled and produced no transaction |
| 4.6 | Stale input | Covered by the submission-safety unit tests (Week 12); not repeated in the browser |
| 4.7 | Borrow → Confirm Return → Make Available on item 1 | **Pass.** Each step: preview reviewed, JoyID signature, user-confirmed submission, block confirmation, then the next preview built from the new live State cell. Transactions below |
| 4.8 | Pending state after submission | **Pass.** After submitting step 2 the UI showed "Submitted; do not resubmit" with all actions disabled until confirmation, then "Confirm Return confirmed … in block 23235262" |

| Step | Transition | Transaction | Block | Time (UTC+7) | Fee |
|---|---|---|---:|---|---:|
| 1 | AVAILABLE → BORROWED | [`0xce6e201e728e16aa1a9d8be93a8b6bc495117aa71d7d7369b746bd0485ad435c`](https://testnet.explorer.nervos.org/transaction/0xce6e201e728e16aa1a9d8be93a8b6bc495117aa71d7d7369b746bd0485ad435c) | 23,235,236 | 2026-11-30 23:56:57 | 0.00099140 CKB |
| 2 | BORROWED → RETURNED | [`0xb50f066209e0575b9689a74e29a5d84316326e1c84e52f5de79c6e6c4bdfcc37`](https://testnet.explorer.nervos.org/transaction/0xb50f066209e0575b9689a74e29a5d84316326e1c84e52f5de79c6e6c4bdfcc37) | 23,235,262 | 2026-12-01 00:00:46 | 0.00099140 CKB |
| 3 | RETURNED → AVAILABLE | [`0x97e12b05d733203572a458875353b198071039a282dcd3ae8d3bd6b099921426`](https://testnet.explorer.nervos.org/transaction/0x97e12b05d733203572a458875353b198071039a282dcd3ae8d3bd6b099921426) | 23,235,293 | 2026-12-01 00:05:01 | 0.00099140 CKB |

After step 3: item 1 State cell `0x97e12b05d733203572a458875353b198071039a282dcd3ae8d3bd6b099921426:0` is `AVAILABLE`; the Registry cell (`0x851d…1660:0`, count 2) and the item 2 State cell are unchanged. Building each lifecycle preview took 40–110 s while the public indexer caught up with the previous block (F-006).

Evidence: [read-only lookup](../evidence/13_w14_readonly_lookup_no_wallet.jpg), [item 1 after the cycle](../evidence/11_w14_item1_available_after_cycle.jpg), [item 1 history](../evidence/12_w14_item1_lifecycle_history.jpg).

### Notes for automated testing

The app asks for confirmation with `window.confirm` before every Testnet submission. Browser automation cannot click through a native dialog, so the submissions above were confirmed by the user in Chrome. This is intended for manual use; an end-to-end test harness would need to stub the dialog.
