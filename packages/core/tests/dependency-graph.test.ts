import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { buildDependencyGraph } from '../src/graph/dependency-graph';
import { mkdirSync, writeFileSync, rmSync } from 'fs';
import { join } from 'path';

describe('Dependency Graph', () => {
  const testDir = join(process.cwd(), 'test-fixtures', 'dep-graph');

  beforeAll(() => {
    rmSync(testDir, { recursive: true, force: true });
    mkdirSync(testDir, { recursive: true });

    writeFileSync(join(testDir, 'a.js'), `import './b'; export const a = 1;`);
    writeFileSync(join(testDir, 'b.js'), `import './c'; export const b = 2;`);
    writeFileSync(join(testDir, 'c.js'), `export const c = 3;`);
  });

  afterAll(() => {
    rmSync(testDir, { recursive: true, force: true });
  });

  it('builds basic graph', () => {
    const graph = buildDependencyGraph(testDir);
    expect(graph.nodes.size).toBe(3);
    expect(graph.edges.get('a.js')?.has('b.js')).toBe(true);
    expect(graph.edges.get('b.js')?.has('c.js')).toBe(true);
    expect(graph.edges.get('c.js')?.size).toBe(0);
  });

  it('detects entry points', () => {
    const graph = buildDependencyGraph(testDir);
    expect(graph.entryPoints).toContain('a.js');
  });

  it('no circular deps in chain', () => {
    const graph = buildDependencyGraph(testDir);
    expect(graph.circularDependencies.length).toBe(0);
  });
});

describe('Circular Dependencies', () => {
  const testDir = join(process.cwd(), 'test-fixtures', 'circular');

  beforeAll(() => {
    rmSync(testDir, { recursive: true, force: true });
    mkdirSync(testDir, { recursive: true });

    writeFileSync(join(testDir, 'x.js'), `import './y'; export const x = 1;`);
    writeFileSync(join(testDir, 'y.js'), `import './x'; export const y = 2;`);
  });

  afterAll(() => {
    rmSync(testDir, { recursive: true, force: true });
  });

  it('detects circular dependency', () => {
    const graph = buildDependencyGraph(testDir);
    expect(graph.circularDependencies.length).toBe(1);
    const cycle = graph.circularDependencies[0];
    expect(cycle).toContain('x.js');
    expect(cycle).toContain('y.js');
    expect(cycle[0]).toBe(cycle[cycle.length - 1]);
  });
});

describe('Workspace package resolution', () => {
  const testDir = join(process.cwd(), 'test-fixtures', 'workspaces');

  beforeAll(() => {
    rmSync(testDir, { recursive: true, force: true });
    mkdirSync(join(testDir, 'packages', 'app', 'src'), { recursive: true });
    mkdirSync(join(testDir, 'packages', 'core', 'src'), { recursive: true });
    writeFileSync(join(testDir, 'package.json'), JSON.stringify({ workspaces: ['packages/*'] }));
    writeFileSync(join(testDir, 'packages', 'app', 'package.json'), JSON.stringify({ name: '@example/app' }));
    writeFileSync(join(testDir, 'packages', 'core', 'package.json'), JSON.stringify({ name: '@example/core' }));
    writeFileSync(join(testDir, 'packages', 'app', 'src', 'index.js'), "import { value } from '@example/core'; export const app = value;");
    writeFileSync(join(testDir, 'packages', 'app', 'src', 'barrel.js'), "export * from '@example/core';");
    writeFileSync(join(testDir, 'packages', 'core', 'src', 'index.ts'), 'export const value = 1;');
  });

  afterAll(() => {
    rmSync(testDir, { recursive: true, force: true });
  });

  it('connects bare workspace package imports to source entry points', () => {
    const graph = buildDependencyGraph(testDir);
    expect(graph.edges.get('packages/app/src/index.js')?.has('packages/core/src/index.ts')).toBe(true);
  });

  it('treats re-export declarations as dependency edges', () => {
    const graph = buildDependencyGraph(testDir);
    expect(graph.edges.get('packages/app/src/barrel.js')?.has('packages/core/src/index.ts')).toBe(true);
  });
});

describe('Automatic entry points and package exports', () => {
  const testDir = join(process.cwd(), 'test-fixtures', 'automatic-entries');

  beforeAll(() => {
    rmSync(testDir, { recursive: true, force: true });
    mkdirSync(join(testDir, 'tests'), { recursive: true });
    mkdirSync(join(testDir, 'examples'), { recursive: true });
    mkdirSync(join(testDir, 'benchmarks'), { recursive: true });
    mkdirSync(join(testDir, 'scripts'), { recursive: true });
    mkdirSync(join(testDir, '__tests__'), { recursive: true });
    mkdirSync(join(testDir, 'test'), { recursive: true });
    mkdirSync(join(testDir, 'nested-lib', 'src'), { recursive: true });
    writeFileSync(join(testDir, 'app.ts'), "import { feature } from 'nested-lib/feature'; export const app = feature;");
    for (const folder of ['test', 'tests', '__tests__', 'examples', 'benchmarks', 'scripts']) {
      writeFileSync(join(testDir, folder, 'entry.ts'), 'export const run = 1;');
    }
    writeFileSync(join(testDir, 'nested-lib', 'package.json'), JSON.stringify({
      name: 'nested-lib',
      exports: { '.': './dist/index.js', './*': './dist/*.js' },
    }));
    writeFileSync(join(testDir, 'nested-lib', 'src', 'index.ts'), 'export const index = 1;');
    writeFileSync(join(testDir, 'nested-lib', 'src', 'feature.ts'), 'export const feature = 1;');
  });

  afterAll(() => {
    rmSync(testDir, { recursive: true, force: true });
  });

  it('treats test, example, benchmark, and script folders as entry points', () => {
    const graph = buildDependencyGraph(testDir);
    for (const folder of ['test', 'tests', '__tests__', 'examples', 'benchmarks', 'scripts']) {
      expect(graph.entryPoints).toContain(`${folder}/entry.ts`);
    }
  });

  it('maps nested package exports patterns from built files to src files', () => {
    const graph = buildDependencyGraph(testDir);
    expect(graph.entryPoints).toContain('nested-lib/src/index.ts');
    expect(graph.entryPoints).toContain('nested-lib/src/feature.ts');
    expect(graph.edges.get('app.ts')?.has('nested-lib/src/feature.ts')).toBe(true);
  });
});
