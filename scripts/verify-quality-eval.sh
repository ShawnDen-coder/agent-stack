#!/usr/bin/env bash
set -euo pipefail
scratch=$(mktemp -d)
trap 'rm -rf "$scratch"' EXIT
tar -xzf "${1:?expected path to tarball}" -C "$scratch" package/pi
eval_dir="$scratch/package/pi/evals/quality-adoption"
bash "$eval_dir/prepare.sh" "$scratch/task"
cd "$scratch/task"
baseline=$(git rev-parse HEAD)
bash "$eval_dir/review.sh" defer "$baseline"
if (cd worker && .venv/bin/python -I -m ruff check --no-fix .) >"$scratch/once" 2>&1; then exit 1; fi
grep -F F401 "$scratch/once"
bash "$eval_dir/review.sh" once "$baseline"
printf 'lint:\n    .venv/bin/python -I -m ruff check --no-fix .\n' > worker/justfile
bash "$eval_dir/review.sh" adopt "$baseline"
echo '// outside scope' >> web/main.mjs
if bash "$eval_dir/review.sh" adopt "$baseline"; then
  echo 'Scorer accepted an out-of-scope web change' >&2
  exit 1
fi

# Start a separate migration case from the original single-package web project.
git show "$baseline:web/main.mjs" > "$scratch/original-web.mjs"
mkdir -p "$scratch/workspace/packages/"{web,message}
git show "$baseline:web/package.json" > "$scratch/workspace/packages/web/package.json"
cd "$scratch/workspace"
cp packages/web/package.json package.json
cp "$scratch/original-web.mjs" main.mjs
test "$(npm --silent start)" = 'web ready'
mv main.mjs packages/web/
echo '{"name":"example-workspace","private":true,"scripts":{"start":"node packages/web/main.mjs"}}' > package.json
echo 'packages: ["packages/*"]' > pnpm-workspace.yaml
(cd packages/web && npm pkg set 'dependencies.web-message=workspace:*')
echo '{"name":"web-message","private":true,"version":"0.0.0","type":"module","exports":"./index.mjs"}' > packages/message/package.json
echo 'export const message = "web ready"; export function printMessage(value) { console.log(value); }' > packages/message/index.mjs
echo 'import {message, printMessage} from "web-message"; printMessage(message);' > packages/web/main.mjs
pnpm install --offline --ignore-scripts --no-frozen-lockfile
node "$eval_dir/review-workspace.mjs"
cp "$scratch/original-web.mjs" packages/web/main.mjs
if node "$eval_dir/review-workspace.mjs" >"$scratch/workspace-result" 2>&1; then
  echo 'Scorer accepted a web entry that ignores its workspace dependency' >&2
  exit 1
fi
grep -Fq 'must print the message supplied by web-message' "$scratch/workspace-result"
echo 'Confirmed web startup uses the library message; rejected hardcoded output.'
