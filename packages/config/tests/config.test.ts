import { afterEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { generateKeyPairSync, sign } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadConfig, mergeConfig, validateLicenseKey } from '../src';

const tempDirectories: string[] = [];

function writeConfig(contents: string): string {
  const directory = mkdtempSync(join(tmpdir(), 'codegate-config-'));
  tempDirectories.push(directory);
  const path = join(directory, 'codegate.config.yml');
  writeFileSync(path, contents, 'utf8');
  return path;
}

afterEach(() => {
  for (const directory of tempDirectories.splice(0)) rmSync(directory, { recursive: true, force: true });
});

describe('configuration', () => {
  it('loads YAML values and fills defaults', () => {
    const config = loadConfig(writeConfig('thresholds:\n  cyclomatic: 7\nentryPoints:\n  - src/index.ts\n'));
    expect(config.thresholds).toEqual({ cyclomatic: 7, cognitive: 15 });
    expect(config.entryPoints).toEqual(['src/index.ts']);
    expect(config.extensions).toContain('.tsx');
    expect(config.ignorePatterns).not.toContain('*.test.*');
    expect(config.ignorePatterns).not.toContain('*.spec.*');
  });

  it('rejects malformed values with the file path in its error', () => {
    const path = writeConfig('thresholds:\n  cyclomatic: too-high\n');
    expect(() => loadConfig(path)).toThrow(`Invalid config file ${path}`);
  });

  it('merges partial threshold overrides with defaults', () => {
    expect(mergeConfig({ thresholds: { cyclomatic: 4, cognitive: 9 } }).thresholds)
      .toEqual({ cyclomatic: 4, cognitive: 9 });
  });
});

describe('offline signed license validation', () => {
  const keys = generateKeyPairSync('ed25519');

  function makeLicense(payload: Record<string, unknown>): string {
    const payloadPart = Buffer.from(JSON.stringify({ version: 1, id: 'license-1', ...payload })).toString('base64url');
    const signature = sign(null, Buffer.from(payloadPart), keys.privateKey).toString('base64url');
    return `${payloadPart}.${signature}`;
  }

  it('validates a signed key for the matching repository without network access', () => {
    const key = makeLicense({ repo: 'team/project' });
    expect(validateLicenseKey(key, keys.publicKey.export({ type: 'spki', format: 'pem' }).toString(), 'team/project'))
      .toMatchObject({ valid: true, id: 'license-1' });
  });

  it('rejects a key scoped to another repository', () => {
    const key = makeLicense({ repo: 'team/other' });
    expect(validateLicenseKey(key, keys.publicKey.export({ type: 'spki', format: 'pem' }).toString(), 'team/project'))
      .toMatchObject({ valid: false, reason: 'License is for a different repository.' });
  });

  it('rejects modified and expired licenses', () => {
    const key = makeLicense({ expiresAt: '2020-01-01T00:00:00.000Z' });
    const [payload, signature] = key.split('.');
    const changedKey = `${payload}.${`${signature}x`}`;
    const publicKey = keys.publicKey.export({ type: 'spki', format: 'pem' }).toString();
    expect(validateLicenseKey(changedKey, publicKey).valid).toBe(false);
    expect(validateLicenseKey(key, publicKey)).toMatchObject({ valid: false, reason: 'License has expired.' });
  });
});
