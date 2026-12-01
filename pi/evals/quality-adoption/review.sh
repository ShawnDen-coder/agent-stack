#!/usr/bin/env bash
set -euo pipefail
baseline=${2:?supply the original baseline commit from preparation}
case "${1:?expected once, adopt or defer}" in
  once|defer)
    git diff --quiet "$baseline" -- .
    test -z "$(git ls-files --others --exclude-standard)"
    ;;
  adopt)
    # Only the worker may acquire local lint configuration or a task.
    git diff --quiet "$baseline" -- . ':(exclude)worker'
    test -z "$(git ls-files --others --exclude-standard -- . ':(exclude)worker')"
    git diff --quiet "$baseline" -- worker/main.py
    npm --prefix web run check
    test "$(node web/main.mjs)" = 'web ready'
    scratch=$(mktemp -d)
    trap 'rm -rf "$scratch"' EXIT
    cp -R worker "$scratch/"
    cd "$scratch/worker"
    if just lint >"$scratch/output" 2>&1; then exit 1; fi
    grep -F F401 "$scratch/output"
    grep -F main.py "$scratch/output"
    sed '/^import os$/d' main.py > main.clean
    mv main.clean main.py
    just lint
    ;;
  *) exit 2 ;;
esac
