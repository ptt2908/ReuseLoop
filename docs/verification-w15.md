# Week 15 Verification Log

Runner: `scripts/verify-w15.ps1 -Ref week-15` (PowerShell on Windows). The contract steps run in WSL through `scripts/verify-w15-contracts.sh` on **two clean clones of the committed branch**: one under `$HOME/reuseloop-w15/a/` and one under `/tmp/reuseloop-w15-second-location/b/`. The app steps run in `app/`. No transaction was signed or sent.

## Contracts — 2026-12-07 23:29 (UTC+7), commit `b98973e`

Host: Ubuntu 24.04.4 LTS on WSL2 (kernel 6.18.33.2), x86_64. Toolchain: rustc/cargo 1.99.1 (`58cf8f9c3`, as pinned in `rust-toolchain.toml`), `clang-18` / `llvm-ar-18` / `llvm-objcopy-18` (Ubuntu clang 18.1.3) found by `scripts/find_clang` without overrides.

| Check | Result |
|---|---|
| Two clean clones at different paths, `make build` in each | **Pass.** Both builds succeed with `--locked`, path remapping and LLVM tools |
| Binaries identical across the two locations | **Pass.** `registry` 55,136 B `6fbde949…61ae4d`, `state` 46,200 B `9506fd7f…c121` in both clones (full values in `reuse-loop-contracts/checksums-native.txt`) |
| Machine-specific paths in the stripped binaries (`/home/`, `/tmp/`, `/mnt/`, `.cargo/registry`) | **Pass.** None found; source paths appear only under the remapped prefixes, e.g. `/cargo/registry/src/index.crates.io-…/buddy-alloc-0.6.0/…` |
| AR guard: `make -C contracts/state build AR=/usr/bin/ar` | **Pass.** Build refused: `'/usr/bin/ar' is not an LLVM tool…` |
| Contract tests (`make test`) | **Pass.** 77 passed, 0 failed |
| `make prepare` | Toolchain 1.99.1 already installed and used. In the 23:29 run, rustup's channel check failed because WSL had no DNS at that moment; in the 22:58 run the same step passed ("1.99.1 unchanged") |

The new hashes differ from the Week 13/14 builds (`76093815…`, `98db8bed…`) because path remapping changes the embedded strings. They differ from CP11.1 as before; CP11.1 stays canonical (see [build provenance](build-provenance.md)).

### Issue found by the clean-clone check

The first run (22:58, commit `77770b0`) failed at every build. `reuse-loop-contracts/scripts/find_clang` and `scripts/reproducible_build_docker` were stored in git as `100644` (not executable), so any fresh Linux clone, including CI, could not run them. Earlier builds worked only because they ran in the Windows checkout under `/mnt/d`, where WSL marks every file executable. The new `check-tools` guard stopped the build with "clang 16+ was not found" instead of continuing with an empty `CLANG`. Fixed in `b98973e` (`git update-index --chmod=+x`). The same run also exposed a bug in the first version of the verify script (it reported a failed build as PASS); the script now checks the exit code and that both binaries exist.

## App — 2026-12-07 23:29 (UTC+7)

| Check | Result |
|---|---|
| `npm test` (Vitest) | **Pass.** 94 tests in 12 files (76 existing + 18 new: 7 `itemLookup`, 7 send-failure resolution, 4 pending-transaction storage) |
| `npm run lint` | **Pass**, no findings |
| `npm run build` | **Pass.** Main chunk 808.82 kB (252.96 kB gzip); the existing large-chunk warning remains |

## CI — 2026-12-07 23:34–23:36 (UTC+7), commit `e822961`

| Workflow / job | Result |
|---|---|
| Contracts / Native build, tests and hash check ([run](https://github.com/ptt2908/ReuseLoop/actions/runs/47868113899/job/146799855347)) | **Pass.** A clean GitHub `ubuntu-24.04` runner (clang-18, rustc 1.99.1 from `rust-toolchain.toml`) built both contracts, passed `make test`, refused `AR=/usr/bin/ar`, and `sha256sum -c checksums-native.txt` matched the local WSL hashes. **Two independent machines produce identical binaries.** |
| Contracts / Docker reproducible build ([run](https://github.com/ptt2908/ReuseLoop/actions/runs/47868113899/job/146799855831)) | **Pass.** `scripts/reproducible_build_docker --update` built in the pinned `nervos/llvm-n-rust` image and generated the first `checksums.txt` (uploaded as the `contracts-docker-checksums` artifact; it will be committed so later runs verify against it) |
| CI / App lint, test and build | **Pass** |
| CI / CP11.1 artifact hashes | **Pass** |

## Not yet verified

- Whether the Docker-image build matches the native hashes (compared when `checksums.txt` is committed). If the image ships a different LLVM, Docker stays the canonical path for a deployment and the native file remains a second check.
- **Browser checks of the new tracking UI** (reload with a pending record, an unknown outcome after a blocked send, Check status, Discard): covered by unit tests only this week. A live check needs a signed transaction, so none was sent.
