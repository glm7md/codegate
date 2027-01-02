# CodeGate repair set

## Fixed

- Test, example, benchmark, and script directories are automatic reachability entry points.
- `package.json` exports in root and nested packages map built JS paths and patterns back to matching `src/` files. Nested package names also resolve to source.
- Test files and `lib/` are no longer excluded by the default configuration.
- Complexity thresholds apply per function, not to a sum of unrelated functions in a file.
- Health score excludes findings below 0.7 confidence.
- `--since <ref>` and `--baseline <ref>` compare findings with a Git baseline. Pull request Actions use the base branch and report only new high-confidence findings; file renames and increased complexity metrics are handled.
- Lemon Squeezy validation was replaced by offline Ed25519 license verification. Public repositories stay free; private repositories require a key only when `LICENSE_PUBLIC_KEY` is set.
- The landing page and docs no longer advertise an unavailable checkout or paid private plan.
- Temporary demo, report, cache, and generated code-dump files were removed; cache paths are ignored.

## Added

- `scripts/license-keys.mjs` generates Ed25519 key pairs and repository-scoped signed license keys.
- `PROGRESS.md` records this repair phase and its verification results.

## Verification

- `npm run build` — all six workspaces built successfully with TypeScript checks passing.
- `npm test` — 41 tests passed across the core and config packages.
- `npm run build:landing` — production build and TypeScript check passed.
- A local CLI smoke check exercised `analyze --since HEAD`.
- The key generator created a pair, signed a repository-scoped license, and the verifier accepted it.

GitHub-hosted pull request, SARIF upload, and private-repository license flows still need a real Actions run.
