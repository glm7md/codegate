import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { analyzeSince, filterToNewFindings } from '../src/gate';
import { calculateHealthScore, newFindingsSince } from '../src/findings';

describe('ratchet gate', () => {
  let testDir: string;

  beforeAll(() => {
    testDir = mkdtempSync(join(tmpdir(), 'codegate-ratchet-'));
    mkdirSync(join(testDir, 'src'), { recursive: true });
    execFileSync('git', ['init', '--quiet'], { cwd: testDir });
    execFileSync('git', ['config', 'user.email', 'codegate-test@example.com'], { cwd: testDir });
    execFileSync('git', ['config', 'user.name', 'CodeGate Test'], { cwd: testDir });
    writeFileSync(join(testDir, 'src', 'index.ts'), [
      'export function legacy() {',
      '  if (true) return 1;',
      '  return 0;',
      '}',
    ].join('\n'));
    execFileSync('git', ['add', '.'], { cwd: testDir });
    execFileSync('git', ['commit', '--quiet', '-m', 'baseline'], { cwd: testDir });
    writeFileSync(join(testDir, 'src', 'index.ts'), [
      'export function legacy() {',
      '  if (true) return 1;',
      '  return 0;',
      '}',
      'export function fresh() {',
      '  if (true) return 1;',
      '  return 0;',
      '}',
    ].join('\n'));
  });

  afterAll(() => {
    rmSync(testDir, { recursive: true, force: true });
  });

  it('reports only new high-confidence findings in changed files', async () => {
    const ratchet = await analyzeSince({
      rootDir: testDir,
      thresholds: { cyclomatic: 1, cognitive: 15 },
    }, 'HEAD');
    expect(ratchet.changedFiles).toContain('src/index.ts');
    expect(ratchet.newFindings.map(finding => finding.fingerprint)).toEqual([
      'complexity-cyclomatic:src/index.ts:function:fresh',
    ]);
    const report = filterToNewFindings(ratchet.analysis, ratchet.newFindings);
    expect(report.files).toHaveLength(1);
    expect(report.files[0]?.functions.map(fn => fn.name)).toEqual(['fresh']);
    expect(report.summary.healthScore).toBe(ratchet.analysis.summary.healthScore);
  });

  it('keeps a renamed baseline finding and flags a worsened metric', () => {
    const oldFinding = {
      ruleId: 'complexity-cyclomatic' as const,
      file: 'src/old.ts',
      message: 'legacy complexity',
      confidence: 0.98,
      fingerprint: 'complexity-cyclomatic:src/old.ts:function:legacy',
      metricValue: 8,
    };
    const renamedFinding = {
      ...oldFinding,
      file: 'src/new.ts',
      fingerprint: 'complexity-cyclomatic:src/new.ts:function:legacy',
      metricValue: 8,
    };
    const renamedFiles = new Map([['src/old.ts', 'src/new.ts']]);
    expect(newFindingsSince([renamedFinding], [oldFinding], ['src/new.ts'], renamedFiles)).toEqual([]);
    expect(newFindingsSince([{ ...renamedFinding, metricValue: 9 }], [oldFinding], ['src/new.ts'], renamedFiles))
      .toHaveLength(1);
  });

  it('excludes low-confidence results from the health score', () => {
    expect(calculateHealthScore([
      {
        ruleId: 'complexity-cyclomatic',
        file: 'src/a.ts',
        message: 'complexity',
        confidence: 0.98,
        fingerprint: 'complexity-cyclomatic:src/a.ts:function:a',
      },
      {
        ruleId: 'unreachable-file',
        file: 'src/orphan.ts',
        message: 'unreachable',
        confidence: 0.4,
        fingerprint: 'unreachable-file:src/orphan.ts',
      },
    ])).toBe(99);
  });
});
