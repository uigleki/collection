#!/usr/bin/env bash
# Sets up the Claude Code cloud environment, whose setup script is `bash collection/scripts/setup.sh`.
# The environment must allow cdn.playwright.dev. Chromium is left out: cloud sessions have Chrome.
set -o errexit -o nounset -o pipefail

cd collection
pnpm install --frozen-lockfile
pnpm exec playwright install --with-deps firefox webkit
