# ReuseLoop

ReuseLoop is a CKB Testnet prototype for registering reusable packaging items and recording their `AVAILABLE → BORROWED → RETURNED → AVAILABLE` lifecycle. CKB scripts enforce Registry membership and permitted transitions; the app presents live cell state and transaction history.

**Reviewing?** Start with [REVIEW.md](REVIEW.md): a 10-minute read-only demo that needs no wallet or binary files.

## Run the app

Requirements: Node.js/npm compatible with the locked Vite dependencies, a browser, and network access to CKB Testnet RPC/indexer. Connect a JoyID CKB Testnet signer to prepare and sign transactions. The app does not need Docker.

From the repository root in PowerShell:

```powershell
Set-Location .\app
npm ci
npm run dev
```

Open the local URL printed by Vite, normally `http://localhost:5173`.

Enter an Item ID and click **Look up item**. On the first lookup the app loads the CP11.1 Registry and State binaries from their canonical Testnet code cells and checks each SHA-256 before using them, so no file selection or wallet is needed for read-only lookup. A verified copy is committed in `artifacts/cp11/`; see [developer setup and artifact recovery](docs/developer-setup.md) for the hashes, recovery script and WSL build recipe, and [on-chain references](docs/onchain-references.md) for every transaction and cell.

Do not initialize a second Registry or re-register the demo item on the existing Testnet deployment. Follow the [Week 12 demo guide](docs/week12-demo.md) to inspect the existing confirmed lifecycle without submitting a new transaction.

## Verification commands

Run these from `app`:

```powershell
npm test
npm run build
npm run lint
```

Week 14 results (2026-11-30): 76 app tests across 10 files passed, lint reported no findings, and the production build passed with the existing large JavaScript chunk warning. See the [Week 14 verification log](docs/verification-w14.md).

The contract tests run in WSL from the contracts directory:

```powershell
wsl.exe -e bash -lc "cd /mnt/d/CKB_prj/ReuseLoop/reuse-loop-contracts && make test"
```

The contract suite passed 77 tests in Week 14. `make build` detects the versioned Clang 18 packages in Ubuntu 24.04/WSL without overrides; rebuilt binaries are for verification only and do not replace the deployed CP11.1 code (see [build provenance](docs/build-provenance.md)).

## Current authorization and scope

The MVP uses one administrator lock for Registry Genesis, item registration, and lifecycle transitions. JoyID signs transactions for the configured administrator; CKB Lock Scripts verify signatures and the Type Scripts enforce cell and state invariants. There are no separate borrower/store keys or multi-party authorization rules.

The chain records authorized state transitions. It does not prove physical handoff, return, cleaning, or inspection. Lookups use the CKB Testnet RPC/indexer, are user-triggered, and may be delayed while indexer data catches up. Fiber and DOB/Spore remain deferred extensions.

## Documents

- [Review guide](REVIEW.md)
- [Developer setup and artifact recovery](docs/developer-setup.md)
- [On-chain references](docs/onchain-references.md)
- [Build provenance](docs/build-provenance.md)
- [Week 14 verification log](docs/verification-w14.md)
- [Review feedback log](docs/review-feedback.md)
- [Week 12 demo and verification guide](docs/week12-demo.md)
- [Week 12 report](ckb_weekly_report_w12.md)
- [Architecture](docs/architecture.md)
- [Requirements](docs/requirements.md)
- [State machine](docs/state-machine.md)
- [Transaction design](docs/transaction-design.md)
- [Project proposal](docs/project-proposal.md)
