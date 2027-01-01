// Cognitive Complexity (SonarSource)
// More nuanced: nesting increments, structural breaks, recursion

import type { Node } from '@babel/types';
import { parse } from '@babel/parser';
import traverse from '@babel/traverse';
import type { ComplexityDetail, Location } from '../types';

interface CognitiveState {
  complexity: number;
  nestingLevel: number;
  details: ComplexityDetail[];
  functionStack: {
    name: string;
    type: ComplexityDetail['type'];
    start: Location['start'];
    isExported: boolean;
    baseComplexity: number;
    baseNesting: number;
  }[];
}

const COGNITIVE_INCREMENT_NODES = new Set([
  'IfStatement',
  'ConditionalExpression',
  'SwitchCase',
  'CatchClause',
  'WhileStatement',
  'DoWhileStatement',
  'ForStatement',
  'ForInStatement',
  'ForOfStatement',
  'LogicalExpression',
  'NullishCoalescingExpression',
  'OptionalCallExpression',
  'OptionalMemberExpression',
  'AwaitExpression',
  'YieldExpression',
  'CallExpression',
]);

const NESTING_INCREMENT_NODES = new Set([
  'IfStatement',
  'WhileStatement',
  'DoWhileStatement',
  'ForStatement',
  'ForInStatement',
  'ForOfStatement',
  'TryStatement',
  'CatchClause',
]);

function getLocation(node: Node | null | undefined): Location {
  if (!node?.loc) {
    return { start: { line: 0, column: 0 }, end: { line: 0, column: 0 } };
  }
  return {
    start: { line: node.loc.start.line, column: node.loc.start.column },
    end: { line: node.loc.end.line, column: node.loc.end.column },
  };
}

function getFunctionName(node: Node): string {
  if (node.type === 'FunctionDeclaration' && node.id) return node.id.name;
  if (node.type === 'FunctionExpression' && node.id) return node.id.name;
  if (node.type === 'ArrowFunctionExpression') return 'arrow';
  if (node.type === 'ClassMethod') {
    if (node.key.type === 'Identifier') return node.key.name;
    if (node.key.type === 'StringLiteral') return node.key.value;
    return 'method';
  }
  return 'anonymous';
}

function isExported(node: Node, parent: Node | null): boolean {
  if (!parent) return false;
  if (parent.type === 'ExportNamedDeclaration' || parent.type === 'ExportDefaultDeclaration') {
    return true;
  }
  return false;
}

function isRecursiveCall(node: Node, functionName: string): boolean {
  if (node.type === 'CallExpression' && node.callee.type === 'Identifier') {
    return node.callee.name === functionName;
  }
  if (node.type === 'CallExpression' && node.callee.type === 'MemberExpression') {
    if (node.callee.property.type === 'Identifier') {
      return node.callee.property.name === functionName;
    }
  }
  return false;
}

export function calculateCognitiveComplexityPerFunction(code: string): ComplexityDetail[] {
  const ast = parse(code, {
    sourceType: 'module',
    plugins: ['typescript', 'jsx', 'decorators-legacy'],
    errorRecovery: true,
  });

  const details: ComplexityDetail[] = [];
  const state: CognitiveState = {
    complexity: 0,
    nestingLevel: 0,
    details: [],
    functionStack: [],
  };

  traverse(ast, {
    enter(path) {
      const node = path.node;

      if (
        node.type === 'FunctionDeclaration' ||
        node.type === 'FunctionExpression' ||
        node.type === 'ArrowFunctionExpression' ||
        node.type === 'ClassMethod'
      ) {
        state.functionStack.push({
          name: getFunctionName(node),
          type: node.type === 'ArrowFunctionExpression' ? 'arrow' :
                node.type === 'ClassMethod' ? 'method' : 'function',
          start: getLocation(node).start,
          isExported: isExported(node, path.parent),
          baseComplexity: state.complexity,
          baseNesting: state.nestingLevel,
        });
        state.complexity = 0;
        state.nestingLevel = 0;
        return;
      }

      if (COGNITIVE_INCREMENT_NODES.has(node.type)) {
        let increment = 1;
        increment += state.nestingLevel;

        if (node.type === 'LogicalExpression') {
          if (node.operator === '&&' || node.operator === '||') {
          }
        } else if (node.type === 'SwitchCase') {
        } else if (node.type === 'CatchClause') {
        } else if (node.type === 'AwaitExpression' || node.type === 'YieldExpression') {
        } else if (node.type === 'CallExpression') {
          // Only count recursive calls for cognitive complexity
          if (state.functionStack.length > 0) {
            const currentFunc = state.functionStack[state.functionStack.length - 1];
            if (currentFunc && isRecursiveCall(node, currentFunc.name)) {
              increment += 1;
            } else {
              // Non-recursive calls don't add cognitive complexity
              increment = 0;
            }
          } else {
            increment = 0;
          }
        }

        state.complexity += increment;
      }

      if (NESTING_INCREMENT_NODES.has(node.type)) {
        state.nestingLevel++;
      }
    },

    exit(path) {
      const node = path.node;

      if (
        node.type === 'FunctionDeclaration' ||
        node.type === 'FunctionExpression' ||
        node.type === 'ArrowFunctionExpression' ||
        node.type === 'ClassMethod'
      ) {
        const funcInfo = state.functionStack.pop()!;
        const loc = getLocation(node);

        details.push({
          name: funcInfo.name,
          type: funcInfo.type,
          complexity: 0,
          cognitiveComplexity: state.complexity,
          location: loc,
          isExported: funcInfo.isExported,
        });

        state.complexity = funcInfo.baseComplexity;
        state.nestingLevel = funcInfo.baseNesting;
      }

      if (NESTING_INCREMENT_NODES.has(node.type)) {
        state.nestingLevel = Math.max(0, state.nestingLevel - 1);
      }
    },
  });

  return details;
}

export function calculateFileCognitiveComplexity(code: string): number {
  const ast = parse(code, {
    sourceType: 'module',
    plugins: ['typescript', 'jsx', 'decorators-legacy'],
    errorRecovery: true,
  });

  let complexity = 0;
  let nestingLevel = 0;

  traverse(ast, {
    enter(path) {
      const node = path.node;

      if (COGNITIVE_INCREMENT_NODES.has(node.type)) {
        let increment = 1 + nestingLevel;
        complexity += increment;
      }

      if (NESTING_INCREMENT_NODES.has(node.type)) {
        nestingLevel++;
      }
    },

    exit(path) {
      const node = path.node;
      if (NESTING_INCREMENT_NODES.has(node.type)) {
        nestingLevel = Math.max(0, nestingLevel - 1);
      }
    },
  });

  return complexity;
}
