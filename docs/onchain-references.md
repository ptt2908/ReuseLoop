# On-chain References (CKB Testnet)

Last verified: 2026-12-01 (item 1 lifecycle added) against the public Testnet RPC/indexer (`get_transaction`, `get_live_cell`, `get_cells`, `get_transactions`). Times are Asia/Bangkok (UTC+7). Explorer links use `https://testnet.explorer.nervos.org`.

This page is the single reference for transaction hashes, out-points and code hashes. Other documents link here instead of repeating them.

## Administrator

| Field | Value |
|---|---|
| Lock | JoyID Testnet lock (`hash_type: type`) |
| Lock args | `0x0001ffc78d1e230d3411f37080b66c4b51116419e518` |
| Lock hash (stored in Registry/State args) | `0x874009f49fe3c4a5aa42357657440de11b03bb844b1a0a75722fa38cb6c92204` |
| Address | `ckt1qrfrwcdnvssswdwpn3s9v8fp87emat306ctjwsm3nmlkjg8qyza2cqgqq8lu0rg7yvxngy0nwzqtvmzt2ygkgx09rqkk6css` (`TESTNET_ADDRESS` in `app/src/App.tsx`) |

## Contract code (CP11.1)

The Registry and State Type Scripts use `hash_type: data1`, so they reference code by the ckb-blake2b hash of the binary. These bytes are fixed for the live Registry and State cells; a rebuilt binary with a different hash cannot replace them without a new deployment and new cells.

| Contract | Size | SHA-256 (pinned in app) | data1 code hash | Canonical code cell |
|---|---:|---|---|---|
| Registry | 57,304 B | `C45C0EDE3B95BF4A447FEC1AC18E7756175755D7F832AB964503E0EE19BC5A88` | `0x70549b22513313fa9aeeece6f37cb6ef020ae1c88b05233a4bcf0f573c639b88` | `0xeffd3bff…a40c:0` |
| State | 47,320 B | `376A80EE27C79ACC762AB1D828F17AA15499F41B05C2C07067F4429032418A03` | `0x4b5d489f90aa32e5698eed7855cd07d9c267c3d2447376ede29c8af235ba2df7` | `0xeffd3bff…a40c:1` |

Recover the exact files with `node scripts/recover-cp11-artifacts.mjs` (writes `artifacts/cp11/`). The app also loads them from the canonical code cells automatically.

## Deployments

| Role | Transaction | Block | Time | Used as cell dep |
|---|---|---:|---|---|
| **Canonical** | [`0xeffd3bffa01e3c24ce114633be043fa3103549de542414877da21e119120a40c`](https://testnet.explorer.nervos.org/transaction/0xeffd3bffa01e3c24ce114633be043fa3103549de542414877da21e119120a40c) | 22,997,921 | 2026-11-08 21:50 | Genesis, both registrations, all lifecycle transactions |
| Duplicate | [`0xdc8890aa1b904b3037095825e02982e7dc4a5aae25fbbc06cc348945f6aced9c`](https://testnet.explorer.nervos.org/transaction/0xdc8890aa1b904b3037095825e02982e7dc4a5aae25fbbc06cc348945f6aced9c) | 23,084,185 | 2026-11-16 23:19 | Not used |

Both transactions were signed by the administrator and contain byte-identical code cells (Type ID type scripts with different args). The duplicate was a second deployment made during Week 12/13 testing; it locks about 104,880 Testnet CKB and is otherwise harmless. Since Week 14 the app prefers the canonical out-points when both are live and refuses to build another deployment of code that is already live.

## Registry

| Field | Value |
|---|---|
| Registry ID | `0x3b1f5c7ca40ccb35c054e850185398cb2b07b0b7bbfbf1eed4ee1d6265790b60` |
| Genesis | [`0x5ba65a14e5f393589812f2ed5dfb00db68d12dbc8498d5fcf66c98493809bd6f`](https://testnet.explorer.nervos.org/transaction/0x5ba65a14e5f393589812f2ed5dfb00db68d12dbc8498d5fcf66c98493809bd6f) · block 22,998,717 · 2026-11-08 23:24 |
| Live cell (2026-11-30) | `0x851d6f428defd2871b0124ea3893249a24a2a30a09970463c4d2953381d71660:0` · 295 CKB |
| Data | schema `0x01`, item count 2 |
| Items | `0xe10d…f134` (item 1), `0x9f2e…48c2` (item 2) |

There is exactly one Registry on Testnet. Do not run Registry Genesis again.

## Items

### Item 1 — `0xe10d19809260fad918261fc2238683fc98fb76e4ac3a24d1f3ab3c39eb92f134`

First registration test after Genesis. Used in Week 14 to verify the full lifecycle with the Week 14 app.

| Action | Result | Block | Time | Transaction |
|---|---|---:|---|---|
| Item registered | AVAILABLE | 22,999,323 | 2026-11-09 00:39 | [`0x9d7496f2e7cdaa13e862b1d86c9c8edb042c7f48074914491dcb6fefb06a5ce4`](https://testnet.explorer.nervos.org/transaction/0x9d7496f2e7cdaa13e862b1d86c9c8edb042c7f48074914491dcb6fefb06a5ce4) |
| Borrow | BORROWED | 23,235,236 | 2026-11-30 23:56 | [`0xce6e201e728e16aa1a9d8be93a8b6bc495117aa71d7d7369b746bd0485ad435c`](https://testnet.explorer.nervos.org/transaction/0xce6e201e728e16aa1a9d8be93a8b6bc495117aa71d7d7369b746bd0485ad435c) |
| Confirm return | RETURNED | 23,235,262 | 2026-12-01 00:00 | [`0xb50f066209e0575b9689a74e29a5d84316326e1c84e52f5de79c6e6c4bdfcc37`](https://testnet.explorer.nervos.org/transaction/0xb50f066209e0575b9689a74e29a5d84316326e1c84e52f5de79c6e6c4bdfcc37) |
| Make available | AVAILABLE | 23,235,293 | 2026-12-01 00:05 | [`0x97e12b05d733203572a458875353b198071039a282dcd3ae8d3bd6b099921426`](https://testnet.explorer.nervos.org/transaction/0x97e12b05d733203572a458875353b198071039a282dcd3ae8d3bd6b099921426) |

Live State cell (2026-12-01): `0x97e12b05…1426:0`, status `AVAILABLE`.

### Item 2 — `0x9f2e2c5938cb346f0d23e112bdf763ff21293285c98967afd181c261f09948c2` (demo item)

| Action | Result | Block | Time | Transaction |
|---|---|---:|---|---|
| Item registered | AVAILABLE | 22,999,622 | 2026-11-09 01:23 | [`0x851d6f428defd2871b0124ea3893249a24a2a30a09970463c4d2953381d71660`](https://testnet.explorer.nervos.org/transaction/0x851d6f428defd2871b0124ea3893249a24a2a30a09970463c4d2953381d71660) |
| Borrow | BORROWED | 22,999,649 | 2026-11-09 01:26 | [`0xd88b93213ffcacac9ba691dae189f77c5a631380549246df2a8afb9fa4aa51a1`](https://testnet.explorer.nervos.org/transaction/0xd88b93213ffcacac9ba691dae189f77c5a631380549246df2a8afb9fa4aa51a1) |
| Confirm return | RETURNED | 22,999,692 | 2026-11-09 01:32 | [`0x3ac18f18c7831e44c369bae00282255adbfaa7f7b05e3bb572d062e0e5be2a1c`](https://testnet.explorer.nervos.org/transaction/0x3ac18f18c7831e44c369bae00282255adbfaa7f7b05e3bb572d062e0e5be2a1c) |
| Make available | AVAILABLE | 22,999,731 | 2026-11-09 01:37 | [`0x71574211cc4a674571b330ca9de6a1beb4215971d2e9911369e9e4865137a482`](https://testnet.explorer.nervos.org/transaction/0x71574211cc4a674571b330ca9de6a1beb4215971d2e9911369e9e4865137a482) |

Live State cell (2026-11-30): `0x71574211…a482:0`, status `AVAILABLE`.

## How to re-check

Paste in a browser console on any page (read-only):

```js
const rpc = (method, params) => fetch("https://testnet.ckb.dev/rpc", {
  method: "POST", headers: { "content-type": "application/json" },
  body: JSON.stringify({ id: 1, jsonrpc: "2.0", method, params }),
}).then((r) => r.json()).then((j) => j.result);
await rpc("get_live_cell", [{ tx_hash: "0xeffd3bffa01e3c24ce114633be043fa3103549de542414877da21e119120a40c", index: "0x1" }, true])
  .then((c) => [c.status, c.cell.data.hash]); // ["live", "0x4b5d…ba2df7"]
```
