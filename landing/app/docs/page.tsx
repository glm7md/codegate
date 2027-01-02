export const metadata = {
  title: 'Documentation — CodeGate',
  description: 'Install CodeGate, configure analysis thresholds, and run it in GitHub Actions.',
};

const configExample = `thresholds:\n  cyclomatic: 10\n  cognitive: 15\nignorePatterns:\n  - node_modules\n  - dist\nentryPoints:\n  - src/index.ts\noutput:\n  format: text\n  includeDetails: true`;
const workflowExample = 'name: CodeGate\non: [push, pull_request]\npermissions:\n  contents: read\n  issues: write\n  security-events: write\njobs:\n  analyze:\n    runs-on: ubuntu-latest\n    steps:\n      - uses: actions/checkout@v4\n      - uses: glm7md/codegate@v1\n        with:\n          github-token: ${{ github.token }}\n          threshold-cyclomatic: \'10\'\n          threshold-cognitive: \'15\'';

export default function DocsPage() {
  return (
    <main className="mx-auto max-w-4xl px-6 py-10 md:px-10">
      <a href="/" className="text-sm font-semibold text-[#516650]">← CodeGate home</a>
      <p className="mt-16 text-xs font-bold uppercase tracking-[.18em] text-[#718172]">Documentation</p>
      <h1 className="mt-4 text-5xl font-semibold tracking-[-.05em]">Get started with CodeGate.</h1>
      <p className="mt-5 max-w-2xl text-lg leading-8 text-[#65716a]">Analyze a JavaScript or TypeScript project locally, then apply the same thresholds in CI.</p>
      <section className="mt-14 border-t border-[#dfe5db] pt-8"><h2 className="text-2xl font-semibold">1. Run the CLI</h2><pre className="mt-5 overflow-x-auto rounded-xl bg-[#17251e] p-5 font-mono text-sm leading-7 text-[#c9fa73]"><code>npx --yes --package @codegate/cli codegate analyze . --format text</code></pre><p className="mt-4 leading-7 text-[#65716a]">Choose <code>json</code>, <code>markdown</code>, <code>sarif</code>, or <code>text</code> with <code>--format</code>. Use <code>--output report.sarif</code> to write a file. Threshold violations and dependency cycles return exit code 1; configuration or analysis errors return exit code 2.</p></section>
      <section className="mt-12 border-t border-[#dfe5db] pt-8"><h2 className="text-2xl font-semibold">2. Add a YAML config</h2><p className="mt-3 text-[#65716a]">Create <code>codegate.config.yml</code> in your project root. Every option is optional.</p><pre className="mt-5 overflow-x-auto rounded-xl bg-[#17251e] p-5 font-mono text-sm leading-7 text-white/85"><code>{configExample}</code></pre></section>
      <section id="github-action" className="mt-12 border-t border-[#dfe5db] pt-8"><h2 className="text-2xl font-semibold">3. Run in GitHub Actions</h2><p className="mt-3 leading-7 text-[#65716a]">Grant the action the permissions needed for SARIF and comments. You can turn either output off with <code>upload-sarif: 'false'</code> or <code>comment-on-pr: 'false'</code>.</p><pre className="mt-5 overflow-x-auto rounded-xl bg-[#17251e] p-5 font-mono text-sm leading-7 text-white/85"><code>{workflowExample}</code></pre></section>
      <section className="mt-12 border-t border-[#dfe5db] pt-8"><h2 className="text-2xl font-semibold">Ratchet and health score</h2><p className="mt-3 leading-7 text-[#65716a]">Pull requests compare against their base branch and report only new high-confidence findings. Locally, run <code>codegate analyze . --since main</code>. The health score is 0–100 and leaves out low-confidence dead-code results.</p></section>
      <section className="mt-12 border-t border-[#dfe5db] pt-8"><h2 className="text-2xl font-semibold">Offline licenses</h2><p className="mt-3 leading-7 text-[#65716a]">Public repositories are always free. Private repositories are free until <code>LICENSE_PUBLIC_KEY</code> is configured. After that, pass an Ed25519-signed key with <code>license-key</code>; the Action checks it locally without a license API.</p></section>
    </main>
  );
}
