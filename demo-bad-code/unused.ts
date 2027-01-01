// Dead code: exports that are never imported anywhere

export function completelyUnusedFunction(): string {
  return 'This function is never called or imported';
}

export const unusedConstant = 'Nobody uses this constant';

export class UnusedClass {
  method(): void {
    console.log('This class is never instantiated');
  }
}

export interface UnusedInterface {
  property: string;
}

export type UnusedType = {
  field: number;
};

// This function IS used (by nothing), so it should be flagged as dead code
export function deadCodeHelper(): boolean {
  return false;
}

// Even this arrow function is dead
export const deadArrow = () => 'dead';

// This is the only "live" export - but since nothing imports this file, it's also dead
export function entryPointThatNobodyCalls(): void {
  console.log('This file has no importers, so everything here is dead code');
}