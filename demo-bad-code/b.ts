// Circular dependency: b.ts imports a.ts
import { functionA } from './a';

export function helperB(): string {
  return 'B calls A: ' + functionA();
}

export function anotherB(): boolean {
  return functionA().includes('A');
}