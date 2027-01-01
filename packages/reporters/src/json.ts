import type { ProjectAnalysis } from '@codegate/core';

export function generateJsonReport(analysis: ProjectAnalysis, includeDetails = true): string {
  const report = {
    summary: analysis.summary,
    timestamp: analysis.timestamp,
    ...(includeDetails && {
      files: analysis.files.map(f => ({
        path: f.path,
        language: f.language,
        cyclomatic: {
          score: f.cyclomaticComplexity.score,
          threshold: f.cyclomaticComplexity.threshold,
          exceeded: f.cyclomaticComplexity.exceeded,
          functions: f.cyclomaticComplexity.details.map(d => ({
            name: d.name,
            type: d.type,
            complexity: d.complexity,
            location: d.location,
          })),
        },
        cognitive: {
          score: f.cognitiveComplexity.score,
          threshold: f.cognitiveComplexity.threshold,
          exceeded: f.cognitiveComplexity.exceeded,
          functions: f.cognitiveComplexity.details.map(d => ({
            name: d.name,
            type: d.type,
            complexity: d.cognitiveComplexity,
            location: d.location,
          })),
        },
      })),
      graph: {
        circularDependencies: analysis.graph.circularDependencies,
        entryPoints: analysis.graph.entryPoints,
        nodeCount: analysis.graph.nodes.size,
        edgeCount: Array.from(analysis.graph.edges.values()).reduce((sum, s) => sum + s.size, 0),
      },
      deadCode: {
        unusedExports: analysis.deadCode.unusedExports,
        unreachableFiles: analysis.deadCode.unreachableFiles,
      },
    }),
  };

  return JSON.stringify(report, null, 2);
}