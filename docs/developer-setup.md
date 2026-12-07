# Developer Setup and Artifact Recovery

This guide starts the app, explains where the exact CP11.1 contract binaries come from, and shows how to rebuild and test the contracts. The project uses the public CKB Testnet and does not require Docker.

## Prerequisites

- Node.js and npm compatible with the versions locked in `app/package-lock.json` (Node 18+ for the recovery script).
- Chrome or another modern browser.
- Network access to the CKB Testnet RPC and indexer.
- For read-only lookup: nothing else. The app reads the administrator's cells through `TESTNET_ADDRESS` and loads the verified contract code from Testnet.
- For lifecycle or registration transactions: the administrator JoyID CKB Testnet signer. Do not enter a seed phrase or private key in the app.
- For rebuilding/testing contracts: WSL (Ubuntu) with Rust, the `riscv64imac-unknown-none-elf` target and Clang/LLVM 16+ (see [build provenance](build-provenance.md)).

## Start the frontend

From the repository root in PowerShell:

```powershell
Set-Location .\app
npm ci
npm run dev
```

Open the local URL printed by Vite, normally `http://localhost:5173`, then enter an Item ID and click **Look up item**. On the first lookup the app loads the Registry and State binaries from their canonical Testnet code cells and checks their SHA-256 before using them; no file selection is needed.

## CP11.1 contract artifacts

The live Registry and State cells use `hash_type: data1`, so they are bound to these exact bytes. The canonical copy is on chain; a copy is committed in `artifacts/cp11/`.

| Artifact | SHA-256 | Canonical code cell |
|---|---|---|
| Registry | `C45C0EDE3B95BF4A447FEC1AC18E7756175755D7F832AB964503E0EE19BC5A88` | `0xeffd3bffa01e3c24ce114633be043fa3103549de542414877da21e119120a40c:0` |
| State | `376A80EE27C79ACC762AB1D828F17AA15499F41B05C2C07067F4429032418A03` | `0xeffd3bffa01e3c24ce114633be043fa3103549de542414877da21e119120a40c:1` |

Do not change the hashes pinned in `app/src/domain/contractBinary.ts` to make a different binary pass, and do not redeploy: a new deployment would not be referenced by the existing Registry and State cells. Data hashes, deployments and live cells are listed in [on-chain references](onchain-references.md).

### Verify or recover the files

```powershell
# From the repository root
Get-FileHash -Algorithm SHA256 .\artifacts\cp11\registry, .\artifacts\cp11\state

# Re-download from the canonical deployment (read-only; verifies SHA-256 before writing)
node scripts/recover-cp11-artifacts.mjs
```

In WSL, `cd artifacts/cp11 && sha256sum -c SHA256SUMS` performs the same check. The files can also be selected manually under **Admin / Registry setup**, or loaded there with **Load verified binaries from Testnet**.

## Rebuild and test the contracts

From PowerShell:

```powershell
wsl.exe -e bash -lc "cd /mnt/d/CKB_prj/ReuseLoop/reuse-loop-contracts && make prepare && make build && make test"
```

`make prepare` installs the Rust toolchain pinned in `reuse-loop-contracts/rust-toolchain.toml` (1.99.1). `scripts/find_clang` detects versioned `llvm-strip-18/17/16` packages, so Ubuntu 24.04/WSL with `clang-18` builds without `CLANG`, `AR` or `OBJCOPY` overrides. To force a specific toolchain, pass only `CLANG`, for example `make build CLANG=clang-18`; the contract Makefiles derive `llvm-ar-18` and `llvm-objcopy-18` from that name. `make build` stops if `AR` or `OBJCOPY` is not an LLVM tool, and builds with `--locked` and path remapping (see [build provenance](build-provenance.md#week-15-reproducible-build-setup-f-007-f-008)). On macOS use `scripts/reproducible_build_docker`.

To run the Week 15 checks (two clean clones built at different paths, tests, AR guard, app tests) from PowerShell: `powershell -ExecutionPolicy Bypass -File scripts\verify-w15.ps1`. Logs go to `docs/logs/`.

A rebuild produces RISC-V binaries in `reuse-loop-contracts/build/release/`, but **their SHA-256 will not match CP11.1**: the rustc version and dependency versions used for CP11.1 were not recorded, and CP11.1 embeds the absolute paths of the machine that built it. Rebuilt binaries are for toolchain and test verification only; the app and the Testnet cells keep using the CP11.1 bytes. See [build provenance](build-provenance.md).

## Run and verify the app

From `app`:

```powershell
npm test
npm run lint
npm run build
```

Vite reports a large JavaScript chunk warning during `npm run build`; it does not fail the build.

## Demo

Use the [Week 12 demo guide](week12-demo.md) for the walkthrough and [on-chain references](onchain-references.md) for transaction hashes. Lookup is user-triggered; after a confirmed lifecycle transaction, click **Look up item** again to refresh the status and history. Do not submit a new Testnet transaction just to reproduce the existing demo.
