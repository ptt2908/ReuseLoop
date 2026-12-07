# Reviewing ReuseLoop in 10 Minutes

ReuseLoop records the lifecycle of reusable packaging items on CKB Testnet: `AVAILABLE → BORROWED → RETURNED → AVAILABLE`. A Registry Type Script controls which items exist; a State Type Script per item enforces the allowed transitions. Both are deployed and live on Testnet.

Discussion thread: [Nervos Talk](https://talk.nervos.org/t/reuseloop-tracking-reusable-packaging-lifecycles-on-ckb-testnet/11356)

## 1. Run the read-only demo (about 5 minutes)

Requirements: Node.js 20.19+ or 22.12+, npm and a browser. No wallet, Docker or binary files are needed.

```sh
git clone https://github.com/ptt2908/ReuseLoop.git
cd ReuseLoop/app
npm ci
npm run dev
```

Open the printed URL with the demo item pre-filled, then click **Look up item**:

```
http://localhost:5173/?item=0x9f2e2c5938cb346f0d23e112bdf763ff21293285c98967afd181c261f09948c2
```

Expected result: status `AVAILABLE`, the live State and Registry cells, and four committed transactions in **Recent on-chain history** (registered → borrowed → returned → available). On the first lookup the app downloads the CP11.1 contract code from its Testnet code cells and checks the pinned SHA-256 before using it. Lookup goes through the public Testnet RPC/indexer and can take several seconds.

You can also look up item 1, an earlier registration test: `0xe10d19809260fad918261fc2238683fc98fb76e4ac3a24d1f3ab3c39eb92f134`.

## 2. Check it against the chain (about 3 minutes)

- Every transaction, cell and code hash is listed in [docs/onchain-references.md](docs/onchain-references.md) with Explorer links.
- The committed binaries match the deployed code:

  ```sh
  cd artifacts/cp11 && sha256sum -c SHA256SUMS
  # or re-download from the deployment transaction and verify:
  node scripts/recover-cp11-artifacts.mjs /tmp/cp11
  ```

## 3. Optional: run the tests

```sh
cd app && npm test && npm run lint && npm run build
cd reuse-loop-contracts && make prepare && make build && make test   # Linux/WSL, clang 16+; or scripts/reproducible_build_docker
```

The [Week 15 verification log](docs/verification-w15.md) records the latest results; a native Ubuntu 24.04 + clang-18 build should match `reuse-loop-contracts/checksums-native.txt`. Rebuilt contract binaries do not have the CP11.1 hashes; [build provenance](docs/build-provenance.md) explains why that is expected.

## 4. What feedback is most useful

1. **Authorization model.** One administrator lock signs Genesis, registration and every transition. Is that acceptable for a prototype, and what would you change first (separate borrower/store keys, multisig, per-role locks)?
2. **On-chain vs off-chain boundary.** Is it clear that the chain records authorized state changes but does not prove physical handover, return, cleaning or inspection?
3. **Transaction safety in the UI.** Preview → JoyID signature → submission are separate steps, and the app distinguishes pending, confirmed and uncertain results. Do any failure cases look unsafe or confusing?
4. **Contract design.** Registry/State linkage, Type ID identity, `data1` code references, capacity and data validation: anything you would harden?

## 5. Known limitations

- Single-administrator Testnet prototype; not a decentralized authorization system.
- Not escrow: no payment or deposit is held or released.
- Depends on the public Testnet RPC/indexer; lookups are user-triggered, not live-updating.
- Production bundle is a single large JavaScript chunk (Vite warning).
- Fiber, DOB/Spore and credential integrations are out of scope.

## 6. How to report

Reply in the [Nervos Talk thread](https://talk.nervos.org/t/reuseloop-tracking-reusable-packaging-lifecycles-on-ckb-testnet/11356) or open a GitHub issue. Feedback is tracked in [docs/review-feedback.md](docs/review-feedback.md) with priority, owner and acceptance criteria.
