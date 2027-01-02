import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import * as core from '@actions/core';
import * as github from '@actions/github';
import { loadConfig, validateLicenseKey } from '@codegate/config';
import { analyzeProject, analyzeSince, filterToNewFindings } from '@codegate/core';
import { generateMarkdownReport, generateSarifReport } from '@codegate/reporters';

interface GitHubEvent {
  repository?: { private?: boolean };
  pull_request?: { number?: number };
}

interface SarifResult {
  ruleId: string;
  message: { text: string };
  locations?: Array<{
    physicalLocation: {
      artifactLocation: { uri: string };
      region: { startLine: number; startColumn: number };
    };
  }>;
}

function input(name: string): string {
  return core.getInput(name) || '';
}

function requiredEnv(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required GitHub Actions environment variable: ${name}`);
  return value;
}

function escapeCommand(value: string): string {
  return value.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');
}

function escapeProperty(value: string): string {
  return escapeCommand(value).replaceAll(':', '%3A').replaceAll(',', '%2C');
}

function command(name: string, properties: Record<string, string | number>, message: string): void {
  const encodedProperties = Object.entries(properties)
    .map(([key, value]) => `${key}=${escapeProperty(String(value))}`)
    .join(',');
  process.stdout.write(`::${name} ${encodedProperties}::${escapeCommand(message)}\n`);
}

function setOutput(name: string, value: string): void {
  core.setOutput(name, value);
}

async function githubRequest<T>(path: string, token: string, method = 'GET', body?: unknown): Promise<T> {
  const octokit = github.getOctokit(token);
  const response = await octokit.request(`${method} ${path}`, body as Record<string, unknown>);
  return response.data as T;
}

function readEvent(): GitHubEvent {
  const eventPath = process.env.GITHUB_EVENT_PATH;
  if (!eventPath) return {};
  return JSON.parse(readFileSync(eventPath, 'utf8')) as GitHubEvent;
}

async function isPrivateRepository(
  event: GitHubEvent,
  owner: string,
  repo: string,
  token: string
): Promise<boolean> {
  if (typeof event.repository?.private === 'boolean') return event.repository.private;
  const repository = await githubRequest<{ private: boolean }>(`/repos/${owner}/${repo}`, token);
  return repository.private;
}

async function publishSarif(
  owner: string,
  repo: string,
  token: string,
  sarif: string,
  ref: string,
  sha: string
): Promise<void> {
  await githubRequest(`/repos/${owner}/${repo}/code-scanning/sarifs`, token, 'POST', {
    sarif: gzipSync(Buffer.from(sarif, 'utf8')).toString('base64'),
    ref,
    commit_sha: sha,
    tool_name: 'CodeGate',
  });
}

async function upsertComment(
  owner: string,
  repo: string,
  issueNumber: number,
  token: string,
  markdown: string
): Promise<void> {
  const marker = '<!-- codegate-report -->';
  const body = `${marker}\n${markdown}`;
  let page = 1;
  let commentId: number | undefined;
  while (true) {
    const comments = await githubRequest<Array<{ id: number; body?: string }>>(
      `/repos/${owner}/${repo}/issues/${issueNumber}/comments?per_page=100&page=${page}`,
      token
    );
    const existing = comments.find(comment => comment.body?.includes(marker));
    if (existing) { commentId = existing.id; break; }
    if (comments.length < 100) break;
    page++;
  }

  const path = commentId
    ? `/repos/${owner}/${repo}/issues/comments/${commentId}`
    : `/repos/${owner}/${repo}/issues/${issueNumber}/comments`;
  await githubRequest(path, token, commentId ? 'PATCH' : 'POST', { body });
}

function reportWarnings(sarif: string): void {
  const parsed = JSON.parse(sarif) as { runs: Array<{ results: SarifResult[] }> };
  for (const result of parsed.runs.flatMap(run => run.results)) {
    const location = result.locations?.[0]?.physicalLocation;
    command('warning', location ? {
      file: location.artifactLocation.uri,
      line: location.region.startLine,
      col: location.region.startColumn,
      title: result.ruleId,
    } : { title: result.ruleId }, result.message.text);
  }
}

async function main(): Promise<void> {
  const rootDir = resolve(input('path') || '.');
  const configInput = input('config');
  const config = loadConfig(configInput && configInput !== 'codegate.config.yml' ? configInput : undefined);
  const thresholds = {
    cyclomatic: readPositiveInteger(input('threshold-cyclomatic'), config.thresholds?.cyclomatic ?? 10),
    cognitive: readPositiveInteger(input('threshold-cognitive'), config.thresholds?.cognitive ?? 15),
  };
  const analysisOptions = {
    rootDir,
    thresholds,
    entryPoints: config.entryPoints,
    ignorePatterns: config.ignorePatterns,
    extensions: config.extensions,
  };

  const token = input('github-token') || process.env.GITHUB_TOKEN || '';
  const repository = process.env.GITHUB_REPOSITORY ?? '';
  const [owner, repo] = repository.split('/');
  if (!owner || !repo) throw new Error('GITHUB_REPOSITORY must contain owner/repo.');
  const event = readEvent();

  const isPrivate = await isPrivateRepository(event, owner, repo, token);
  const publicKey = process.env.LICENSE_PUBLIC_KEY;
  if (isPrivate && publicKey) {
    const licenseKey = input('license-key') || process.env.CODEGATE_LICENSE_KEY || config.license?.key || '';
    if (!licenseKey) throw new Error('Private repositories require a CodeGate Pro license key.');
    const license = validateLicenseKey(licenseKey, publicKey, repository);
    if (!license.valid) throw new Error(`CodeGate Pro license validation failed: ${license.reason ?? 'invalid license'}`);
  }

  const baseBranch = process.env.GITHUB_BASE_REF;
  const baselineRef = input('since') || (process.env.GITHUB_EVENT_NAME === 'pull_request' && baseBranch ? `origin/${baseBranch}` : '');
  const ratchet = baselineRef ? await analyzeSince(analysisOptions, baselineRef) : undefined;
  const analysis = ratchet
    ? filterToNewFindings(ratchet.analysis, ratchet.newFindings)
    : await analyzeProject(analysisOptions);

  const markdown = generateMarkdownReport(analysis);
  const prMarkdown = ratchet
    ? `**Ratchet baseline:** \`${ratchet.baselineRef}\` · ${ratchet.newFindings.length} new high-confidence findings · health ${ratchet.analysis.summary.healthScore}/100\n\n${markdown}`
    : markdown;
  const sarif = generateSarifReport(analysis);
  const sarifPath = resolve(process.env.RUNNER_TEMP || process.cwd(), 'codegate-results.sarif');
  mkdirSync(resolve(sarifPath, '..'), { recursive: true });
  writeFileSync(sarifPath, sarif, 'utf8');

  if (input('upload-sarif') !== 'false') {
    if (!token) throw new Error('github-token is required to upload SARIF.');
    await publishSarif(owner, repo, token, sarif, requiredEnv('GITHUB_REF'), requiredEnv('GITHUB_SHA'));
  }

  if (input('comment-on-pr') !== 'false' && process.env.GITHUB_EVENT_NAME === 'pull_request' && event.pull_request?.number) {
    if (!token) throw new Error('github-token is required to comment on pull requests.');
    await upsertComment(owner, repo, event.pull_request.number, token, prMarkdown);
  }

  reportWarnings(sarif);
  const summary = analysis.summary;
  const summaryText = ratchet
    ? `${summary.totalFiles} changed finding files, ${ratchet.changedFiles.length} changed files, ${ratchet.newFindings.length} new high-confidence findings, health ${ratchet.analysis.summary.healthScore}/100.`
    : `${summary.totalFiles} files, ${summary.totalFunctions} functions, ${summary.filesExceedingThreshold} files over thresholds, ${summary.circularDependencies} dependency cycles, health ${summary.healthScore}/100.`;
  setOutput('summary', summaryText);
  setOutput('sarif-file', sarifPath);
  process.stdout.write(`${summaryText}\n`);

  if (input('fail-on-threshold') !== 'false' && (ratchet
    ? ratchet.newFindings.length > 0
    : summary.filesExceedingThreshold > 0 || summary.circularDependencies > 0)) {
    throw new Error('CodeGate found complexity threshold violations or circular dependencies.');
  }
}

function readPositiveInteger(value: string, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed < 1) throw new Error('Threshold inputs must be positive integers.');
  return parsed;
}

main().catch(error => {
  const message = error instanceof Error ? error.message : String(error);
  core.setFailed(message);
  process.exitCode = 1;
});
