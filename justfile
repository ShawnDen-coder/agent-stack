# Local maintenance. Each recipe runs from this checkout.
default:
    @just --list

check:
    pnpm check

pack:
    node scripts/package-npm.mjs

# Install the pinned Pi in isolation and load the packed resources over RPC.
pi-check archive="release/package.tgz":
    node scripts/verify-locked-pi-package.mjs "{{archive}}"

templates archive="release/package.tgz":
    bash scripts/verify-quality-templates.sh "{{archive}}"

layers archive="release/package.tgz":
    bash scripts/verify-layer-templates.sh "{{archive}}"

release-fixtures archive="release/package.tgz":
    bash scripts/verify-release-fixtures.sh "{{archive}}"

# Preview Cocogitto's candidate. Compare with the public API and migration notes.
version-plan:
    cog bump --auto --dry-run

eval-quality archive="release/package.tgz":
    bash scripts/verify-quality-eval.sh "{{archive}}"

release-check: check pack pi-check templates layers release-fixtures eval-quality
