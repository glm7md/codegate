// Dead Code Detection via Reachability Analysis
// From entry points, traverse the graph. Unreached exports = dead code.

import type { DependencyGraph, DeadCodeResult, UnusedExport, DependencyNode, ExportInfo } from '@codegate/types';

export function findDeadCode(graph: DependencyGraph): DeadCodeResult {
  const { nodes, edges, entryPoints } = graph;

  const reachable = new Set<string>();
  const queue = [...entryPoints];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (reachable.has(current)) continue;
    reachable.add(current);

    const neighbors = edges.get(current);
    if (neighbors) {
      for (const neighbor of neighbors) {
        if (nodes.has(neighbor) && !nodes.get(neighbor)?.isExternal) {
          queue.push(neighbor);
        }
      }
    }
  }

  const unreachableFiles: string[] = [];
  for (const [path, node] of nodes) {
    if (!node.isExternal && !reachable.has(path)) {
      unreachableFiles.push(path);
    }
  }

  const unusedExports: UnusedExport[] = [];

  const exportUsage = new Map<string, Set<string>>();

  for (const [importerPath, node] of nodes) {
    if (node.isExternal) continue;
    const importerNode = nodes.get(importerPath);
    if (!importerNode) continue;

    for (const importSource of importerNode.imports) {
      if (nodes.has(importSource) && !nodes.get(importSource)?.isExternal) {
        const targetNode = nodes.get(importSource)!;
        for (const exp of targetNode.exports) {
          const key = `${importSource}:${exp.name}`;
          if (!exportUsage.has(key)) exportUsage.set(key, new Set());
          exportUsage.get(key)!.add(importerPath);
        }
      }
    }
  }

  for (const filePath of reachable) {
    const node = nodes.get(filePath);
    if (!node || node.isExternal) continue;

    for (const exp of node.exports) {
      const key = `${filePath}:${exp.name}`;
      const users = exportUsage.get(key);

      const isPublicEntryExport = entryPoints.includes(filePath);
      const isTypeOnly = exp.isType;

      if (!users || users.size === 0) {
        if (!isPublicEntryExport && !isTypeOnly) {
          unusedExports.push({
            file: filePath,
            exportName: exp.name,
            type: exp.type === 'reexport' ? 'named' : exp.type,
            isTypeOnly: exp.isType,
            location: { start: { line: 0, column: 0 }, end: { line: 0, column: 0 } },
          });
        }
      }
    }
  }

  return {
    unusedExports,
    unreachableFiles,
    summary: {
      totalExports: Array.from(nodes.values()).reduce((sum, n) => sum + n.exports.length, 0),
      unusedExports: unusedExports.length,
      unreachableFiles: unreachableFiles.length,
    },
  };
}

export function findDeadCodeSpecifierLevel(
  graph: DependencyGraph,
  importDetails: Map<string, Map<string, string[]>>
): DeadCodeResult {
  const { nodes, edges, entryPoints } = graph;
  const reachable = new Set<string>();
  const queue = [...entryPoints];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (reachable.has(current)) continue;
    reachable.add(current);

    const neighbors = edges.get(current);
    if (neighbors) {
      for (const neighbor of neighbors) {
        if (nodes.has(neighbor) && !nodes.get(neighbor)?.isExternal) {
          queue.push(neighbor);
        }
      }
    }
  }

  const unusedExports: UnusedExport[] = [];
  const unreachableFiles: string[] = [];

  for (const [path, node] of nodes) {
    if (!node.isExternal && !reachable.has(path)) {
      unreachableFiles.push(path);
    }
  }

  const exportUsed = new Map<string, boolean>();

  for (const [filePath, node] of nodes) {
    if (node.isExternal) continue;
    for (const exp of node.exports) {
      exportUsed.set(`${filePath}:${exp.name}`, false);
    }
  }

  for (const [importerPath, importsMap] of importDetails) {
    if (!reachable.has(importerPath)) continue;
    for (const [sourcePath, importedNames] of importsMap) {
      if (!nodes.has(sourcePath) || nodes.get(sourcePath)?.isExternal) continue;
      for (const importedName of importedNames) {
        if (importedName === '*') {
          const sourceNode = nodes.get(sourcePath)!;
          for (const exp of sourceNode.exports) {
            if (exp.type === 'named' || exp.type === 'default') {
              exportUsed.set(`${sourcePath}:${exp.name}`, true);
            }
          }
        } else if (importedName === 'default') {
          exportUsed.set(`${sourcePath}:default`, true);
        } else {
          exportUsed.set(`${sourcePath}:${importedName}`, true);
        }
      }
    }
  }

  for (const entryPath of entryPoints) {
    const node = nodes.get(entryPath);
    if (node) {
      for (const exp of node.exports) {
      for (const exp of node.exports) exportUsed.set(`${entryPath}:${exp.name}`, true);
      }
    }
  }

  for (const [filePath, node] of nodes) {
    if (node.isExternal || !reachable.has(filePath)) continue;
    for (const exp of node.exports) {
      const key = `${filePath}:${exp.name}`;
      if (!exportUsed.get(key) && !exp.isType) {
        unusedExports.push({
          file: filePath,
          exportName: exp.name,
          type: exp.type === 'reexport' ? 'named' : exp.type,
          isTypeOnly: exp.isType,
          location: { start: { line: 0, column: 0 }, end: { line: 0, column: 0 } },
        });
      }
    }
  }

  return {
    unusedExports,
    unreachableFiles,
    summary: {
      totalExports: Array.from(nodes.values()).reduce((sum, n) => sum + n.exports.length, 0),
      unusedExports: unusedExports.length,
      unreachableFiles: unreachableFiles.length,
    },
  };
}
