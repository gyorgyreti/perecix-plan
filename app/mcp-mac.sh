#!/bin/sh
# A trusted MCP client launches this local process for one chosen project.
set -eu
cd "$(dirname "$0")"
export PATH="/opt/homebrew/opt/node@22/bin:/opt/homebrew/bin:$PATH"
project="${1:-${PERECIX_PLAN_PROJECT:-$HOME/Library/Application Support/hu.perecix.plan/sample.sqlite}}"
exec node --experimental-strip-types server/mcp.mjs "$project"
