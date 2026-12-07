# reuse-loop-contracts

Registry and State Type Scripts for ReuseLoop (CKB, RISC-V, Rust). Design: [registry](../docs/registry-design.md), [state machine](../docs/state-machine.md). Deployed CP11.1 bytes and hashes: [on-chain references](../docs/onchain-references.md).

## Build and test

```sh
make prepare   # installs the toolchain pinned in rust-toolchain.toml
make build     # binaries in build/release/
make test      # contract tests (ckb-testtool)
```

Requirements: Linux/WSL with clang 16+ and its `llvm-ar`/`llvm-objcopy` (Ubuntu 24.04: `apt install clang-18 llvm-18`). `make build` stops if `AR` or `OBJCOPY` is not an LLVM tool; do not override `AR` with the host `ar`. On macOS use the Docker script below.

## Reproducible build

```sh
scripts/reproducible_build_docker            # build in the pinned image and check checksums.txt
scripts/reproducible_build_docker --update   # regenerate checksums.txt
```

`checksums-native.txt` holds the hashes of a native Ubuntu 24.04 + clang-18 build; CI compares its own build with both files. Rebuilt binaries do not match the deployed CP11.1 code; see [build provenance](../docs/build-provenance.md).

*Bootstrapped with [ckb-script-templates](https://github.com/nervosnetwork/ckb-script-templates).*
