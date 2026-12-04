#!/usr/bin/env bash
# Run the sandbox integration tests against the real Phoenix/Hawkeye/TETHERLINE SBFs.
set -euo pipefail
export PATH="$HOME/.cargo/bin:$HOME/.local/share/solana/install/active_release/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$HOME/tetherline-host-target}"
export TETHERLINE_PROGRAM_SO="${TETHERLINE_PROGRAM_SO:-$HOME/tetherline-sbf-target/deploy/tetherline_program.so}"
unset PHOENIX_MAINNET_BPF_PROGRAMS
if [ -z "${PHOENIX_MAINNET_BPF_PROGRAM_CACHE_DIR:-}" ]; then
  for dir in "$HOME/tetherline-bpf-cache" "$CARGO_TARGET_DIR/deploy/.cache" "$ROOT/target/deploy/.cache"; do
    if [ -f "$dir/phoenix_eternal-mainnet.so" ]; then
      export PHOENIX_MAINNET_BPF_PROGRAM_CACHE_DIR="$dir"
      break
    fi
  done
fi
cargo test -p tetherline-sandbox --test api -- --nocapture --test-threads=1 "$@"
