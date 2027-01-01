"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const cognitive_1 = require("../src/complexity/cognitive");
(0, vitest_1.describe)('Cognitive Complexity', () => {
    (0, vitest_1.it)('simple function = 0', () => {
        const code = `function foo() { return 1; }`;
        (0, vitest_1.expect)((0, cognitive_1.calculateFileCognitiveComplexity)(code)).toBe(0);
    });
    (0, vitest_1.it)('if statement adds 1', () => {
        const code = `function foo(x) { if (x) return 1; return 0; }`;
        (0, vitest_1.expect)((0, cognitive_1.calculateFileCognitiveComplexity)(code)).toBe(1);
    });
    (0, vitest_1.it)('nested if adds nesting penalty', () => {
        const code = `function foo(x, y) { if (x) { if (y) return 1; } return 0; }`;
        (0, vitest_1.expect)((0, cognitive_1.calculateFileCognitiveComplexity)(code)).toBe(3);
    });
    (0, vitest_1.it)('loops add nesting', () => {
        const code = `function foo(arr) { for (const x of arr) { if (x) return x; } }`;
        (0, vitest_1.expect)((0, cognitive_1.calculateFileCognitiveComplexity)(code)).toBe(3);
    });
    (0, vitest_1.it)('switch adds cases', () => {
        const code = `function foo(x) { switch(x) { case 1: return 1; case 2: return 2; } }`;
        (0, vitest_1.expect)((0, cognitive_1.calculateFileCognitiveComplexity)(code)).toBe(2);
    });
    (0, vitest_1.it)('logical operators', () => {
        const code = `function foo(a,b,c) { return a && b || c; }`;
        (0, vitest_1.expect)((0, cognitive_1.calculateFileCognitiveComplexity)(code)).toBe(2);
    });
    (0, vitest_1.it)('per-function analysis', () => {
        const code = `
      function simple() { return 1; }
      function nested(x, y) { if (x) { if (y) return 1; } return 0; }
    `;
        const details = (0, cognitive_1.calculateCognitiveComplexityPerFunction)(code);
        (0, vitest_1.expect)(details.length).toBe(2);
        (0, vitest_1.expect)(details.find(d => d.name === 'simple')?.cognitiveComplexity).toBe(0);
        (0, vitest_1.expect)(details.find(d => d.name === 'nested')?.cognitiveComplexity).toBe(3);
    });
    (0, vitest_1.it)('recursion penalty', () => {
        const code = `function fact(n) { if (n <= 1) return 1; return n * fact(n - 1); }`;
        const details = (0, cognitive_1.calculateCognitiveComplexityPerFunction)(code);
        const func = details.find(d => d.name === 'fact');
        (0, vitest_1.expect)(func).toBeDefined();
        (0, vitest_1.expect)(func.cognitiveComplexity).toBeGreaterThanOrEqual(2);
    });
});
//# sourceMappingURL=cognitive.test.js.map