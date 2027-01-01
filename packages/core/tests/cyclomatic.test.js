"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const vitest_1 = require("vitest");
const cyclomatic_1 = require("../src/complexity/cyclomatic");
(0, vitest_1.describe)('Cyclomatic Complexity', () => {
    (0, vitest_1.it)('simple function = 1', () => {
        const code = `function foo() { return 1; }`;
        (0, vitest_1.expect)((0, cyclomatic_1.calculateFileCyclomaticComplexity)(code)).toBe(1);
    });
    (0, vitest_1.it)('if statement adds 1', () => {
        const code = `function foo(x) { if (x) return 1; return 0; }`;
        (0, vitest_1.expect)((0, cyclomatic_1.calculateFileCyclomaticComplexity)(code)).toBe(2);
    });
    (0, vitest_1.it)('else if adds 1 each', () => {
        const code = `function foo(x) { if (x) return 1; else if (x > 0) return 2; else return 3; }`;
        (0, vitest_1.expect)((0, cyclomatic_1.calculateFileCyclomaticComplexity)(code)).toBe(3);
    });
    (0, vitest_1.it)('switch cases add complexity', () => {
        const code = `function foo(x) { switch(x) { case 1: return 1; case 2: return 2; default: return 0; } }`;
        (0, vitest_1.expect)((0, cyclomatic_1.calculateFileCyclomaticComplexity)(code)).toBe(4);
    });
    (0, vitest_1.it)('loops add complexity', () => {
        const code = `function foo(arr) { for (const x of arr) { if (x) continue; } while(false) {} do {} while(false); }`;
        (0, vitest_1.expect)((0, cyclomatic_1.calculateFileCyclomaticComplexity)(code)).toBe(5);
    });
    (0, vitest_1.it)('logical expressions && || add complexity', () => {
        const code = `function foo(a,b,c) { return a && b || c; }`;
        (0, vitest_1.expect)((0, cyclomatic_1.calculateFileCyclomaticComplexity)(code)).toBe(3);
    });
    (0, vitest_1.it)('catch clause adds complexity', () => {
        const code = `function foo() { try { bar(); } catch (e) { return 1; } }`;
        (0, vitest_1.expect)((0, cyclomatic_1.calculateFileCyclomaticComplexity)(code)).toBe(2);
    });
    (0, vitest_1.it)('per-function analysis', () => {
        const code = `
      function simple() { return 1; }
      function complex(x) { if (x) { for (let i=0;i<10;i++) { if (i>5) return i; } } return 0; }
      const arrow = (y) => y > 0 ? 1 : 0;
    `;
        const details = (0, cyclomatic_1.calculateCyclomaticComplexityPerFunction)(code);
        (0, vitest_1.expect)(details.length).toBe(3);
        (0, vitest_1.expect)(details.find(d => d.name === 'simple')?.complexity).toBe(1);
        (0, vitest_1.expect)(details.find(d => d.name === 'complex')?.complexity).toBe(4);
        (0, vitest_1.expect)(details.find(d => d.name === 'arrow')?.complexity).toBe(2);
    });
    (0, vitest_1.it)('class methods', () => {
        const code = `
      class Foo {
        method1() { return 1; }
        method2(x) { if (x) return 2; return 3; }
      }
    `;
        const details = (0, cyclomatic_1.calculateCyclomaticComplexityPerFunction)(code);
        (0, vitest_1.expect)(details.length).toBe(2);
        (0, vitest_1.expect)(details.find(d => d.name === 'method1')?.complexity).toBe(1);
        (0, vitest_1.expect)(details.find(d => d.name === 'method2')?.complexity).toBe(2);
    });
});
//# sourceMappingURL=cyclomatic.test.js.map