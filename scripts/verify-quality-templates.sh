#!/usr/bin/env bash
# Run against a packed Pi package with uv, pnpm, Node 24+ and Cargo/Clippy.
set -euo pipefail

scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
tar -xzf "${1:?expected path to package.tgz}" -C "$scratch" package/pi/skills/quality-tooling/templates
templates="$scratch/package/pi/skills/quality-tooling/templates"

expect_diagnostic() {
  local rule=$1
  shift
  if "$@" >"$scratch/diagnostic" 2>&1; then
    echo "Expected lint to reject the example with $rule" >&2
    return 1
  fi
  grep -F "$rule" "$scratch/diagnostic" || { cat "$scratch/diagnostic" >&2; return 1; }
}

cd "$templates/python"
uv sync --package example-worker
uv tree --frozen | grep -F example-worker
ruff="$PWD/.venv/bin/ruff"
just check
# An outside executable must never turn a missing project Ruff into a pass.
python3 -m venv "$scratch/empty-venv"
mkdir "$scratch/sentinel"
printf '%s\n' '#!/bin/sh' 'touch "$RUFF_SENTINEL"' > "$scratch/sentinel/ruff"
chmod +x "$scratch/sentinel/ruff"
export RUFF_SENTINEL="$scratch/sentinel-called"
expect_diagnostic 'No module named ruff' env UV_PROJECT_ENVIRONMENT="$scratch/empty-venv" PATH="$scratch/sentinel:$PATH" just lint
test ! -e "$RUFF_SENTINEL"
cd packages/worker
uv run --no-sync python main.py | grep -Fx 'worker ready'
"$ruff" check --no-fix .
echo 'import os' > unused.py
expect_diagnostic F401 "$ruff" check --no-fix .
rm unused.py
"$ruff" check --no-fix .

cd "$templates/typescript"
mv packages/worker/biome.json.example packages/worker/biome.json
expect_diagnostic ERR_PNPM_VERIFY_DEPS_BEFORE_RUN just lint
test ! -e pnpm-lock.yaml && test ! -e packages/worker/node_modules/.bin/biome
pnpm install --ignore-scripts --no-frozen-lockfile
pnpm -r list --depth -1 --json | grep -F '"example-worker"'
pnpm --filter example-worker --fail-if-no-match start | grep -Fx 'worker ready'
just check
for recipe in lint typecheck test smoke; do
  expect_diagnostic 'No projects matched' just --set member nonexistent-member "$recipe"
done
cp pnpm-lock.yaml "$scratch/prepared.lock"
cp packages/worker/package.json "$scratch/worker-package.json"
node --input-type=commonjs -e 'const fs=require("node:fs"); const path="packages/worker/package.json"; const pkg=JSON.parse(fs.readFileSync(path)); delete pkg.devDependencies.typescript; fs.writeFileSync(path,JSON.stringify(pkg));'
expect_diagnostic ERR_PNPM_VERIFY_DEPS_BEFORE_RUN just lint
cmp pnpm-lock.yaml "$scratch/prepared.lock"
cp "$scratch/worker-package.json" packages/worker/package.json
cd packages/worker
pnpm run typecheck
pnpm run lint
echo 'debugger;' > src/debug.ts
expect_diagnostic noDebugger just --justfile ../../justfile lint
rm src/debug.ts
pnpm run lint

cd "$templates/rust"
cargo metadata --no-deps --format-version 1 | grep -Fq 'example-worker'
just check
cargo run --quiet -p example-worker | grep -Fx 'worker ready'
cargo clippy -p example-worker --all-targets
cp crates/worker/src/main.rs "$scratch/main.rs"
echo 'fn main() { dbg!(1); }' > crates/worker/src/main.rs
expect_diagnostic 'clippy::dbg_macro' cargo clippy -p example-worker --all-targets --message-format=json
cp "$scratch/main.rs" crates/worker/src/main.rs
cargo clippy -p example-worker --all-targets
