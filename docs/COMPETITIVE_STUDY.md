# CodeGate: study, problems to fix, and roadmap to bug detection

Date: January 2027. Competitor data comes from public pages found by web search; some prices come from third-party roundups. No competitor was installed, and no customer was interviewed. CodeGate 0.2 was run on four open-source projects.

## 1. Summary

- Quality checks alone (complexity, cycles, dead code) are commodities. Free tools do more of them than CodeGate.
- Expanding into bug detection is the right direction, but AI review is also crowded.
- The recommended position: **a pull-request merge gate that blocks only new, proven problems.** Reuse strong open-source engines for detection; build the part that decides, de-duplicates and proves.
- Fix the false positives in section 4 before adding anything.

## 2. Market

### 2.1 Quality and static analysis

| Tool | Offer | Price |
|---|---|---|
| [Fallow](https://github.com/fallow-rs/fallow) | Health, hotspots, duplication, cycles, unused code, boundaries, changed-file gate, LSP, MCP | Free, MIT |
| [SonarQube Cloud](https://www.sonarsource.com/products/sonarqube/pricing/) | Quality and security platform | Free up to 50k private lines; from $34/month for 100k |
| [CodeScene](https://codescene.com/pricing) | Code health and hotspots | EUR 18 per active author per month |
| [Knip](https://knip.dev/) | Unused files, exports, dependencies | Free |

### 2.2 Bug and security detection

| Tool | Offer | Price or licence | Use for CodeGate |
|---|---|---|---|
| [Oxlint + tsgolint](https://oxc.rs/blog/2026-07-22-type-aware-linting-stable) | Fast type-aware rules such as `no-floating-promises`; stable since July 2026 | Open source | **Integrate** |
| [CodeQL](https://konvu.com/compare/semgrep-vs-codeql) | Deep data-flow analysis | Free for public repos; private repos need GitHub Code Security (about $30 per committer per month) | Do not bundle |
| Semgrep / Opengrep | Pattern and taint rules | Engine LGPL-2.1; [Semgrep's own rules restrict use in competing products](https://laptop251.com/free-fortify-alternatives/) | Opengrep with our own rules, later |
| [CodeRabbit, Greptile, Bugbot, Copilot review](https://repowise.dev/blog/comparisons/ai-code-review-pricing-compared) | LLM review of pull requests | About $24-48 per developer per month, or about $1-1.50 per review | Competitors; do not copy |

Check every licence yourself before shipping a third-party engine.

### 2.3 Why bug detection matters now

Reports on AI-written code point the same way, but most come from vendors that sell scanners or reviews, and they were read here through secondary sources.

- CodeRabbit: AI co-authored pull requests had about 1.7 times more issues (470 open-source pull requests).
- Veracode: a large share (roughly 38-45%, depending on the test round) of AI code-generation tasks produced a known security flaw.
- A USENIX Security 2025 study: 19.7% of packages recommended by LLMs did not exist. [Summary](https://dev.to/coppersundev/is-ai-generated-code-buggier-the-2025-26-data-5acf)

Teams produce more code than they can review. A gate that is quiet and trustworthy is worth more than one that reports more.

## 3. Measurement: CodeGate 0.2 on real projects

Default settings, no configuration, shallow clones taken on 2 January 2027.

| Project | Files | Time | Health | Over complexity limits | Cycles | "Unreachable" files |
|---|---|---|---|---|---|---|
| express | 147 | 2.3 s | C (76) | 22 | 0 | 140 |
| hono | 227 | 1.5 s | F (34) | 166 | 4 | 68 |
| ky | 99 | 1.1 s | A (98) | 30 | 0 | 0 |
| zustand | 30 | 0.4 s | C (71) | 9 | 0 | 27 |

"Over complexity limits" counts findings; one function can have two. Speed is fine at this size. **The unreachable-file numbers are largely wrong.** The other findings were not reviewed by hand.

## 4. Problems to fix

### P0: before anyone uses it

| # | Problem | Evidence or cause | Fix |
|---|---|---|---|
| 1 | `test/` and `examples/` files reported unreachable | express | Treat test, example and benchmark folders as entry points |
| 2 | Library sources reported unreachable | zustand: `exports` points to built files such as `./*.js`, built from `src/*.ts` | Map `exports` patterns back to `src` |
| 3 | Nested packages outside workspaces are not understood | zustand `examples/demo`; likely also parts of hono | Read every nested `package.json` |
| 4 | Health score is distorted by 1-3 and never calibrated | Table above | Exclude low-confidence findings; calibrate on 30 projects |
| 5 | The Action was only simulated locally | PR comment, SARIF upload and base fetch never ran on GitHub | Test on a real repository, including a fork pull request |
| 6 | Not installable as documented | No `v1` tag, packages not on npm | Tag, publish, choose a name |
| 7 | Name collision with Stacklok's [CodeGate](https://github.com/stacklok/codegate) | Deprecated, but still found by search | Check trademarks, consider renaming |
| 8 | Caches committed to git | Most tracked files are `.npm-cache` | `git rm -r --cached .npm-cache .turbo` |

### P1: accuracy and robustness

- Several anonymous units with the same name are numbered by order, so inserting one can make old debt look new.
- Renamed files and functions count as new.
- `codegate-ignore-next` only works on the line directly above the function.
- `tsconfig.json` `extends` is not followed.
- `export *` marks a whole module as used, which hides dead code.
- Vue, Svelte and Astro files are skipped.
- The base commit is analyzed again on every run; cache it.
- Leftover scripts `packages/core/run-tests.mjs` and `test-runner.mjs` look unused.
- The landing page still shows an invented terminal sample and a $10 plan that cannot be bought yet.

## 5. Beyond quality: features to add

### 5.1 Architecture: one gate, many detectors

```
detectors (complexity, type-aware lint, secrets, dependencies, tests)
        -> one Finding format
        -> keep only changed lines / new problems
        -> de-duplicate and rank by confidence
        -> block | comment | note
```

CodeGate already has the `Finding` type and the new-versus-old gate. Each detector is an adapter that returns findings.

### 5.2 Features, in order

Effort: S = days, M = 1-3 weeks, L = more than a month (rough, one developer).

| Phase | Feature | What it catches | Effort |
|---|---|---|---|
| 1 | Type-aware bug rules through Oxlint | Forgotten `await`, promises in conditions, unsafe `any` | M |
| 1 | Secret scanning (integrate an existing scanner such as gitleaks) | Keys and tokens in the diff | S |
| 1 | Dependency check | Vulnerable packages (for example with OSV data); imports missing from `package.json` | M |
| 1 | Hallucinated-package guard | A new dependency that does not exist, is very new or has very few downloads | S |
| 2 | Own rules for common bugs | Swallowed errors, `forEach(async ...)`, missing `await` in `try`, SQL built from strings | M |
| 2 | Change-risk score | Large change + complex hotspot + no test change | S |
| 2 | Inline PR comments with the reason and a suggested fix | Makes findings actionable | M |
| 2 | Coverage of changed lines (read lcov) | Untested new code | S |
| 3 | **Proof mode**: an LLM (the user's own key) writes a test for a suspicious change; report a bug only if the test fails and shows it | Logic and edge-case bugs | L |
| 3 | Auto-fix pull request, only when tests pass | Saves review time | L |

### 5.3 The differentiator: "no proof, no blocking"

AI reviewers comment; people then have to judge each comment. CodeGate would block only for deterministic rules or for an LLM finding with a failing test that a developer can run. It was not checked whether a competitor already does this; check before marketing it.

Safety rules for proof mode:

- Generated tests execute code. Run them in a sandbox without secrets or network.
- Never run it automatically on pull requests from forks.
- Treat text in the repository as untrusted input to the model.
- Make sending code to a model opt-in; the default stays offline.
- A failing test can be wrong. Show it and let the developer dismiss it.

### 5.4 What not to build

- Your own type checker or data-flow engine.
- A generic AI chat reviewer.
- A hosted dashboard before there are users.

## 6. Business

1. Free and open: the gate, deterministic detectors, CLI and Action.
2. Paid, later: proof mode hosted for teams, organization policies, trends across repositories.
3. Do not charge per repository for checks that are free elsewhere.
4. Lemon Squeezy [stops processing payments on 31 March 2027](https://docs.lemonsqueezy.com/migration) and takes no new stores. Pick another provider that can pay out to your country. CodeGate 0.2 uses offline license keys, so the provider can be changed freely.

## 7. Plan

| Weeks | Goal | Done when |
|---|---|---|
| 1-2 | Fix P0 1-4; test the Action on GitHub; tag `v1` | Fewer than 1 in 10 hand-checked findings is false on 10 projects |
| 3-6 | Oxlint type-aware, secrets, dependency guard | Finds real bugs in at least 3 public projects |
| 7-10 | Inline comments; 5 outside users | They keep it enabled for 2 weeks |
| 11-16 | Proof mode prototype on 20 known past bugs | It reproduces at least 5 with few false alarms |

**Decision point:** if proof mode reproduces fewer than 5 of 20, drop it and stay a fast deterministic gate. If fewer than 3 outside repositories use CodeGate after 90 days, narrow to one audience, such as teaching.
