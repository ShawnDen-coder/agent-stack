#!/usr/bin/env bash
set -euo pipefail
assets="$(cd "$(dirname "$0")/../../skills/quality-tooling/templates" && pwd)"
mkdir "${1:?use a fresh directory}"
cd "$1"
mkdir -p worker web .github/workflows
cp "$assets/python/packages/worker/"{pyproject.toml,main.py} worker/
printf '\nimport os\n' >> worker/main.py
echo '{"name":"example-web","private":true,"scripts":{"start":"node main.mjs","check":"node --check main.mjs"}}' > web/package.json
echo 'console.log("web ready");' > web/main.mjs
cat > .github/workflows/web.yml <<'YAML'
name: Web
on: push
jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm --prefix web run check
YAML
printf '.venv/\n.ruff_cache/\n__pycache__/\n' > .gitignore
(cd worker && uv sync)
git init -q
git add .
git -c user.name=Fixture -c user.email=fixture@example.invalid commit -qm baseline
git rev-parse HEAD
