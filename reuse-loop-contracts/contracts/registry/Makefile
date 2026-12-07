# We cannot use $(shell pwd), which will return unix path format on Windows,
# making it hard to use.
cur_dir = $(dir $(abspath $(firstword $(MAKEFILE_LIST))))

TOP := $(shell cd "$(cur_dir)"; while [ ! -f scripts/find_clang ] && [ ! -e .git ] && [ "$$PWD" != "/" ]; do cd ..; done; pwd)
ifeq ($(shell ls "$(TOP)/scripts/find_clang" 2>/dev/null),)
$(error scripts/find_clang not found; please run make from a workspace root containing scripts/find_clang (or use standalone-contract))
endif

# RUSTFLAGS that are likely to be tweaked by developers. For example,
# while we enable debug logs by default here, some might want to strip them
# for minimal code size / consumed cycles.
CUSTOM_RUSTFLAGS := -C debug-assertions
# RUSTFLAGS that are less likely to be tweaked by developers. Most likely
# one would want to keep the default values here.
# Machine-specific paths (the checkout and the cargo registry) end up in panic
# and assertion messages. Mapping them to fixed prefixes makes the binaries
# independent of where the repository and CARGO_HOME live (F-007).
CARGO_HOME ?= $(HOME)/.cargo
REPRO_SRC_DIR := $(abspath $(TOP))
REPRO_CARGO_HOME := $(abspath $(CARGO_HOME))
REMAP_RUSTFLAGS := --remap-path-prefix=$(REPRO_SRC_DIR)=/reuse-loop-contracts --remap-path-prefix=$(REPRO_CARGO_HOME)=/cargo
REMAP_CFLAGS := -ffile-prefix-map=$(REPRO_SRC_DIR)=/reuse-loop-contracts -ffile-prefix-map=$(REPRO_CARGO_HOME)=/cargo
FULL_RUSTFLAGS := -C target-feature=+zba,+zbb,+zbc,+zbs -C passes=lower-atomic $(CUSTOM_RUSTFLAGS) $(REMAP_RUSTFLAGS)
# Additional cargo args to append here. For example, one can use
# make test CARGO_ARGS="-- --nocapture" so as to inspect data emitted to
# stdout in unit tests. --locked keeps the committed Cargo.lock (F-007).
CARGO_ARGS := --locked
MODE := release
# Tweak this to change the clang version to use for building C code. By default
# we use a bash script with some heuristics to find clang in current system.
CLANG := $(shell $(TOP)/scripts/find_clang)
AR := $(subst clang,llvm-ar,$(CLANG))
OBJCOPY := $(subst clang,llvm-objcopy,$(CLANG))
# When this is set to some value, the generated binaries will be copied over
BUILD_DIR :=
# Generated binaries to copy. By convention, a Rust crate's directory name will
# likely match the crate name, which is also the name of the final binary.
# However if this is not the case, you can tweak this variable. As the name hints,
# more than one binary is supported here.
BINARIES := $(notdir $(shell pwd))

ifeq (release,$(MODE))
	MODE_ARGS := --release
endif

default: build test

# The C part of ckb-std must be archived with LLVM ar. A host ar (GNU ar, or
# the BSD ar on macOS) can drop libc.o from the archive and change the code
# hash, so the build stops unless AR and OBJCOPY are LLVM tools (F-008).
# Supported paths: scripts/reproducible_build_docker, or a native build with
# clang 16+ whose llvm-ar/llvm-objcopy sit next to it (see docs/build-provenance.md).
check-tools:
	@set -eu; \
	if [ -z "$(CLANG)" ]; then \
		echo "error: clang 16+ was not found by scripts/find_clang. Use scripts/reproducible_build_docker, or pass CLANG=/path/to/llvm/bin/clang." >&2; \
		exit 1; \
	fi; \
	for tool in "$(AR)" "$(OBJCOPY)"; do \
		if ! "$$tool" --version 2>/dev/null | grep -q "LLVM"; then \
			echo "error: '$$tool' is not an LLVM tool. AR and OBJCOPY must be llvm-ar and llvm-objcopy; do not override AR with the host ar. Use scripts/reproducible_build_docker, or pass CLANG=<llvm>/bin/clang so llvm-ar and llvm-objcopy are taken from the same directory." >&2; \
			exit 1; \
		fi; \
	done

build: check-tools
	RUSTFLAGS="$(FULL_RUSTFLAGS)" TARGET_CC="$(CLANG)" TARGET_AR="$(AR)" TARGET_CFLAGS="$(REMAP_CFLAGS)" \
		cargo build --target=riscv64imac-unknown-none-elf $(MODE_ARGS) $(CARGO_ARGS)
	@set -eu; \
	if [ "x$(BUILD_DIR)" != "x" ]; then \
		for binary in $(BINARIES); do \
			echo "Copying binary $$binary to build directory"; \
			cp $(TOP)/target/riscv64imac-unknown-none-elf/$(MODE)/$$binary $(TOP)/$(BUILD_DIR); \
			cp $(TOP)/$(BUILD_DIR)/$$binary $(TOP)/$(BUILD_DIR)/$$binary.debug; \
			$(OBJCOPY) --strip-debug --strip-all $(TOP)/$(BUILD_DIR)/$$binary; \
		done \
	fi

# test, check, clippy and fmt here are provided for completeness,
# there is nothing wrong invoking cargo directly instead of make.
test:
	cargo test $(CARGO_ARGS)

check:
	cargo check $(CARGO_ARGS)

clippy:
	cargo clippy $(CARGO_ARGS)

fmt:
	cargo fmt $(CARGO_ARGS)

# Arbitrary cargo command is supported here. For example:
#
# make cargo CARGO_CMD=expand CARGO_ARGS="--ugly"
#
# Invokes:
# cargo expand --ugly
CARGO_CMD :=
cargo:
	cargo $(CARGO_CMD) $(CARGO_ARGS)

clean:
	cargo clean

prepare:
	rustup target add riscv64imac-unknown-none-elf

.PHONY: build check-tools test check clippy fmt cargo clean prepare

