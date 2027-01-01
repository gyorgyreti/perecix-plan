#!/bin/sh
# Reuse the local Perecix toolchain without changing any system configuration.
set -eu
cd "$(dirname "$0")"
build_home=${PERECIX_BUILD:-"$HOME/.perecix-build"}
if [ -x "$build_home/cargo/bin/cargo" ]; then
  export CARGO_HOME="$build_home/cargo" RUSTUP_HOME="$build_home/rustup"
  PATH="$build_home/cargo/bin:$PATH"
fi
export PATH="/opt/homebrew/opt/node@22/bin:/opt/homebrew/bin:$PATH"
export CARGO_NET_OFFLINE=true
if [ ! -x node_modules/.bin/tauri ]; then
  printf '%s\n' 'Plan dependencies are not ready. Install the pinned packages from the approved cache first.' >&2
  exit 1
fi
exec npm run tauri -- dev
