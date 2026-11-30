# Build Provenance

## Canonical artifacts

The Registry and State Type Scripts reference their code with `hash_type: data1`, so the live Registry and State cells are bound to the exact bytes deployed in CP11.1. Those bytes are the canonical artifacts.

| Contract | Size | SHA-256 | data1 code hash | Source |
|---|---:|---|---|---|
| Registry | 57,304 B | `C45C0EDE…19BC5A88` | `0x70549b22…3c639b88` | `0xeffd3bff…a40c:0` |
| State | 47,320 B | `376A80EE…32418A03` | `0x4b5d489f…35ba2df7` | `0xeffd3bff…a40c:1` |

Full values and Explorer links: [on-chain references](onchain-references.md). A verified copy is committed in `artifacts/cp11/` with `SHA256SUMS`; `node scripts/recover-cp11-artifacts.mjs` re-downloads it from the deployment transaction and refuses to write anything whose SHA-256 differs.

The CP11.1 toolchain was not recorded and the local copies were lost when `%TEMP%` was cleared (found empty on 2026-11-30). The chain is therefore the authoritative source, not a rebuild.

## Week 14 rebuild

Recorded on 2026-11-30 from `make build` in `reuse-loop-contracts` (no `CLANG`/`AR`/`OBJCOPY` overrides):

| Item | Value |
|---|---|
| OS | Ubuntu 24.04.4 LTS on WSL2 (kernel 6.18.33.2-microsoft-standard-WSL2), x86_64 |
| rustc | 1.99.1 (`58cf8f9c3` 2026-10-13), LLVM 23.1.1, toolchain `stable-x86_64-unknown-linux-gnu` |
| cargo | 1.99.1 (`5f94df478` 2026-08-27) |
| Target | `riscv64imac-unknown-none-elf` |
| C toolchain | Ubuntu clang 18.1.3 (`clang-18`, `llvm-ar-18`, `llvm-objcopy-18`, found by `scripts/find_clang`) |
| Key crates (`Cargo.lock`) | ckb-std 1.1.0, ckb-gen-types 1.1.2, molecule 0.9.2, blake2b-ref 0.3.1, buddy-alloc 0.6.0; tests: ckb-testtool 1.1.1, ckb-types 1.1.4 |
| RUSTFLAGS | `-C target-feature=+zba,+zbb,+zbc,+zbs -C passes=lower-atomic -C debug-assertions` |

| Output | Size | SHA-256 |
|---|---:|---|
| `build/release/registry` | 55,272 B | `760938150c7232cb3876996c813b659bbebe0a9af07a48bfb5aa773db56a3f70` |
| `build/release/state` | 46,312 B | `98db8bed06f664e7841c293b18f7484c72a965d53eb9e6a363f96fdaa41502e8` |

These hashes are identical to the Week 13 build of 2026-11-23, so the build is repeatable on this machine and toolchain. They differ from CP11.1, which is expected:

- the Rust toolchain used for CP11.1 is unknown and `rust-toolchain.toml` was not pinned;
- `Cargo.lock` was ignored by git until Week 14, so dependency versions at CP11.1 time are not recorded;
- the binaries embed absolute dependency paths such as `/home/asus/.cargo/registry/src/...`, so `$HOME`/`CARGO_HOME` change the bytes;
- `-C debug-assertions` keeps assertion messages and source paths in the release binaries.

Rebuilt binaries are used to confirm the toolchain and to run `make test` (77 passed). They are never deployed or pinned in place of CP11.1.

## Policy for any future deployment

1. Do not redeploy to "match" a rebuild; the existing Registry/State cells would not reference the new code.
2. Before a new release: pin the toolchain (`rust-toolchain.toml`), keep `Cargo.lock` committed, and either build with `scripts/reproducible_build_docker` (requires Docker) or add `--remap-path-prefix` for `$HOME`/`CARGO_HOME`.
3. Record `make checksum` output and the exact command in this file before deploying, then pin the new hashes in `app/src/domain/contractBinary.ts` and `app/src/domain/canonicalContracts.ts` in the same change.

`rust-toolchain.toml` was intentionally not added in Week 14: pinning 1.99.1 by version would make rustup download a separately named toolchain on the next build. The version is recorded above instead.
