// Dependency Graph Builder using Babel
// Builds import/export graph, detects circular dependencies

import type { Node } from '@babel/types';
import { parse } from '@babel/parser';
import traverse from '@babel/traverse';
import { resolve, relative, dirname, extname, join } from 'path';
import { readFileSync, existsSync, readdirSync, statSync } from 'fs';
import type { DependencyGraph, DependencyNode, ExportInfo, Location } from '@codegate/types';

interface ModuleInfo {
  path: string;
  imports: ImportInfo[];
  exports: ExportInfo[];
  errors: string[];
}

interface ImportInfo {
  source: string;
  specifiers: ImportSpecifier[];
  location: Location;
  isTypeOnly: boolean;
}

interface ImportSpecifier {
  type: 'default' | 'named' | 'namespace' | 'side-effect';
  localName: string;
  importedName?: string;
  isType: boolean;
}

function getModuleName(node: { type: string; name?: string; value?: string }): string {
  if (node.type === 'Identifier') return node.name ?? 'default';
  if (node.type === 'StringLiteral') return node.value ?? 'default';
  return 'default';
}

export function buildDependencyGraph(
  rootDir: string,
  entryPoints: string[] = [],
  extensions: string[] = ['.js', '.ts', '.jsx', '.tsx', '.mjs', '.cjs'],
  ignorePatterns: string[] = ['node_modules', 'dist', 'build', '.git', 'coverage', '.next', 'out']
): DependencyGraph {
  const nodes = new Map<string, DependencyNode>();
  const edges = new Map<string, Set<string>>();
  const visited = new Set<string>();
  const fileCache = new Map<string, ModuleInfo>();
  const packageManifests: string[] = [];
  const workspacePackages = getWorkspacePackages(rootDir);

  function findSourceFiles(dir: string): string[] {
    const files: string[] = [];
    const entries = readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const fullPath = resolve(dir, entry.name);
      const relativePath = relative(rootDir, fullPath).replace(/\\/g, '/');
      if (ignorePatterns.some(pattern => matchesIgnorePattern(pattern, relativePath, entry.name))) continue;
      if (entry.isDirectory()) {
        if (!entry.name.startsWith('.') && entry.name !== 'node_modules' && entry.name !== 'dist' && entry.name !== 'build') {
          files.push(...findSourceFiles(fullPath));
        }
      } else if (entry.isFile()) {
        if (entry.name === 'package.json') packageManifests.push(fullPath);
        const ext = extname(entry.name);
        if (extensions.includes(ext)) {
          files.push(fullPath);
        }
      }
    }
    return files;
  }

  const allFiles = findSourceFiles(rootDir);
  for (const manifestPath of packageManifests) {
    try {
      const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as { name?: unknown };
      if (typeof manifest.name === 'string') {
        workspacePackages.set(manifest.name, relative(rootDir, dirname(manifestPath)).replace(/\\/g, '/') || '.');
      }
    } catch {
      // A malformed nested manifest should not stop analysis of the rest of the project.
    }
  }

  for (const filePath of allFiles) {
    const relPath = relative(rootDir, filePath).replace(/\\/g, '/');
    if (visited.has(relPath)) continue;
    visited.add(relPath);

    try {
      const code = readFileSync(filePath, 'utf-8');
      const info = parseModule(code, relPath);
      fileCache.set(relPath, info);

      const node: DependencyNode = {
        path: relPath,
        imports: info.imports.map(i => i.source),
        exports: info.exports,
        isEntry: entryPoints.length === 0 || entryPoints.some(ep => relPath.includes(ep) || ep.includes(relPath)),
        isExternal: false,
      };
      nodes.set(relPath, node);
      edges.set(relPath, new Set());
    } catch (err) {
      console.warn(`Failed to parse ${relPath}:`, err);
    }
  }

  for (const [filePath, info] of fileCache) {
    const targetSet = edges.get(filePath)!;
    const importTargets = new Set<string>();
    for (const imp of info.imports) {
      const resolved = resolveImport(filePath, imp.source, rootDir, extensions, workspacePackages);
      if (resolved && nodes.has(resolved)) {
        importTargets.add(resolved);
        targetSet.add(resolved);
      } else if (resolved) {
        importTargets.add(resolved);
        if (!nodes.has(resolved)) {
          nodes.set(resolved, {
            path: resolved,
            imports: [],
            exports: [],
            isEntry: false,
            isExternal: true,
          });
          edges.set(resolved, new Set());
        }
        targetSet.add(resolved);
      }
    }
    const sourceNode = nodes.get(filePath);
    if (sourceNode) sourceNode.imports = [...importTargets];
  }

  const circularDependencies = findCircularDependencies(nodes, edges);
  const automaticEntries = allFiles.filter(filePath => {
    const segments = relative(rootDir, filePath).replace(/\\/g, '/').split('/');
    return segments.some(segment => ['test', 'tests', '__tests__', 'examples', 'benchmarks', 'scripts'].includes(segment));
  }).map(filePath => relative(rootDir, filePath).replace(/\\/g, '/'));
  const sourceEntries = packageManifests.flatMap(manifestPath =>
    findPackageExportSources(manifestPath, rootDir, allFiles)
  );
  const normalizedExplicitEntries = entryPoints.map(entry =>
    relative(rootDir, resolve(rootDir, entry)).replace(/\\/g, '/')
  );
  const finalEntryPoints = [...new Set([...normalizedExplicitEntries, ...automaticEntries, ...sourceEntries])]
    .filter(entry => nodes.has(entry));
  if (finalEntryPoints.length === 0) finalEntryPoints.push(...findEntryPoints(nodes, edges));
  for (const [path, node] of nodes) node.isEntry = finalEntryPoints.includes(path);

  return {
    nodes,
    edges,
    circularDependencies,
    entryPoints: finalEntryPoints,
  };
}

function findPackageExportSources(manifestPath: string, rootDir: string, allFiles: string[]): string[] {
  try {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as { exports?: unknown };
    if (manifest.exports === undefined) return [];
    const packageRoot = dirname(manifestPath);
    const sourceFiles = allFiles.filter(filePath => {
      const relativePath = relative(packageRoot, filePath).replace(/\\/g, '/');
      return relativePath.startsWith('src/');
    });
    const targets: string[] = [];
    function collect(value: unknown): void {
      if (typeof value === 'string') targets.push(value);
      else if (Array.isArray(value)) value.forEach(collect);
      else if (value && typeof value === 'object') Object.values(value).forEach(collect);
    }
    collect(manifest.exports);

    const entries = new Set<string>();
    for (const rawTarget of targets) {
      if (!rawTarget.startsWith('./')) continue;
      let target = rawTarget.slice(2).replace(/\\/g, '/');
      target = target.replace(/^(?:dist|lib|build)\//, '').replace(/^src\//, '');
      const targetStem = target.replace(/\.(?:[cm]?js|jsx|tsx?)$/i, '');
      const pattern = targetStem.includes('*') || targetStem.includes('?')
        ? new RegExp(`^${targetStem.split('').map(char => char === '*' ? '.*' : char === '?' ? '.' : /[.+^${}()|[\\]\\]/.test(char) ? `\\${char}` : char).join('')}$`)
        : undefined;

      for (const sourceFile of sourceFiles) {
        const sourceRelative = relative(packageRoot, sourceFile).replace(/\\/g, '/');
        const sourceStem = sourceRelative.slice('src/'.length).replace(/\.(?:[cm]?js|jsx|tsx?)$/i, '');
        if ((pattern && pattern.test(sourceStem)) || (!pattern && sourceStem === targetStem)) {
          entries.add(relative(rootDir, sourceFile).replace(/\\/g, '/'));
        }
      }
    }
    return [...entries];
  } catch {
    return [];
  }
}

function matchesIgnorePattern(pattern: string, relativePath: string, entryName: string): boolean {
  const normalizedPattern = pattern.replace(/\\/g, '/');
  if (!/[*?]/.test(normalizedPattern)) {
    return entryName === normalizedPattern || relativePath.split('/').includes(normalizedPattern);
  }
  const expression = new RegExp(`^${normalizedPattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`);
  return expression.test(entryName) || expression.test(relativePath);
}

function parseModule(code: string, filePath: string): ModuleInfo {
  const imports: ImportInfo[] = [];
  const exports: ExportInfo[] = [];
  const errors: string[] = [];

  try {
    const ast = parse(code, {
      sourceType: 'module',
      plugins: ['typescript', 'jsx', 'decorators-legacy'],
      errorRecovery: true,
    });

    traverse(ast, {
      enter(path) {
        const node = path.node;

        if (node.type === 'ImportDeclaration') {
          const specifiers: ImportSpecifier[] = [];
          for (const spec of node.specifiers) {
            if (spec.type === 'ImportDefaultSpecifier') {
              specifiers.push({ type: 'default', localName: spec.local.name, isType: false });
            } else if (spec.type === 'ImportSpecifier') {
              specifiers.push({
                type: 'named',
                localName: spec.local.name,
                importedName: getModuleName(spec.imported),
                isType: spec.importKind === 'type',
              });
            } else if (spec.type === 'ImportNamespaceSpecifier') {
              specifiers.push({ type: 'namespace', localName: spec.local.name, isType: false });
            }
          }
          imports.push({
            source: node.source.value,
            specifiers,
            location: getLocation(node),
            isTypeOnly: node.importKind === 'type',
          });
        }

        if (node.type === 'ExportNamedDeclaration' && node.source) {
          imports.push({
            source: node.source.value,
            specifiers: [],
            location: getLocation(node),
            isTypeOnly: node.exportKind === 'type',
          });
        } else if (node.type === 'ExportAllDeclaration') {
          imports.push({
            source: node.source.value,
            specifiers: [],
            location: getLocation(node),
            isTypeOnly: node.exportKind === 'type',
          });
        }

        if (node.type === 'ExportNamedDeclaration') {
          if (node.declaration) {
            handleDeclaration(node.declaration, exports, node);
          } else if (node.source && node.specifiers.length > 0) {
            for (const spec of node.specifiers) {
              exports.push({
                name: getModuleName(spec.exported),
                type: 'reexport',
                isType: node.exportKind === 'type' || ('exportKind' in spec && spec.exportKind === 'type'),
              });
            }
          } else if (node.specifiers.length > 0) {
            for (const spec of node.specifiers) {
              exports.push({
                name: getModuleName(spec.exported),
                type: 'named',
                isType: node.exportKind === 'type' || ('exportKind' in spec && spec.exportKind === 'type'),
              });
            }
          }
        } else if (node.type === 'ExportDefaultDeclaration') {
          if (node.declaration) {
            if (node.declaration.type === 'FunctionDeclaration' && node.declaration.id) {
              exports.push({ name: 'default', type: 'default', isType: false });
            } else if (node.declaration.type === 'ClassDeclaration' && node.declaration.id) {
              exports.push({ name: 'default', type: 'default', isType: false });
            } else {
              exports.push({ name: 'default', type: 'default', isType: false });
            }
          }
        } else if (node.type === 'ExportAllDeclaration') {
          exports.push({ name: '*', type: 'namespace', isType: false });
        }
      },
    });
  } catch (err) {
    errors.push(String(err));
  }

  return { path: filePath, imports, exports, errors };
}

function handleDeclaration(node: Node, exports: ExportInfo[], parent: Node): void {
  if (node.type === 'VariableDeclaration') {
    for (const decl of node.declarations) {
      if (decl.id.type === 'Identifier') {
        exports.push({ name: decl.id.name, type: 'named', isType: false });
      }
    }
  } else if (node.type === 'FunctionDeclaration' && node.id) {
    exports.push({ name: node.id.name, type: 'named', isType: false });
  } else if (node.type === 'ClassDeclaration' && node.id) {
    exports.push({ name: node.id.name, type: 'named', isType: false });
  } else if (node.type === 'TSEnumDeclaration') {
    exports.push({ name: node.id.name, type: 'named', isType: true });
  } else if (node.type === 'TSInterfaceDeclaration') {
    exports.push({ name: node.id.name, type: 'named', isType: true });
  } else if (node.type === 'TSTypeAliasDeclaration') {
    exports.push({ name: node.id.name, type: 'named', isType: true });
  }
}

function getLocation(node: Node): Location {
  if (!node.loc) {
    return { start: { line: 0, column: 0 }, end: { line: 0, column: 0 } };
  }
  return {
    start: { line: node.loc.start.line, column: node.loc.start.column },
    end: { line: node.loc.end.line, column: node.loc.end.column },
  };
}

function resolveImport(
  fromFile: string,
  importPath: string,
  rootDir: string,
  extensions: string[],
  workspacePackages: Map<string, string>
): string | null {
  if (!importPath.startsWith('.') && !importPath.startsWith('/')) {
    const workspace = [...workspacePackages.entries()]
      .sort(([a], [b]) => b.length - a.length)
      .find(([name]) => importPath === name || importPath.startsWith(`${name}/`));
    if (!workspace) return importPath;
    const [packageName, packagePath] = workspace;
    const subpath = importPath === packageName ? 'index' : importPath.slice(packageName.length + 1);
    return resolveSourcePath(resolve(rootDir, packagePath, 'src', subpath), rootDir, extensions);
  }

  const fromDir = dirname(resolve(rootDir, fromFile));
  const resolved = resolve(fromDir, importPath);
  return resolveSourcePath(resolved, rootDir, extensions);
}

function resolveSourcePath(resolved: string, rootDir: string, extensions: string[]): string | null {
  if (existsSync(resolved)) {
    if (statSync(resolved).isDirectory()) {
      for (const ext of extensions) {
        const indexPath = resolve(resolved, `index${ext}`);
        if (existsSync(indexPath)) {
          return relative(rootDir, indexPath).replace(/\\/g, '/');
        }
      }
    }
    return relative(rootDir, resolved).replace(/\\/g, '/');
  }

  for (const ext of extensions) {
    const withExt = resolved + ext;
    if (existsSync(withExt)) {
      return relative(rootDir, withExt).replace(/\\/g, '/');
    }
  }

  const originalExtension = extname(resolved);
  if (originalExtension) {
    const withoutExtension = resolved.slice(0, -originalExtension.length);
    for (const ext of extensions) {
      const withSourceExtension = withoutExtension + ext;
      if (existsSync(withSourceExtension)) {
        return relative(rootDir, withSourceExtension).replace(/\\/g, '/');
      }
    }
  }

  for (const ext of extensions) {
    const indexPath = resolve(resolved, `index${ext}`);
    if (existsSync(indexPath)) {
      return relative(rootDir, indexPath).replace(/\\/g, '/');
    }
  }

  return null;
}

function getWorkspacePackages(rootDir: string): Map<string, string> {
  const manifestPath = resolve(rootDir, 'package.json');
  if (!existsSync(manifestPath)) return new Map();

  try {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as {
      workspaces?: string[] | { packages?: string[] };
    };
    const patterns = Array.isArray(manifest.workspaces) ? manifest.workspaces : manifest.workspaces?.packages ?? [];
    const packages = new Map<string, string>();
    for (const pattern of patterns) {
      if (pattern === '.') {
        const name = JSON.parse(readFileSync(manifestPath, 'utf8')).name;
        if (typeof name === 'string') packages.set(name, '.');
        continue;
      }
      const normalized = pattern.replace(/\\/g, '/');
      const wildcardIndex = normalized.indexOf('*');
      const base = wildcardIndex < 0 ? normalized : normalized.slice(0, normalized.lastIndexOf('/', wildcardIndex));
      const parentPath = resolve(rootDir, base || '.');
      if (!existsSync(parentPath) || !statSync(parentPath).isDirectory()) continue;
      const candidates = wildcardIndex < 0
        ? [parentPath]
        : readdirSync(parentPath, { withFileTypes: true })
          .filter(entry => entry.isDirectory())
          .map(entry => join(parentPath, entry.name));
      for (const candidate of candidates) {
        const childManifest = resolve(candidate, 'package.json');
        if (!existsSync(childManifest)) continue;
        const childPackage = JSON.parse(readFileSync(childManifest, 'utf8')) as { name?: unknown };
        if (typeof childPackage.name === 'string') {
          packages.set(childPackage.name, relative(rootDir, candidate).replace(/\\/g, '/'));
        }
      }
    }
    return packages;
  } catch {
    return new Map();
  }
}

function findCircularDependencies(
  nodes: Map<string, DependencyNode>,
  edges: Map<string, Set<string>>
): string[][] {
  const visited = new Set<string>();
  const recStack = new Set<string>();
  const path: string[] = [];
  const cycles: string[][] = [];

  function dfs(node: string) {
    visited.add(node);
    recStack.add(node);
    path.push(node);

    const neighbors = edges.get(node) || new Set();
    for (const neighbor of neighbors) {
      if (!nodes.has(neighbor)) continue;
      if (!visited.has(neighbor)) {
        dfs(neighbor);
      } else if (recStack.has(neighbor)) {
        const cycleStart = path.indexOf(neighbor);
        const cycle = [...path.slice(cycleStart), neighbor];
        const minIdx = cycle.slice(0, -1).reduce((min, val, i) => val < (cycle[min] ?? '') ? i : min, 0);
        const pivot = cycle[minIdx] ?? '';
        const normalized: string[] = [...cycle.slice(minIdx, -1), ...cycle.slice(0, minIdx), pivot];
        const cycleKey = normalized.join('->');
        if (!cycles.some(c => c.join('->') === cycleKey)) {
          cycles.push(normalized);
        }
      }
    }

    recStack.delete(node);
    path.pop();
  }

  for (const node of nodes.keys()) {
    if (!visited.has(node) && !nodes.get(node)?.isExternal) {
      dfs(node);
    }
  }

  return cycles;
}

function findEntryPoints(
  nodes: Map<string, DependencyNode>,
  edges: Map<string, Set<string>>
): string[] {
  const imported = new Set<string>();
  for (const targets of edges.values()) {
    for (const target of targets) {
      if (nodes.has(target) && !nodes.get(target)?.isExternal) {
        imported.add(target);
      }
    }
  }

  const entries: string[] = [];
  for (const [path, node] of nodes) {
    if (!node.isExternal && !imported.has(path)) {
      entries.push(path);
    }
  }

  if (entries.length === 0) {
    for (const path of nodes.keys()) {
      const name = path.split('/').pop() || '';
      if (['index', 'main', 'app', 'entry', 'server', 'cli'].some(e => name.startsWith(e))) {
        entries.push(path);
      }
    }
  }

  return entries;
}
