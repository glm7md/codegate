import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { analyzeProject } from '../src/analyze';
import { mkdirSync, writeFileSync, rmSync } from 'fs';
import { join } from 'path';

describe('Project Analysis Integration', () => {
  const testDir = join(process.cwd(), 'test-fixtures', 'project');

  beforeAll(() => {
    rmSync(testDir, { recursive: true, force: true });
    mkdirSync(testDir, { recursive: true });

    writeFileSync(join(testDir, 'index.js'), `
      import { helper } from './utils';
      export function main() {
        if (helper()) return 1;
        return 0;
      }
    `);
    writeFileSync(join(testDir, 'utils.js'), `
      export function helper() {
        for (let i = 0; i < 10; i++) {
          if (i > 5) return true;
        }
        return false;
      }
      export function unused() { return 42; }
    `);
    writeFileSync(join(testDir, 'orphan.js'), `
      export function dead() { return 'dead'; }
    `);
    writeFileSync(join(testDir, 'ignored.test.js'), 'export function testHelper() { return true; }');
  });

  afterAll(() => {
    rmSync(testDir, { recursive: true, force: true });
  });

  it('analyzes full project', async () => {
    const result = await analyzeProject({
      rootDir: testDir,
      entryPoints: ['index.js'],
    });

    expect(result.files.length).toBe(4);
    expect(result.summary.totalFiles).toBe(4);
    expect(result.summary.totalFunctions).toBeGreaterThanOrEqual(3);
    expect(result.summary.circularDependencies).toBe(0);
    expect(result.summary.unreachableFiles).toBe(2);
    expect(result.summary.deadExports).toBeGreaterThanOrEqual(0);
    expect(result.summary.healthScore).toBe(100);

    const indexFile = result.files.find(f => f.path === 'index.js');
    expect(indexFile).toBeDefined();
    expect(indexFile!.cyclomaticComplexity.score).toBeGreaterThan(1);
  });

  it('reports threshold exceeded', async () => {
    const result = await analyzeProject({
      rootDir: testDir,
      entryPoints: ['index.js'],
      thresholds: { cyclomatic: 1, cognitive: 1 },
    });

    expect(result.summary.filesExceedingThreshold).toBeGreaterThan(0);
  });

  it('applies complexity thresholds per function instead of summing small functions', async () => {
    const filePath = join(testDir, 'many-small-functions.js');
    writeFileSync(filePath, 'export function one() { return 1; }\nexport function two() { return 2; }');
    try {
      const result = await analyzeProject({
        rootDir: testDir,
        entryPoints: ['many-small-functions.js'],
        thresholds: { cyclomatic: 1, cognitive: 15 },
      });
      const file = result.files.find(candidate => candidate.path === 'many-small-functions.js');
      expect(file?.cyclomaticComplexity.score).toBe(1);
      expect(file?.cyclomaticComplexity.exceeded).toBe(false);
    } finally {
      rmSync(filePath, { force: true });
    }
  });

  it('applies wildcard ignore patterns to analysis and dependency graph traversal', async () => {
    const result = await analyzeProject({
      rootDir: testDir,
      entryPoints: ['index.js'],
      ignorePatterns: ['*.test.*'],
    });

    expect(result.files.map(file => file.path)).not.toContain('ignored.test.js');
    expect(result.graph.nodes.has('ignored.test.js')).toBe(false);
  });
});
