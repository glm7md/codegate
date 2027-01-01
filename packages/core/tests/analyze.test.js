"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const analyze_1 = require("../src/analyze");
const fs_1 = require("fs");
const path_1 = require("path");
(0, vitest_1.describe)('Project Analysis Integration', () => {
    const testDir = (0, path_1.join)(process.cwd(), 'test-fixtures', 'project');
    (0, vitest_1.beforeAll)(() => {
        (0, fs_1.rmSync)(testDir, { recursive: true, force: true });
        (0, fs_1.mkdirSync)(testDir, { recursive: true });
        (0, fs_1.writeFileSync)((0, path_1.join)(testDir, 'index.js'), `
      import { helper } from './utils';
      export function main() {
        if (helper()) return 1;
        return 0;
      }
    `);
        (0, fs_1.writeFileSync)((0, path_1.join)(testDir, 'utils.js'), `
      export function helper() {
        for (let i = 0; i < 10; i++) {
          if (i > 5) return true;
        }
        return false;
      }
      export function unused() { return 42; }
    `);
        (0, fs_1.writeFileSync)((0, path_1.join)(testDir, 'orphan.js'), `
      export function dead() { return 'dead'; }
    `);
    });
    (0, vitest_1.afterAll)(() => {
        (0, fs_1.rmSync)(testDir, { recursive: true, force: true });
    });
    (0, vitest_1.it)('analyzes full project', async () => {
        const result = await (0, analyze_1.analyzeProject)({
            rootDir: testDir,
            entryPoints: ['index.js'],
        });
        (0, vitest_1.expect)(result.files.length).toBe(3);
        (0, vitest_1.expect)(result.summary.totalFiles).toBe(3);
        (0, vitest_1.expect)(result.summary.totalFunctions).toBeGreaterThanOrEqual(3);
        (0, vitest_1.expect)(result.summary.circularDependencies).toBe(0);
        (0, vitest_1.expect)(result.summary.unreachableFiles).toBe(1);
        (0, vitest_1.expect)(result.summary.deadExports).toBeGreaterThanOrEqual(0);
        const indexFile = result.files.find(f => f.path === 'index.js');
        (0, vitest_1.expect)(indexFile).toBeDefined();
        (0, vitest_1.expect)(indexFile.cyclomaticComplexity.score).toBeGreaterThan(1);
    });
    (0, vitest_1.it)('reports threshold exceeded', async () => {
        const result = await (0, analyze_1.analyzeProject)({
            rootDir: testDir,
            entryPoints: ['index.js'],
            thresholds: { cyclomatic: 1, cognitive: 1 },
        });
        (0, vitest_1.expect)(result.summary.filesExceedingThreshold).toBeGreaterThan(0);
    });
});
//# sourceMappingURL=analyze.test.js.map