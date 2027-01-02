import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, relative, resolve } from 'node:path';
import { analyzeProject, type AnalyzeOptions } from './analyze';
import { newFindingsSince } from './findings';
import type { Finding, ProjectAnalysis } from './types';

export interface RatchetAnalysis {
  analysis: ProjectAnalysis;
  baselineRef: string;
  baselineCommit: string;
  changedFiles: string[];
  newFindings: Finding[];
}

export async function analyzeSince(options: AnalyzeOptions, baselineRef: string): Promise<RatchetAnalysis> {
  const repositoryRoot = execGit(options.rootDir, ['rev-parse', '--show-toplevel']).trim();
  const baselineCommit = execGit(repositoryRoot, ['merge-base', baselineRef, 'HEAD']).trim();
  const targetRelativePath = relative(repositoryRoot, resolve(options.rootDir)).replace(/\\/g, '/');
  const changedPaths = new Set<string>();
  const renamedPaths = new Map<string, string>();
  for (const line of execGit(repositoryRoot, ['diff', '--name-status', '--find-renames', '--diff-filter=ACMRTUXB', baselineCommit, '--']).split(/\r?\n/)) {
    const [status, firstPath, secondPath] = line.split('\t');
    if (!status || !firstPath) continue;
    if ((status.startsWith('R') || status.startsWith('C')) && secondPath) {
      renamedPaths.set(firstPath.replace(/\\/g, '/'), secondPath.replace(/\\/g, '/'));
      changedPaths.add(secondPath.replace(/\\/g, '/'));
    } else if (status !== 'D') {
      changedPaths.add(firstPath.replace(/\\/g, '/'));
    }
  }
  for (const path of execGit(repositoryRoot, ['ls-files', '--others', '--exclude-standard']).split(/\r?\n/).filter(Boolean)) {
    changedPaths.add(path.replace(/\\/g, '/'));
  }
  const toTargetPath = (path: string): string => {
    if (!targetRelativePath || targetRelativePath === '.') return path;
    return path.startsWith(`${targetRelativePath}/`) ? path.slice(targetRelativePath.length + 1) : '';
  };
  const changedFiles = [...changedPaths].map(toTargetPath).filter(Boolean);
  const targetRenames = new Map<string, string>();
  for (const [oldPath, newPath] of renamedPaths) {
    const oldTargetPath = toTargetPath(oldPath);
    const newTargetPath = toTargetPath(newPath);
    if (oldTargetPath && newTargetPath) targetRenames.set(oldTargetPath, newTargetPath);
  }

  const current = await analyzeProject(options);
  const tempParent = mkdtempSync(join(tmpdir(), 'codegate-baseline-'));
  const worktreePath = join(tempParent, basename(repositoryRoot) || 'repo');
  let worktreeAdded = false;
  try {
    execGit(repositoryRoot, ['worktree', 'add', '--quiet', '--detach', worktreePath, baselineCommit]);
    worktreeAdded = true;
    const baseline = await analyzeProject({ ...options, rootDir: worktreePath });
    return {
      analysis: current,
      baselineRef,
      baselineCommit,
      changedFiles,
      newFindings: newFindingsSince(current.findings, baseline.findings, changedFiles, targetRenames),
    };
  } finally {
    if (worktreeAdded) {
      try {
        execGit(repositoryRoot, ['worktree', 'remove', '--force', worktreePath]);
      } catch {
        // Still clean the isolated temporary directory if Git cleanup cannot complete.
      }
    }
    rmSync(tempParent, { recursive: true, force: true });
  }
}

export function filterToNewFindings(analysis: ProjectAnalysis, findings: Finding[]): ProjectAnalysis {
  const newByFile = new Map<string, Set<string>>();
  for (const finding of findings) {
    if (finding.ruleId !== 'complexity-cyclomatic' && finding.ruleId !== 'complexity-cognitive') continue;
    const symbol = finding.fingerprint.slice(`${finding.ruleId}:${finding.file}:`.length);
    const key = `${finding.ruleId}:${symbol}`;
    const fileSymbols = newByFile.get(finding.file) ?? new Set<string>();
    fileSymbols.add(key);
    newByFile.set(finding.file, fileSymbols);
  }

  const files = analysis.files.flatMap(file => {
    const symbols = newByFile.get(file.path);
    if (!symbols) return [];
    const functions = file.functions.filter(fn =>
      symbols.has(`complexity-cyclomatic:${fn.type}:${fn.name}`)
      || symbols.has(`complexity-cognitive:${fn.type}:${fn.name}`)
    );
    const cyclomaticDetails = file.cyclomaticComplexity.details.filter(detail =>
      symbols.has(`complexity-cyclomatic:${detail.type === 'class' || detail.type === 'block' ? 'function' : detail.type}:${detail.name}`)
    );
    const cognitiveDetails = file.cognitiveComplexity.details.filter(detail =>
      symbols.has(`complexity-cognitive:${detail.type === 'class' || detail.type === 'block' ? 'function' : detail.type}:${detail.name}`)
    );
    const cyclomaticExceeded = findings.some(finding => finding.file === file.path && finding.ruleId === 'complexity-cyclomatic');
    const cognitiveExceeded = findings.some(finding => finding.file === file.path && finding.ruleId === 'complexity-cognitive');
    return [{
      ...file,
      functions,
      cyclomaticComplexity: {
        ...file.cyclomaticComplexity,
        score: cyclomaticDetails.reduce((max, detail) => Math.max(max, detail.complexity), 0),
        exceeded: cyclomaticExceeded,
        details: cyclomaticDetails,
      },
      cognitiveComplexity: {
        ...file.cognitiveComplexity,
        score: cognitiveDetails.reduce((max, detail) => Math.max(max, detail.cognitiveComplexity), 0),
        exceeded: cognitiveExceeded,
        details: cognitiveDetails,
      },
    }];
  });

  const cycles = analysis.graph.circularDependencies.filter(cycle => {
    const paths = [...new Set(cycle)].sort();
    return findings.some(finding => finding.ruleId === 'circular-dependency'
      && finding.fingerprint === `circular-dependency:${paths.join('|')}`);
  });
  const unusedExports = analysis.deadCode.unusedExports.filter(exp => findings.some(finding =>
    finding.ruleId === 'unused-export' && finding.file === exp.file && finding.fingerprint.endsWith(`:${exp.exportName}`)
  ));
  const unreachableFiles = analysis.deadCode.unreachableFiles.filter(file => findings.some(finding =>
    finding.ruleId === 'unreachable-file' && finding.file === file
  ));
  const totalFunctions = files.reduce((sum, file) => sum + file.functions.length, 0);
  const filesExceedingThreshold = files.filter(file =>
    file.cyclomaticComplexity.exceeded || file.cognitiveComplexity.exceeded
  ).length;

  return {
    ...analysis,
    files,
    graph: { ...analysis.graph, circularDependencies: cycles },
    deadCode: {
      unusedExports,
      unreachableFiles,
      summary: {
        totalExports: analysis.deadCode.summary.totalExports,
        unusedExports: unusedExports.length,
        unreachableFiles: unreachableFiles.length,
      },
    },
    findings,
    summary: {
      ...analysis.summary,
      totalFiles: files.length,
      totalFunctions,
      circularDependencies: cycles.length,
      deadExports: unusedExports.length,
      unreachableFiles: unreachableFiles.length,
      filesExceedingThreshold,
    },
  };
}

function execGit(cwd: string, args: string[]): string {
  try {
    return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Could not run git ${args[0] ?? 'command'} in ${cwd}: ${detail}`);
  }
}
