# GitHub Marketplace listing

CodeGate is packaged as a JavaScript GitHub Action in the repository root. Before creating a Marketplace listing:

1. Build the action with `npm run build --workspace @codegate/action` and commit `apps/action/dist/index.js`.
2. Push a version tag such as `v0.1.0`, then create a GitHub release for that tag.
3. In the repository settings, choose **GitHub Marketplace** and use the metadata from the root `action.yml`.
4. Keep `v1` pointed at the latest compatible `v1.x` release after publishing updates.

Example workflow:

```yaml
name: CodeGate
on: [push, pull_request]
permissions:
  contents: read
  issues: write
  security-events: write
jobs:
  analyze:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: glm7md/codegate@v1
        with:
          github-token: ${{ secrets.GITHUB_TOKEN }}
          threshold-cyclomatic: '10'
          threshold-cognitive: '15'
```

Private repositories need a Lemon Squeezy license key and the product ID configured in repository secrets and action inputs. Public repositories run without a license key. The repository needs the permissions above for PR comments and SARIF uploads.

## Listing copy

**Short description:** AST-based JavaScript and TypeScript quality checks for GitHub Actions.

**About:** CodeGate checks cyclomatic and cognitive complexity, circular dependencies, and unreachable code. It can fail CI at configured thresholds, upload SARIF findings to code scanning, and update one Markdown summary comment on pull requests.

**Categories:** Code quality, developer tools.
