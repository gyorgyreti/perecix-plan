#!/bin/sh
set -eu
cd "$(dirname "$0")"
export PATH="/opt/homebrew/opt/node@22/bin:/opt/homebrew/bin:$PATH"
project="${PERECIX_PLAN_PROJECT:-$HOME/Library/Application Support/hu.perecix.plan/sample.sqlite}"
exec node --experimental-strip-types server/dot-client.mjs "$project" "${1:-read}" "${PERECIX_PLAN_VIEWER_PORT:-14642}"
