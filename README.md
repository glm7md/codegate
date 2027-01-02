# CodeGate

> **Smart Code Quality Gate** — GitHub Action + CLI that analyzes cyclomatic/cognitive complexity, dependency graphs, circular dependencies, and dead code. Built on pure algorithms (AST-based), zero external AI, runs in your CI.

[![npm](https://img.shields.io/npm/v/@codegate/cli?label=cli)](https://www.npmjs.com/package/@codegate/cli)
[![GitHub Action](https://img.shields.io/badge/GitHub%20Action-Marketplace-blue)](https://github.com/marketplace/actions/codegate)
[![License](https://img.shields.io/github/license/glm7md/codegate)](LICENSE)

## Why CodeGate?

| Feature | CodeGate | ESLint | SonarQube |
|---------|----------|--------|-----------|
| **Cyclomatic Complexity** | ✅ Per-function | ⚠️ Rules only | ✅ |
| **Cognitive Complexity** | ✅ Per-function (nesting-aware) | ❌ | ✅ |
| **Circular Dependencies** | ✅ Graph-based detection | ❌ | ✅ |
| **Dead Code (reachability)** | ✅ Entry-point analysis | ❌ | ⚠️ |
| **Zero-config CLI** | ✅ `npx codegate` | ❌ | ❌ |
| **GitHub Action** | ✅ SARIF + PR comments | ✅ | ✅ |
| **Free for public repos** | ✅ Forever | ✅ | ❌ |
| **Private repos** | Free by default; offline signed key is optional | N/A | $$$ |

## Quick Start

### GitHub Action (Recommended)

```yaml
# .github/workflows/codegate.yml
name: CodeGate
on: [push, pull_request]
jobs:
  codegate:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
        with:
          fetch-depth: 0
      - uses: glm7md/codegate@v1
        env:
          LICENSE_PUBLIC_KEY: ${{ vars.LICENSE_PUBLIC_KEY }}
        with:
          github-token: ${{ secrets.GITHUB_TOKEN }}
          threshold-cyclomatic: '10'
          threshold-cognitive: '15'
          fail-on-threshold: 'true'
```

Pull requests use their base branch as a ratchet baseline in the Action. For local checks, pass a Git ref explicitly:

```bash
codegate analyze . --since main
# --baseline is an alias for --since
```

The ratchet compares findings against the baseline and emits only new high-confidence findings in changed files. The health score starts at 100 and subtracts one point per finding with confidence of at least 0.7; lower-confidence dead-code findings do not affect it.

### CLI (Local Development)

```bash
npx --yes --package @codegate/cli codegate analyze
# or
npm install -g @codegate/cli
codegate analyze
```

## What It Detects

| Check | Description | Default Threshold |
|-------|-------------|-------------------|
| **Cyclomatic Complexity** | McCabe's metric: decision points + 1 | 10 |
| **Cognitive Complexity** | Nesting-aware, recursion-penalized | 15 |
| **Circular Dependencies** | Import cycles via graph traversal | 0 (error) |
| **Unreachable Files** | Files not reachable from entry points | - |
| **Unused Exports** | Exports never imported by reachable code | - |

## Configuration

Create `codegate.config.yml` from [`codegate.config.example.yml`](codegate.config.example.yml):

```yaml
thresholds:
  cyclomatic: 10
  cognitive: 15
ignorePatterns:
  - node_modules
  - dist
  - '*.config.*'
  - '*.d.ts'
entryPoints:
  - src/index.ts
  - src/cli.ts
githubAction:
  failOnThreshold: true
  commentOnPR: true
  annotateCode: true
```

Test, example, benchmark, and script directories are entry points automatically. Package `exports` targets are mapped back to matching files under each package's `src/` directory.

## Offline licenses

Public repositories are always free. Private repositories are also free unless `LICENSE_PUBLIC_KEY` is configured for the Action. When it is configured, provide a signed key with the `license-key` input. The Action verifies Ed25519 signatures locally and does not contact a license API.

Generate an Ed25519 key pair with `node scripts/license-keys.mjs --generate-keypair`. Keep the private signing key offline. Set a repository Actions variable named `LICENSE_PUBLIC_KEY` and pass it through the step's `env` block as shown above. Sign repository-scoped keys with:

```bash
CODEGATE_LICENSE_PRIVATE_KEY="$(cat private-key.pem)" node scripts/license-keys.mjs --id customer-123 --repo owner/name
```

Pass the resulting token as the `CODEGATE_LICENSE_KEY` secret (or the Action's `license-key` input). Keys may include an `--expires YYYY-MM-DD` date.

## Output Formats

| Format | Use Case |
|--------|----------|
| **JSON** | Programmatic consumption |
| **SARIF** | GitHub Security tab, VS Code |
| **Markdown** | PR comments, README badges |
| **Text** | Terminal output |

## Architecture

```
codegate/
├── packages/
│   ├── core/          # Pure algorithms (Babel AST, Graph theory)
│   ├── config/        # Zod schema + defaults
│   ├── reporters/     # JSON / SARIF / Markdown
│   └── types/         # Shared TypeScript types
├── apps/
│   ├── cli/           # CLI entry point
│   └── action/        # GitHub Action wrapper
└── landing/           # Marketing site (Next.js)
```

## Algorithms Implemented

### Cyclomatic Complexity (McCabe)
- Counts decision points: `if`, `else if`, `switch case`, `catch`, `while`, `for`, `for-in`, `for-of`, `&&`, `||`, `??`, `?.`
- Base complexity = 1 per function
- Per-function and file-level reporting

### Cognitive Complexity (SonarSource)
- Increments for each control structure
- **Nesting penalty**: +1 per nesting level
- **Recursion penalty**: +1 for recursive calls
- **Async/await/yield**: Additional cognitive load
- More accurate "understandability" metric

### Dependency Graph & Circular Detection
- Babel-based import/export parsing
- Resolves relative imports with extensions
- Tarjan's algorithm for cycle detection
- Entry point inference (files not imported by others)

### Dead Code Detection (Reachability Analysis)
- BFS from entry points through import graph
- Unreachable files = dead code
- Unused exports = exported but never imported by reachable code
- Specifier-level precision (planned)

## Development

```bash
# Install dependencies
npm install

# Run tests
npm test

# Build all packages
npm run build

# Lint
npm run lint

# Format
npm run format
```

## Roadmap

### Phase 1 (Current) - Core Algorithms ✅
- [x] Cyclomatic complexity
- [x] Cognitive complexity
- [x] Dependency graph + circular deps
- [x] Dead code detection
- [x] Test suite
- [x] CLI (`apps/cli/`)
- [x] GitHub Action (`action.yml`, `apps/action/`)

### Phase 2 - Productization
- [x] Config file loading (YAML)
- [x] Offline signed license validation
- [x] npm and GitHub Marketplace release files prepared
- [x] Landing page and documentation

### Phase 3 - Growth
- [ ] TypeScript strictness checks
- [ ] Test coverage gate
- [ ] Monorepo support
- [ ] VS Code extension

## License

MIT © [Mohamed Hisham](https://github.com/glm7md)
# codegate
