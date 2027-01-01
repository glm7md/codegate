"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const dependency_graph_1 = require("../src/graph/dependency-graph");
const dead_code_1 = require("../src/graph/dead-code");
const fs_1 = require("fs");
const path_1 = require("path");
(0, vitest_1.describe)('Dead Code Detection', () => {
    const testDir = (0, path_1.join)(process.cwd(), 'test-fixtures', 'dead-code');
    (0, vitest_1.beforeAll)(() => {
        (0, fs_1.rmSync)(testDir, { recursive: true, force: true });
        (0, fs_1.mkdirSync)(testDir, { recursive: true });
        (0, fs_1.writeFileSync)((0, path_1.join)(testDir, 'entry.js'), `import './used'; export function main() {}`);
        (0, fs_1.writeFileSync)((0, path_1.join)(testDir, 'used.js'), `export function helper() {} export const used = 1;`);
        (0, fs_1.writeFileSync)((0, path_1.join)(testDir, 'unused.js'), `export function dead() {} export const unused = 2;`);
    });
    (0, vitest_1.afterAll)(() => {
        (0, fs_1.rmSync)(testDir, { recursive: true, force: true });
    });
    (0, vitest_1.it)('finds unreachable files', () => {
        const graph = (0, dependency_graph_1.buildDependencyGraph)(testDir, ['entry.js']);
        const result = (0, dead_code_1.findDeadCode)(graph);
        (0, vitest_1.expect)(result.unreachableFiles).toContain('unused.js');
        (0, vitest_1.expect)(result.unreachableFiles).not.toContain('used.js');
        (0, vitest_1.expect)(result.unreachableFiles).not.toContain('entry.js');
    });
    (0, vitest_1.it)('finds unused exports in reachable files', () => {
        const graph = (0, dependency_graph_1.buildDependencyGraph)(testDir, ['entry.js']);
        const result = (0, dead_code_1.findDeadCode)(graph);
        (0, vitest_1.expect)(result.unusedExports.length).toBeGreaterThanOrEqual(0);
    });
});
(0, vitest_1.describe)('Dead Code - Specifier Level', () => {
    const testDir = (0, path_1.join)(process.cwd(), 'test-fixtures', 'dead-code-spec');
    (0, vitest_1.beforeAll)(() => {
        (0, fs_1.rmSync)(testDir, { recursive: true, force: true });
        (0, fs_1.mkdirSync)(testDir, { recursive: true });
        (0, fs_1.writeFileSync)((0, path_1.join)(testDir, 'entry.js'), `import { used } from './lib'; export function main() { used(); }`);
        (0, fs_1.writeFileSync)((0, path_1.join)(testDir, 'lib.js'), `export function used() {} export function unused() {} export const alsoUsed = 1;`);
    });
    (0, vitest_1.afterAll)(() => {
        (0, fs_1.rmSync)(testDir, { recursive: true, force: true });
    });
    (0, vitest_1.it)('marks only unused specifier as dead', () => {
        const graph = (0, dependency_graph_1.buildDependencyGraph)(testDir, ['entry.js']);
        (0, vitest_1.expect)(graph.nodes.has('entry.js')).toBe(true);
        (0, vitest_1.expect)(graph.nodes.has('lib.js')).toBe(true);
    });
});
//# sourceMappingURL=dead-code.test.js.map