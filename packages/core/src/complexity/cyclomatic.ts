// Cyclomatic Complexity Calculation (McCabe)
// M = E - N + 2P where E=edges, N=nodes, P=connected components
// For a single function: count decision points + 1

import type { Node } from '@babel/types';
import { parse } from '@babel/parser';
import traverse from '@babel/traverse';
import type { ComplexityDetail, Location } from '../types';

interface CyclomaticState {
  complexity: number;
  details: ComplexityDetail[];
  currentFunction: {
    name: string;
    type: ComplexityDetail['type'];
    start: Location['start'];
    isExported: boolean;
  } | null;
}

const DECISION_NODES = new Set([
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
  if (parent.type === 'VariableDeclarator' && parent.id.type === 'Identifier') {
    let current: Node | null = parent;
    while (current) {
      if (current.type === 'ExportNamedDeclaration' || current.type === 'ExportDefaultDeclaration') {
        return true;
      }
      current = (current as any).parent;
    }
  }
  return false;
}

export function calculateCyclomaticComplexity(
  code: string,
  filepath: string = 'unknown'
): { score: number; details: ComplexityDetail[] } {
  const ast = parse(code, {
    sourceType: 'module',
    plugins: ['typescript', 'jsx', 'decorators-legacy'],
    errorRecovery: true,
  });

  const state: CyclomaticState = {
    complexity: 1,
    details: [],
    currentFunction: null,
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
        const prevFunction = state.currentFunction;
        state.currentFunction = {
          name: getFunctionName(node),
          type: node.type === 'ArrowFunctionExpression' ? 'arrow' :
                node.type === 'ClassMethod' ? 'method' :
                node.type === 'FunctionExpression' ? 'function' : 'function',
          start: getLocation(node).start,
          isExported: isExported(node, path.parent),
        };
      }

      if (DECISION_NODES.has(node.type)) {
        if (node.type === 'LogicalExpression') {
          if (node.operator === '&&' || node.operator === '||') {
            state.complexity++;
          }
        } else {
          state.complexity++;
        }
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
        if (state.currentFunction) {
          const loc = getLocation(node);
          state.details.push({
            name: state.currentFunction.name,
            type: state.currentFunction.type,
            complexity: state.complexity,
            cognitiveComplexity: 0,
            location: loc,
            isExported: state.currentFunction.isExported,
          });
        }
      }
    },
  });

  return { score: state.complexity, details: state.details };
}

export function calculateCyclomaticComplexityPerFunction(
  code: string
): ComplexityDetail[] {
  const ast = parse(code, {
    sourceType: 'module',
    plugins: ['typescript', 'jsx', 'decorators-legacy'],
    errorRecovery: true,
  });

  const details: ComplexityDetail[] = [];

  const complexityStack: number[] = [1];
  const functionStack: { name: string; type: ComplexityDetail['type']; start: Location['start']; isExported: boolean }[] = [];

  traverse(ast, {
    enter(path) {
      const node = path.node;

      if (
        node.type === 'FunctionDeclaration' ||
        node.type === 'FunctionExpression' ||
        node.type === 'ArrowFunctionExpression' ||
        node.type === 'ClassMethod'
      ) {
        complexityStack.push(1);
        functionStack.push({
          name: getFunctionName(node),
          type: node.type === 'ArrowFunctionExpression' ? 'arrow' :
                node.type === 'ClassMethod' ? 'method' : 'function',
          start: getLocation(node).start,
          isExported: isExported(node, path.parent),
        });
        return;
      }

      if (DECISION_NODES.has(node.type)) {
        if (node.type === 'LogicalExpression') {
          if (node.operator === '&&' || node.operator === '||') {
            const index = complexityStack.length - 1;
            complexityStack[index] = (complexityStack[index] ?? 1) + 1;
          }
        } else {
          const index = complexityStack.length - 1;
          complexityStack[index] = (complexityStack[index] ?? 1) + 1;
        }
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
        const funcComplexity = complexityStack.pop()!;
        const funcInfo = functionStack.pop()!;
        const loc = getLocation(node);

        details.push({
          name: funcInfo.name,
          type: funcInfo.type,
          complexity: funcComplexity,
          cognitiveComplexity: 0,
          location: loc,
          isExported: funcInfo.isExported,
        });
      }
    },
  });

  return details;
}

export function calculateFileCyclomaticComplexity(code: string): number {
  const ast = parse(code, {
    sourceType: 'module',
    plugins: ['typescript', 'jsx', 'decorators-legacy'],
    errorRecovery: true,
  });

  let complexity = 1;

  traverse(ast, {
    enter(path) {
      const node = path.node;
      if (DECISION_NODES.has(node.type)) {
        if (node.type === 'LogicalExpression') {
          if (node.operator === '&&' || node.operator === '||') {
            complexity++;
          }
        } else {
          complexity++;
        }
      }
    },
  });

  return complexity;
}
