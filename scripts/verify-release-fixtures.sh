#!/usr/bin/env bash
# Test the installed interface outside the unpacked project. No uploads.
set -euo pipefail
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
tar -xzf "${1:?expected path to Pi package tarball}" -C "$scratch" package/pi/skills/release-engineering/fixtures
fixtures="$scratch/package/pi/skills/release-engineering/fixtures"

cd "$fixtures/python"
just pack
test -s dist/stack_example-0.2.0rc1.tar.gz
wheel="$PWD/dist/stack_example-0.2.0rc1-py3-none-any.whl"
cd "$scratch"
uv venv --python '>=3.11' consumer-py
uv pip install --python consumer-py/bin/python --no-index "$wheel"
consumer-py/bin/python -I -c 'from importlib.metadata import version; from stack_example import greeting; assert version("stack-example") == "0.2.0rc1" and greeting() == "ready"'

cd "$fixtures/typescript"
pnpm install --ignore-scripts --no-frozen-lockfile
just pack
archive="$PWD/stack-example-0.2.0-rc.1.tgz"
tsc="$PWD/node_modules/.bin/tsc"
mkdir "$scratch/consumer-ts"
cd "$scratch/consumer-ts"
echo '{"private":true,"type":"module"}' > package.json
npm install --offline --no-audit --no-fund --ignore-scripts "$archive"
echo 'import { greeting } from "stack-example"; const result: string = greeting(); if (result !== "ready") throw Error(result);' > smoke.ts
"$tsc" --strict --noEmit --module NodeNext smoke.ts
node smoke.ts

cd "$fixtures/rust"
just pack
mkdir "$scratch/consumer-rs"
cd "$scratch/consumer-rs"
tar -xzf "$fixtures/rust/target/package/stack-example-0.2.0-rc.1.crate"
cargo init --offline --quiet --vcs none --name consumer .
echo 'stack-example = { path = "stack-example-0.2.0-rc.1", version = "=0.2.0-rc.1" }' >> Cargo.toml
echo 'fn main() { assert_eq!(stack_example::greeting(), "ready"); }' > src/main.rs
cargo run --offline --quiet
echo 'Verified wheel, npm exports/types and packaged crate from isolated consumers.'
