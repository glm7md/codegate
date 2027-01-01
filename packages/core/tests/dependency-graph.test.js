"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const dependency_graph_1 = require("../src/graph/dependency-graph");
const fs_1 = require("fs");
const path_1 = require("path");
(0, vitest_1.describe)('Dependency Graph', () => {
    const testDir = (0, path_1.join)(process.cwd(), 'test-fixtures', 'dep-graph');
    (0, vitest_1.beforeAll)(() => {
        (0, fs_1.rmSync)(testDir, { recursive: true, force: true });
        (0, fs_1.mkdirSync)(testDir, { recursive: true });
        (0, fs_1.writeFileSync)((0, path_1.join)(testDir, 'a.js'), `import './b'; export const a = 1;`);
        (0, fs_1.writeFileSync)((0, path_1.join)(testDir, 'b.js'), `import './c'; export const b = 2;`);
        (0, fs_1.writeFileSync)((0, path_1.join)(testDir, 'c.js'), `export const c = 3;`);
    });
    (0, vitest_1.afterAll)(() => {
        (0, fs_1.rmSync)(testDir, { recursive: true, force: true });
    });
    (0, vitest_1.it)('builds basic graph', () => {
        const graph = (0, dependency_graph_1.buildDependencyGraph)(testDir);
        (0, vitest_1.expect)(graph.nodes.size).toBe(3);
        (0, vitest_1.expect)(graph.edges.get('a.js')?.has('b.js')).toBe(true);
        (0, vitest_1.expect)(graph.edges.get('b.js')?.has('c.js')).toBe(true);
        (0, vitest_1.expect)(graph.edges.get('c.js')?.size).toBe(0);
    });
    (0, vitest_1.it)('detects entry points', () => {
        const graph = (0, dependency_graph_1.buildDependencyGraph)(testDir);
        (0, vitest_1.expect)(graph.entryPoints).toContain('a.js');
    });
    (0, vitest_1.it)('no circular deps in chain', () => {
        const graph = (0, dependency_graph_1.buildDependencyGraph)(testDir);
        (0, vitest_1.expect)(graph.circularDependencies.length).toBe(0);
    });
});
(0, vitest_1.describe)('Circular Dependencies', () => {
    const testDir = (0, path_1.join)(process.cwd(), 'test-fixtures', 'circular');
    (0, vitest_1.beforeAll)(() => {
        (0, fs_1.rmSync)(testDir, { recursive: true, force: true });
        (0, fs_1.mkdirSync)(testDir, { recursive: true });
        (0, fs_1.writeFileSync)((0, path_1.join)(testDir, 'x.js'), `import './y'; export const x = 1;`);
        (0, fs_1.writeFileSync)((0, path_1.join)(testDir, 'y.js'), `import './x'; export const y = 2;`);
    });
    (0, vitest_1.afterAll)(() => {
        (0, fs_1.rmSync)(testDir, { recursive: true, force: true });
    });
    (0, vitest_1.it)('detects circular dependency', () => {
        const graph = (0, dependency_graph_1.buildDependencyGraph)(testDir);
        (0, vitest_1.expect)(graph.circularDependencies.length).toBe(1);
        const cycle = graph.circularDependencies[0];
        (0, vitest_1.expect)(cycle).toContain('x.js');
        (0, vitest_1.expect)(cycle).toContain('y.js');
        (0, vitest_1.expect)(cycle[0]).toBe(cycle[cycle.length - 1]);
    });
});
//# sourceMappingURL=dependency-graph.test.js.map