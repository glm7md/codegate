// Main analysis orchestrator - combines all algorithms

import { readFileSync, readdirSync, statSync, existsSync } from 'fs';
import { resolve, relative, extname } from 'path';
import {
  calculateCyclomaticComplexityPerFunction,
  calculateCognitiveComplexityPerFunction,
} from './complexity';
import {
  buildDependencyGraph,
  findDeadCode,
} from './graph';
import { calculateHealthScore, collectFindings } from './findings';
import type {
  DependencyGraph,
  ProjectAnalysis,
  FileAnalysis,
  ProjectSummary,
  FunctionComplexity,
  ClassComplexity,
  ComplexityResult,
} from './types';

const DEFAULT_THRESHOLDS = {
  cyclomatic: 10,
  cognitive: 15,
};

const EXTENSIONS = ['.js', '.ts', '.jsx', '.tsx', '.mjs', '.cjs'];

export interface AnalyzeOptions {
  rootDir: string;
  entryPoints?: string[];
  thresholds?: {
    cyclomatic?: number;
    cognitive?: number;
  };
  ignorePatterns?: string[];
  extensions?: string[];
}

export async function analyzeProject(options: AnalyzeOptions): Promise<ProjectAnalysis> {
  const {
    rootDir,
    entryPoints = [],
    thresholds = DEFAULT_THRESHOLDS,
    ignorePatterns = ['node_modules', 'dist', 'build', '.git', 'coverage', '.next', 'out'],
    extensions = EXTENSIONS,
  } = options;
  const effectiveThresholds = {
    cyclomatic: thresholds.cyclomatic ?? DEFAULT_THRESHOLDS.cyclomatic,
    cognitive: thresholds.cognitive ?? DEFAULT_THRESHOLDS.cognitive,
  };

  const files = findSourceFiles(rootDir, extensions, ignorePatterns);

  const fileAnalyses: FileAnalysis[] = [];
  let totalLines = 0;
  let totalFunctions = 0;
  let totalClasses = 0;
  let maxCyclomatic = 0;
  let maxCognitive = 0;
  let cyclomaticSum = 0;
  let cognitiveSum = 0;
  let filesExceedingThreshold = 0;

  for (const filePath of files) {
    const relPath = relative(rootDir, filePath).replace(/\\/g, '/');
    const code = readFileSync(filePath, 'utf-8');
    const lines = code.split('\n').length;
    totalLines += lines;

    const cyclomaticDetails = calculateCyclomaticComplexityPerFunction(code);
    const cognitiveDetails = calculateCognitiveComplexityPerFunction(code);
    const cyclomaticScore = cyclomaticDetails.reduce((max, detail) => Math.max(max, detail.complexity), 0);
    const cognitiveScore = cognitiveDetails.reduce((max, detail) => Math.max(max, detail.cognitiveComplexity), 0);

    const functions: FunctionComplexity[] = [];
    const funcMap = new Map<string, { cyclomatic: number; cognitive: number }>();

    for (const d of cyclomaticDetails) {
      const key = `${d.name}:${d.location.start.line}:${d.location.start.column}`;
      funcMap.set(key, { cyclomatic: d.complexity, cognitive: 0 });
    }
    for (const d of cognitiveDetails) {
      const key = `${d.name}:${d.location.start.line}:${d.location.start.column}`;
      const existing = funcMap.get(key);
      if (existing) {
        existing.cognitive = d.cognitiveComplexity;
      } else {
        funcMap.set(key, { cyclomatic: 0, cognitive: d.cognitiveComplexity });
      }
    }

    for (const [key, { cyclomatic, cognitive }] of funcMap) {
      const [rawName, lineStr, colStr] = key.split(':');
      const name = rawName ?? 'anonymous';
      const line = Number.parseInt(lineStr ?? '0', 10);
      const column = Number.parseInt(colStr ?? '0', 10);
      const detail = cyclomaticDetails.find(d => d.name === name && d.location.start.line === line && d.location.start.column === column)
        || cognitiveDetails.find(d => d.name === name && d.location.start.line === line && d.location.start.column === column);
      if (detail) {
        functions.push({
          name: detail.name,
          type: detail.type === 'class' || detail.type === 'block' ? 'function' : detail.type,
          cyclomatic,
          cognitive,
          location: detail.location,
          params: 0,
          isAsync: false,
          isGenerator: false,
          isExported: detail.isExported,
        });
        totalFunctions++;
        cyclomaticSum += cyclomatic;
        cognitiveSum += cognitive;
        maxCyclomatic = Math.max(maxCyclomatic, cyclomatic);
        maxCognitive = Math.max(maxCognitive, cognitive);
      }
    }

    const classes: ClassComplexity[] = [];

    const cyclomaticResult: ComplexityResult = {
      score: cyclomaticScore,
      threshold: effectiveThresholds.cyclomatic,
      exceeded: cyclomaticDetails.some(detail => detail.complexity > effectiveThresholds.cyclomatic),
      details: cyclomaticDetails,
    };

    const cognitiveResult: ComplexityResult = {
      score: cognitiveScore,
      threshold: effectiveThresholds.cognitive,
      exceeded: cognitiveDetails.some(detail => detail.cognitiveComplexity > effectiveThresholds.cognitive),
      details: cognitiveDetails,
    };

    if (cyclomaticResult.exceeded || cognitiveResult.exceeded) {
      filesExceedingThreshold++;
    }

    fileAnalyses.push({
      path: relPath,
      language: getLanguage(filePath),
      cyclomaticComplexity: cyclomaticResult,
      cognitiveComplexity: cognitiveResult,
      functions,
      classes,
    });
  }

  const graph = buildDependencyGraph(rootDir, entryPoints, extensions, ignorePatterns);
  const deadCode = findDeadCode(graph);
  const findings = collectFindings(fileAnalyses, graph, deadCode);

  const summary: ProjectSummary = {
    totalFiles: files.length,
    totalLines,
    totalFunctions,
    totalClasses,
    avgCyclomaticComplexity: totalFunctions > 0 ? cyclomaticSum / totalFunctions : 0,
    maxCyclomaticComplexity: maxCyclomatic,
    avgCognitiveComplexity: totalFunctions > 0 ? cognitiveSum / totalFunctions : 0,
    maxCognitiveComplexity: maxCognitive,
    circularDependencies: graph.circularDependencies.length,
    deadExports: deadCode.summary.unusedExports,
    unreachableFiles: deadCode.summary.unreachableFiles,
    filesExceedingThreshold,
    healthScore: calculateHealthScore(findings),
  };

  return {
    files: fileAnalyses,
    graph,
    deadCode,
    findings,
    summary,
    timestamp: new Date().toISOString(),
  };
}

function findSourceFiles(
  rootDir: string,
  extensions: string[],
  ignorePatterns: string[]
): string[] {
  const files: string[] = [];

  function walk(dir: string) {
    const entries = readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = resolve(dir, entry.name);
      const relPath = relative(rootDir, fullPath).replace(/\\/g, '/');

      if (ignorePatterns.some(pattern => matchesIgnorePattern(pattern, relPath, entry.name))) {
        continue;
      }

      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile()) {
        const ext = extname(entry.name);
        if (extensions.includes(ext)) {
          files.push(fullPath);
        }
      }
    }
  }

  walk(rootDir);
  return files;
}

function matchesIgnorePattern(pattern: string, relativePath: string, entryName: string): boolean {
  const normalizedPattern = pattern.replace(/\\/g, '/');
  if (!/[*?]/.test(normalizedPattern)) {
    return entryName === normalizedPattern || relativePath.split('/').includes(normalizedPattern);
  }
  const expression = new RegExp(`^${normalizedPattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`);
  return expression.test(entryName) || expression.test(relativePath);
}

function getLanguage(filePath: string): FileAnalysis['language'] {
  const ext = extname(filePath).toLowerCase();
  if (ext === '.ts') return 'typescript';
  if (ext === '.tsx') return 'tsx';
  if (ext === '.jsx') return 'jsx';
  return 'javascript';
}
