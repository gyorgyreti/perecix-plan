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
# First run opens a private synthetic sample, never a real house or an existing file.
if [ -z "${PERECIX_PLAN_PROJECT:-}" ] && [ -z "${PERECIX_PLAN_REGISTRY:-}" ]; then
    project_dir="$HOME/Library/Application Support/hu.perecix.plan"
    (umask 077; mkdir -p "$project_dir")
    export PERECIX_PLAN_PROJECT="$project_dir/sample.sqlite"
    if [ ! -e "$PERECIX_PLAN_PROJECT" ]; then
        node --experimental-strip-types server/project-cli.mjs sample "$PERECIX_PLAN_PROJECT" >/dev/null
    fi
fi
exec npm run tauri -- dev
