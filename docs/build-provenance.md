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

## Week 15: reproducible build setup (F-007, F-008)

Two community reviews asked for builds that anyone can reproduce. CP11.1 itself cannot be reproduced (its toolchain was not recorded), so the goal is that **the next deployment** can be rebuilt bit for bit by someone else. Changes in `reuse-loop-contracts/`:

| Change | Why |
|---|---|
| `rust-toolchain.toml` pins `1.99.1` with the `riscv64imac-unknown-none-elf` target; `make prepare` installs it | Same rustc everywhere instead of whatever `stable` resolves to |
| `CARGO_ARGS := --locked` (root and contract Makefiles) | Cargo fails instead of silently updating `Cargo.lock` |
| `--remap-path-prefix` for the checkout (`→ /reuse-loop-contracts`) and `CARGO_HOME` (`→ /cargo`); `-ffile-prefix-map` for the C part through `TARGET_CFLAGS` | Panic/assertion messages no longer contain `/home/<user>/...` or the checkout path |
| `make build` runs `check-tools` first: it stops unless `AR` and `OBJCOPY` report an LLVM version | A host `ar` (GNU ar, or BSD ar on macOS) can drop `libc.o` from the `ckb-std` archive and change the code hash |
| `.gitattributes` keeps scripts, Makefiles, TOML and checksum files LF | The Windows checkout of this repository has `scripts/find_clang` and `SHA256SUMS` as CRLF files, which WSL cannot run or check |
| `scripts/find_clang` and `scripts/reproducible_build_docker` marked executable in git (`100755`) | They were stored as `100644`, so a fresh Linux clone or CI runner could not run them; found by the Week 15 clean-clone check |
| CI workflow `contracts.yml` | Builds natively on a clean Ubuntu 24.04 runner and in the pinned Docker image, runs the tests, and compares hashes |

### Supported build paths

1. **Docker (canonical for a deployment):** `cd reuse-loop-contracts && scripts/reproducible_build_docker` checks the build against `checksums.txt`; `--update` regenerates it. The image is pinned by digest (`nervos/llvm-n-rust@sha256:c1abd0c0…0aa0f23ca`). Docker is not installed in the local WSL, so this path runs in CI.
2. **Native Linux/WSL:** Ubuntu 24.04 with `clang-18` (`llvm-ar-18`, `llvm-objcopy-18` found automatically), then `make prepare && make build`. Compared with `checksums-native.txt`.
3. **macOS:** use the Docker script. For a native build install Homebrew LLVM and pass only `CLANG`, for example `make build CLANG=$(brew --prefix llvm)/bin/clang`, so `llvm-ar` and `llvm-objcopy` come from the same directory. Do not set `AR=ar`; the build now refuses it.

Results of the Week 15 checks (two clean clones at different paths, path-leak scan, tests, AR guard, CI) are in [verification-w15](verification-w15.md). Binaries built with these flags differ from the Week 13/14 builds because the embedded paths changed; they are still never used in place of CP11.1.

## Policy for any future deployment

1. Do not redeploy to "match" a rebuild; the existing Registry/State cells would not reference the new code.
2. Build the release with `scripts/reproducible_build_docker` from a clean checkout of a tagged commit, with `Cargo.lock` and `rust-toolchain.toml` unchanged, and commit the resulting `checksums.txt` before deploying.
3. Deploy exactly those bytes, record the deployment transaction and the data1 code hashes in [on-chain references](onchain-references.md), and pin the new hashes in `app/src/domain/contractBinary.ts` and `app/src/domain/canonicalContracts.ts` in the same change.
4. Anyone can then check the deployment by running the Docker script on the tagged commit and comparing with the code cell data.
