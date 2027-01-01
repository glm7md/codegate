import { parse } from '@babel/parser';
import traverse from '@babel/traverse';
import { calculateCyclomaticComplexity, calculateCyclomaticComplexityPerFunction, calculateFileCyclomaticComplexity } from './src/complexity/cyclomatic.js';

// Simple test runner
let passed = 0;
let failed = 0;

function assert(condition, message) {
  if (condition) {
    console.log(`✓ ${message}`);
    passed++;
  } else {
    console.error(`✗ ${message}`);
    failed++;
  }
}

function runTests() {
  // Test 1: simple function = 1
  const code1 = `function foo() { return 1; }`;
  assert(calculateFileCyclomaticComplexity(code1) === 1, 'simple function = 1');

  // Test 2: if statement adds 1
  const code2 = `function foo(x) { if (x) return 1; return 0; }`;
  assert(calculateFileCyclomaticComplexity(code2) === 2, 'if statement adds 1');

  // Test 3: else if adds 1 each
  const code3 = `function foo(x) { if (x) return 1; else if (x > 0) return 2; else return 3; }`;
  assert(calculateFileCyclomaticComplexity(code3) === 3, 'else if adds 1 each');

  // Test 4: switch cases add complexity
  const code4 = `function foo(x) { switch(x) { case 1: return 1; case 2: return 2; default: return 0; } }`;
  assert(calculateFileCyclomaticComplexity(code4) === 4, 'switch cases add complexity');

  // Test 5: loops add complexity
  const code5 = `function foo(arr) { for (const x of arr) { if (x) continue; } while(false) {} do {} while(false); }`;
  assert(calculateFileCyclomaticComplexity(code5) === 5, 'loops add complexity');

  // Test 6: logical expressions && || add complexity
  const code6 = `function foo(a,b,c) { return a && b || c; }`;
  assert(calculateFileCyclomaticComplexity(code6) === 3, 'logical expressions && || add complexity');

  // Test 7: catch clause adds complexity
  const code7 = `function foo() { try { bar(); } catch (e) { return 1; } }`;
  assert(calculateFileCyclomaticComplexity(code7) === 2, 'catch clause adds complexity');

  // Test 8: per-function analysis
  const code8 = `
    function simple() { return 1; }
    function complex(x) { if (x) { for (let i=0;i<10;i++) { if (i>5) return i; } } return 0; }
    const arrow = (y) => y > 0 ? 1 : 0;
  `;
  const details = calculateCyclomaticComplexityPerFunction(code8);
  assert(details.length === 3, 'per-function analysis - 3 functions');
  assert(details.find(d => d.name === 'simple')?.complexity === 1, 'simple function complexity = 1');
  assert(details.find(d => d.name === 'complex')?.complexity === 4, 'complex function complexity = 4');
  assert(details.find(d => d.name === 'arrow')?.complexity === 2, 'arrow function complexity = 2');

  // Test 9: class methods
  const code9 = `
    class Foo {
      method1() { return 1; }
      method2(x) { if (x) return 2; return 3; }
    }
  `;
  const details9 = calculateCyclomaticComplexityPerFunction(code9);
  assert(details9.length === 2, 'class methods - 2 methods');
  assert(details9.find(d => d.name === 'method1')?.complexity === 1, 'method1 complexity = 1');
  assert(details9.find(d => d.name === 'method2')?.complexity === 2, 'method2 complexity = 2');

  console.log(`\nResults: ${passed} passed, ${failed} failed`);
  process.exit(failed > 0 ? 1 : 0);
}

runTests();