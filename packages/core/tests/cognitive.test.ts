import { describe, it, expect } from 'vitest';
import {
  calculateFileCognitiveComplexity,
  calculateCognitiveComplexityPerFunction,
} from '../src/complexity/cognitive';

describe('Cognitive Complexity', () => {
  it('simple function = 0', () => {
    const code = `function foo() { return 1; }`;
    expect(calculateFileCognitiveComplexity(code)).toBe(0);
  });

  it('if statement adds 1', () => {
    const code = `function foo(x) { if (x) return 1; return 0; }`;
    expect(calculateFileCognitiveComplexity(code)).toBe(1);
  });

  it('nested if adds nesting penalty', () => {
    const code = `function foo(x, y) { if (x) { if (y) return 1; } return 0; }`;
    expect(calculateFileCognitiveComplexity(code)).toBe(3);
  });

  it('loops add nesting', () => {
    const code = `function foo(arr) { for (const x of arr) { if (x) return x; } }`;
    expect(calculateFileCognitiveComplexity(code)).toBe(3);
  });

  it('switch adds cases', () => {
    const code = `function foo(x) { switch(x) { case 1: return 1; case 2: return 2; } }`;
    expect(calculateFileCognitiveComplexity(code)).toBe(2);
  });

  it('logical operators', () => {
    const code = `function foo(a,b,c) { return a && b || c; }`;
    expect(calculateFileCognitiveComplexity(code)).toBe(2);
  });

  it('per-function analysis', () => {
    const code = `
      function simple() { return 1; }
      function nested(x, y) { if (x) { if (y) return 1; } return 0; }
    `;
    const details = calculateCognitiveComplexityPerFunction(code);
    expect(details.length).toBe(2);
    expect(details.find(d => d.name === 'simple')?.cognitiveComplexity).toBe(0);
    expect(details.find(d => d.name === 'nested')?.cognitiveComplexity).toBe(3);
  });

  it('recursion penalty', () => {
    const code = `function fact(n) { if (n <= 1) return 1; return n * fact(n - 1); }`;
    const details = calculateCognitiveComplexityPerFunction(code);
    const func = details.find(d => d.name === 'fact');
    expect(func).toBeDefined();
    expect(func!.cognitiveComplexity).toBeGreaterThanOrEqual(2);
  });
});