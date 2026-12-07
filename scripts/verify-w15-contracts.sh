#!/usr/bin/env bash
# Week 15 contract verification (Linux/WSL).
#
# Builds the committed tree twice from two clean clones at different paths and
# with different checkout locations, then checks that:
#   1. both builds produce identical binaries (path independence, F-007),
#   2. the binaries contain no machine-specific paths,
#   3. the contract tests pass,
#   4. the build refuses a host ar (F-008).
# If the two builds match and the tests pass, the hashes are written to
# reuse-loop-contracts/checksums-native.txt in the source repository so CI can
# compare its own build with them.
#
# Usage: verify-w15-contracts.sh <repo-path> [git-ref] [log-file]
set -uo pipefail

REPO="${1:?usage: verify-w15-contracts.sh <repo-path> [git-ref] [log-file]}"
REF="${2:-HEAD}"
LOG="${3:-$REPO/docs/logs/w15-contracts.log}"
GIT=(git -c "safe.directory=*")

mkdir -p "$(dirname "$LOG")"
exec > >(tee "$LOG") 2>&1

COMMIT="$("${GIT[@]}" -C "$REPO" rev-parse "$REF")" || { echo "cannot resolve $REF"; exit 1; }
ROOT_A="$HOME/reuseloop-w15/a"
ROOT_B="/tmp/reuseloop-w15-second-location/b"
A="$ROOT_A/ReuseLoop"
B="$ROOT_B/ReuseLoop"
FAIL=0

step() { echo; echo "== $*"; }
record() { # name exit-code
  if [ "$2" -eq 0 ]; then echo "RESULT $1: PASS"; else echo "RESULT $1: FAIL (exit $2)"; FAIL=1; fi
}

echo "Week 15 contract verification"
echo "date:   $(date -Iseconds)"
echo "commit: $COMMIT ($REF)"
echo "host:   $(uname -srm)"
grep -E '^PRETTY_NAME=' /etc/os-release 2>/dev/null || true

step "Clean clones"
rm -rf "$ROOT_A" "$ROOT_B"
mkdir -p "$ROOT_A" "$ROOT_B"
for dir in "$A" "$B"; do
  "${GIT[@]}" clone -q --no-checkout "$REPO" "$dir" && "${GIT[@]}" -C "$dir" checkout -q "$COMMIT" || { echo "clone failed: $dir"; exit 1; }
  echo "cloned $COMMIT to $dir"
done

step "Toolchain (from rust-toolchain.toml)"
cd "$A/reuse-loop-contracts"
make prepare; record "prepare" $?
rustc -vV; cargo -V
echo "clang: $(scripts/find_clang) -> $($(scripts/find_clang) --version | head -n 1)"

step "AR guard: make build with AR=/usr/bin/ar must fail"
make -C contracts/state build AR=/usr/bin/ar >/tmp/w15-ar-guard.txt 2>&1
GUARD=$?
cat /tmp/w15-ar-guard.txt
if [ "$GUARD" -ne 0 ] && grep -q "is not an LLVM tool" /tmp/w15-ar-guard.txt; then record "ar-guard" 0; else record "ar-guard" 1; fi

for dir in "$A" "$B"; do
  step "make build in $dir"
  (cd "$dir/reuse-loop-contracts" && make build); record "build $(basename "$(dirname "$dir")")" $?
done

step "Compare binaries"
(cd "$A/reuse-loop-contracts" && sha256sum build/release/registry build/release/state) | tee /tmp/w15-a.txt
(cd "$B/reuse-loop-contracts" && sha256sum build/release/registry build/release/state) | tee /tmp/w15-b.txt
ls -l "$A/reuse-loop-contracts/build/release/registry" "$A/reuse-loop-contracts/build/release/state"
diff /tmp/w15-a.txt /tmp/w15-b.txt; SAME=$?
record "two-locations-identical" $SAME

step "Machine-specific paths left in the stripped binaries"
LEAKS="$(strings -a "$A/reuse-loop-contracts/build/release/registry" "$A/reuse-loop-contracts/build/release/state" | grep -E "$HOME|/tmp/|/mnt/|/home/|\.cargo/registry" || true)"
if [ -z "$LEAKS" ]; then echo "none"; record "no-path-leaks" 0; else echo "$LEAKS" | head -n 20; record "no-path-leaks" 1; fi
echo "remapped prefixes found:"
strings -a "$A/reuse-loop-contracts/build/release/state" | grep -E "^/(reuse-loop-contracts|cargo)/" | sort -u | head -n 5 || true

step "make test"
(cd "$A/reuse-loop-contracts" && make test) | tail -n 25; record "make test" "${PIPESTATUS[0]}"

step "Summary"
if [ "$SAME" -eq 0 ] && [ "$FAIL" -eq 0 ]; then
  cp /tmp/w15-a.txt "$REPO/reuse-loop-contracts/checksums-native.txt"
  echo "wrote $REPO/reuse-loop-contracts/checksums-native.txt"
fi
grep -h "^RESULT" "$LOG" 2>/dev/null || true
exit "$FAIL"
