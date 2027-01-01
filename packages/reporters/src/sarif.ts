import type { ProjectAnalysis } from '@codegate/core';

interface SarifReport {
  version: '2.1.0';
  $schema: string;
  runs: SarifRun[];
}

interface SarifRun {
  tool: {
    driver: {
      name: string;
      version: string;
      informationUri: string;
      rules: SarifRule[];
    };
  };
  results: SarifResult[];
}

interface SarifRule {
  id: string;
  name: string;
  shortDescription: { text: string };
  fullDescription: { text: string };
  help: { text: string; markdown: string };
  defaultConfiguration: { level: 'note' | 'warning' | 'error' };
}

interface SarifResult {
  ruleId: string;
  level: 'note' | 'warning' | 'error';
  message: { text: string };
  locations: SarifLocation[];
  properties: {
    severity: string;
    complexity: number;
    threshold: number;
  };
}

interface SarifLocation {
  physicalLocation: {
    artifactLocation: { uri: string; uriBaseId?: string };
    region: { startLine: number; startColumn: number; endLine: number; endColumn: number };
  };
}

const RULES: SarifRule[] = [
  {
    id: 'cyclomatic-complexity',
    name: 'Cyclomatic Complexity',
    shortDescription: { text: 'Function exceeds cyclomatic complexity threshold' },
    fullDescription: { text: 'Cyclomatic complexity measures the number of linearly independent paths through a function. High complexity indicates code that is difficult to test and maintain.' },
    help: { text: 'Consider refactoring into smaller functions.', markdown: 'Consider refactoring into smaller functions.' },
    defaultConfiguration: { level: 'warning' },
  },
  {
    id: 'cognitive-complexity',
    name: 'Cognitive Complexity',
    shortDescription: { text: 'Function exceeds cognitive complexity threshold' },
    fullDescription: { text: 'Cognitive complexity measures how difficult code is to understand. It penalizes nesting, recursion, and complex control flow.' },
    help: { text: 'Reduce nesting, extract methods, simplify conditions.', markdown: 'Reduce nesting, extract methods, simplify conditions.' },
    defaultConfiguration: { level: 'warning' },
  },
  {
    id: 'circular-dependency',
    name: 'Circular Dependency',
    shortDescription: { text: 'Circular dependency detected between modules' },
    fullDescription: { text: 'Circular dependencies make code harder to understand, test, and maintain. They can also cause runtime issues.' },
    help: { text: 'Extract shared code to a separate module or use dependency inversion.', markdown: 'Extract shared code to a separate module or use dependency inversion.' },
    defaultConfiguration: { level: 'error' },
  },
  {
    id: 'dead-code',
    name: 'Dead Code',
    shortDescription: { text: 'Unused export or unreachable file detected' },
    fullDescription: { text: 'Dead code increases bundle size and maintenance burden without providing value.' },
    help: { text: 'Remove unused exports or delete unreachable files.', markdown: 'Remove unused exports or delete unreachable files.' },
    defaultConfiguration: { level: 'note' },
  },
];

export function generateSarifReport(analysis: ProjectAnalysis): string {
  const results: SarifResult[] = [];

  for (const file of analysis.files) {
    for (const detail of file.cyclomaticComplexity.details) {
      if (detail.complexity > file.cyclomaticComplexity.threshold) {
        results.push({
          ruleId: 'cyclomatic-complexity',
          level: 'warning',
          message: { text: `Function '${detail.name}' has cyclomatic complexity ${detail.complexity} (threshold: ${file.cyclomaticComplexity.threshold})` },
          locations: [{
            physicalLocation: {
              artifactLocation: { uri: file.path },
              region: {
                startLine: detail.location.start.line,
                startColumn: detail.location.start.column,
                endLine: detail.location.end.line,
                endColumn: detail.location.end.column,
              },
            },
          }],
          properties: {
            severity: 'warning',
            complexity: detail.complexity,
            threshold: file.cyclomaticComplexity.threshold,
          },
        });
      }
    }

    for (const detail of file.cognitiveComplexity.details) {
      if (detail.cognitiveComplexity > file.cognitiveComplexity.threshold) {
        results.push({
          ruleId: 'cognitive-complexity',
          level: 'warning',
          message: { text: `Function '${detail.name}' has cognitive complexity ${detail.cognitiveComplexity} (threshold: ${file.cognitiveComplexity.threshold})` },
          locations: [{
            physicalLocation: {
              artifactLocation: { uri: file.path },
              region: {
                startLine: detail.location.start.line,
                startColumn: detail.location.start.column,
                endLine: detail.location.end.line,
                endColumn: detail.location.end.column,
              },
            },
          }],
          properties: {
            severity: 'warning',
            complexity: detail.cognitiveComplexity,
            threshold: file.cognitiveComplexity.threshold,
          },
        });
      }
    }
  }

  for (const cycle of analysis.graph.circularDependencies) {
    const cycleStr = cycle.join(' -> ');
    results.push({
      ruleId: 'circular-dependency',
      level: 'error',
      message: { text: `Circular dependency: ${cycleStr}` },
      locations: cycle.slice(0, -1).map(file => ({
        physicalLocation: {
          artifactLocation: { uri: file },
          region: { startLine: 1, startColumn: 1, endLine: 1, endColumn: 1 },
        },
      })),
      properties: {
        severity: 'error',
        complexity: cycle.length - 1,
        threshold: 0,
      },
    });
  }

  for (const dead of analysis.deadCode.unusedExports) {
    results.push({
      ruleId: 'dead-code',
      level: 'note',
      message: { text: `Unused export '${dead.exportName}' in ${dead.file}` },
      locations: [{
        physicalLocation: {
          artifactLocation: { uri: dead.file },
          region: {
            startLine: dead.location.start.line || 1,
            startColumn: dead.location.start.column || 1,
            endLine: dead.location.end.line || 1,
            endColumn: dead.location.end.column || 1,
          },
        },
      }],
      properties: {
        severity: 'note',
        complexity: 0,
        threshold: 0,
      },
    });
  }

  for (const file of analysis.deadCode.unreachableFiles) {
    results.push({
      ruleId: 'dead-code',
      level: 'note',
      message: { text: `Unreachable file: ${file}` },
      locations: [{
        physicalLocation: {
          artifactLocation: { uri: file },
          region: { startLine: 1, startColumn: 1, endLine: 1, endColumn: 1 },
        },
      }],
      properties: {
        severity: 'note',
        complexity: 0,
        threshold: 0,
      },
    });
  }

  const report: SarifReport = {
    version: '2.1.0',
    $schema: 'https://json.schemastore.org/sarif-2.1.0.json',
    runs: [{
      tool: {
        driver: {
          name: 'CodeGate',
          version: '0.0.0',
          informationUri: 'https://github.com/glm7md/codegate',
          rules: RULES,
        },
      },
      results,
    }],
  };

  return JSON.stringify(report, null, 2);
}