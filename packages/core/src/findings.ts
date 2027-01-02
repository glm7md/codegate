import type { DependencyGraph, DeadCodeResult, Finding, FileAnalysis } from './types';

const HEALTH_CONFIDENCE_FLOOR = 0.7;

export function collectFindings(
  files: FileAnalysis[],
  graph: DependencyGraph,
  deadCode: DeadCodeResult
): Finding[] {
  const findings: Finding[] = [];

  for (const file of files) {
    for (const fn of file.functions) {
      const symbol = `${fn.type}:${fn.name}`;
      if (fn.cyclomatic > file.cyclomaticComplexity.threshold) {
        findings.push({
          ruleId: 'complexity-cyclomatic',
          file: file.path,
          message: `${fn.name} has cyclomatic complexity ${fn.cyclomatic} (limit ${file.cyclomaticComplexity.threshold}).`,
          confidence: 0.98,
          fingerprint: `complexity-cyclomatic:${file.path}:${symbol}`,
          metricValue: fn.cyclomatic,
        });
      }
      if (fn.cognitive > file.cognitiveComplexity.threshold) {
        findings.push({
          ruleId: 'complexity-cognitive',
          file: file.path,
          message: `${fn.name} has cognitive complexity ${fn.cognitive} (limit ${file.cognitiveComplexity.threshold}).`,
          confidence: 0.98,
          fingerprint: `complexity-cognitive:${file.path}:${symbol}`,
          metricValue: fn.cognitive,
        });
      }
    }
  }

  for (const cycle of graph.circularDependencies) {
    const relatedFiles = [...new Set(cycle)].sort();
    findings.push({
      ruleId: 'circular-dependency',
      file: relatedFiles[0] ?? '',
      relatedFiles,
      message: `Circular dependency: ${cycle.join(' → ')}.`,
      confidence: 0.98,
      fingerprint: `circular-dependency:${relatedFiles.join('|')}`,
    });
  }

  for (const exp of deadCode.unusedExports) {
    findings.push({
      ruleId: 'unused-export',
      file: exp.file,
      message: `Export ${exp.exportName} is not imported by reachable project code.`,
      confidence: 0.65,
      fingerprint: `unused-export:${exp.file}:${exp.exportName}`,
    });
  }

  for (const file of deadCode.unreachableFiles) {
    findings.push({
      ruleId: 'unreachable-file',
      file,
      message: 'File is not reachable from a detected entry point.',
      confidence: 0.4,
      fingerprint: `unreachable-file:${file}`,
    });
  }

  return findings;
}

export function calculateHealthScore(findings: Finding[]): number {
  const trustedFindings = findings.filter(finding => finding.confidence >= HEALTH_CONFIDENCE_FLOOR);
  return Math.max(0, 100 - trustedFindings.length);
}

export function newFindingsSince(
  current: Finding[],
  baseline: Finding[],
  changedFiles: string[],
  renamedFiles: Map<string, string> = new Map()
): Finding[] {
  const baselineByFingerprint = new Map<string, Finding>();
  for (const finding of baseline) {
    const mapped = mapRenamedFinding(finding, renamedFiles);
    baselineByFingerprint.set(mapped.fingerprint, mapped);
  }
  const changed = new Set(changedFiles.map(path => path.replace(/\\/g, '/')));
  return current.filter(finding => {
    const affectsChangedFile = changed.has(finding.file) || finding.relatedFiles?.some(file => changed.has(file));
    const oldFinding = baselineByFingerprint.get(finding.fingerprint);
    const metricWorsened = finding.metricValue !== undefined
      && oldFinding?.metricValue !== undefined
      && finding.metricValue > oldFinding.metricValue;
    return affectsChangedFile && finding.confidence >= HEALTH_CONFIDENCE_FLOOR && (!oldFinding || metricWorsened);
  });
}

function mapRenamedFinding(finding: Finding, renamedFiles: Map<string, string>): Finding {
  const relatedFiles = finding.relatedFiles?.map(file => renamedFiles.get(file) ?? file);
  let fingerprint = finding.fingerprint;
  if (finding.ruleId === 'circular-dependency') {
    const paths = fingerprint.slice('circular-dependency:'.length).split('|')
      .map(file => renamedFiles.get(file) ?? file).sort();
    fingerprint = `circular-dependency:${paths.join('|')}`;
  } else {
    const prefix = `${finding.ruleId}:${finding.file}:`;
    if (fingerprint.startsWith(prefix)) {
      fingerprint = `${finding.ruleId}:${renamedFiles.get(finding.file) ?? finding.file}:${fingerprint.slice(prefix.length)}`;
    }
  }
  return {
    ...finding,
    file: renamedFiles.get(finding.file) ?? finding.file,
    relatedFiles,
    fingerprint,
  };
}
