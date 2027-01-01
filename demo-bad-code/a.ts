// Circular dependency: a.ts imports b.ts
import { helperB } from './b';

export function functionA(): string {
  return 'A calls B: ' + helperB();
}

export function anotherA(): number {
  return 42 + helperB().length;
}