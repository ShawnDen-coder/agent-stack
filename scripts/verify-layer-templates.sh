#!/usr/bin/env bash
set -euo pipefail
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
tar -xzf "${1:?expected path to package.tgz}" -C "$scratch" package/pi/skills/dependency-layers
for language in python typescript rust; do
  node "$scratch/package/pi/skills/dependency-layers/scripts/verify-fixture.mjs" "$language"
done
