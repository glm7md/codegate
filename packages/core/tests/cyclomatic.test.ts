import { describe, it, expect } from 'vitest';
import {
  calculateFileCyclomaticComplexity,
  calculateCyclomaticComplexityPerFunction,
} from '../src/complexity/cyclomatic';

describe('Cyclomatic Complexity', () => {
  it('simple function = 1', () => {
    const code = `function foo() { return 1; }`;
    expect(calculateFileCyclomaticComplexity(code)).toBe(1);
  });

  it('if statement adds 1', () => {
    const code = `function foo(x) { if (x) return 1; return 0; }`;
    expect(calculateFileCyclomaticComplexity(code)).toBe(2);
  });

  it('else if adds 1 each', () => {
    const code = `function foo(x) { if (x) return 1; else if (x > 0) return 2; else return 3; }`;
    expect(calculateFileCyclomaticComplexity(code)).toBe(3);
  });

  it('switch cases add complexity', () => {
    const code = `function foo(x) { switch(x) { case 1: return 1; case 2: return 2; default: return 0; } }`;
    expect(calculateFileCyclomaticComplexity(code)).toBe(4);
  });

  it('loops add complexity', () => {
    const code = `function foo(arr) { for (const x of arr) { if (x) continue; } while(false) {} do {} while(false); }`;
    expect(calculateFileCyclomaticComplexity(code)).toBe(5);
  });

  it('logical expressions && || add complexity', () => {
    const code = `function foo(a,b,c) { return a && b || c; }`;
    expect(calculateFileCyclomaticComplexity(code)).toBe(3);
  });

  it('catch clause adds complexity', () => {
    const code = `function foo() { try { bar(); } catch (e) { return 1; } }`;
    expect(calculateFileCyclomaticComplexity(code)).toBe(2);
  });

  it('per-function analysis', () => {
    const code = `
      function simple() { return 1; }
      function complex(x) { if (x) { for (let i=0;i<10;i++) { if (i>5) return i; } } return 0; }
      const arrow = (y) => y > 0 ? 1 : 0;
    `;
    const details = calculateCyclomaticComplexityPerFunction(code);
    expect(details.length).toBe(3);
    expect(details.find(d => d.name === 'simple')?.complexity).toBe(1);
    expect(details.find(d => d.name === 'complex')?.complexity).toBe(4);
    expect(details.find(d => d.name === 'arrow')?.complexity).toBe(2);
  });

  it('class methods', () => {
    const code = `
      class Foo {
        method1() { return 1; }
        method2(x) { if (x) return 2; return 3; }
      }
    `;
    const details = calculateCyclomaticComplexityPerFunction(code);
    expect(details.length).toBe(2);
    expect(details.find(d => d.name === 'method1')?.complexity).toBe(1);
    expect(details.find(d => d.name === 'method2')?.complexity).toBe(2);
  });
});