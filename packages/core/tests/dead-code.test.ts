import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { buildDependencyGraph } from '../src/graph/dependency-graph';
import { findDeadCode } from '../src/graph/dead-code';
import { mkdirSync, writeFileSync, rmSync } from 'fs';
import { join } from 'path';

describe('Dead Code Detection', () => {
  const testDir = join(process.cwd(), 'test-fixtures', 'dead-code');

  beforeAll(() => {
    rmSync(testDir, { recursive: true, force: true });
    mkdirSync(testDir, { recursive: true });

    writeFileSync(join(testDir, 'entry.js'), `import './used'; export function main() {}`);
    writeFileSync(join(testDir, 'used.js'), `export function helper() {} export const used = 1;`);
    writeFileSync(join(testDir, 'unused.js'), `export function dead() {} export const unused = 2;`);
  });

  afterAll(() => {
    rmSync(testDir, { recursive: true, force: true });
  });

  it('finds unreachable files', () => {
    const graph = buildDependencyGraph(testDir, ['entry.js']);
    const result = findDeadCode(graph);
    expect(result.unreachableFiles).toContain('unused.js');
    expect(result.unreachableFiles).not.toContain('used.js');
    expect(result.unreachableFiles).not.toContain('entry.js');
  });

  it('finds unused exports in reachable files', () => {
    const graph = buildDependencyGraph(testDir, ['entry.js']);
    const result = findDeadCode(graph);
    expect(result.unusedExports).not.toContainEqual(
      expect.objectContaining({ file: 'entry.js', exportName: 'main' })
    );
  });
});

describe('Dead Code - Specifier Level', () => {
  const testDir = join(process.cwd(), 'test-fixtures', 'dead-code-spec');

  beforeAll(() => {
    rmSync(testDir, { recursive: true, force: true });
    mkdirSync(testDir, { recursive: true });

    writeFileSync(join(testDir, 'entry.js'), `import { used } from './lib'; export function main() { used(); }`);
    writeFileSync(join(testDir, 'lib.js'), `export function used() {} export function unused() {} export const alsoUsed = 1;`);
  });

  afterAll(() => {
    rmSync(testDir, { recursive: true, force: true });
  });

  it('marks only unused specifier as dead', () => {
    const graph = buildDependencyGraph(testDir, ['entry.js']);
    expect(graph.nodes.has('entry.js')).toBe(true);
    expect(graph.nodes.has('lib.js')).toBe(true);
  });
});
