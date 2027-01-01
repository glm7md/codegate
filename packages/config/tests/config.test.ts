import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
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
  vi.unstubAllGlobals();
  for (const directory of tempDirectories.splice(0)) rmSync(directory, { recursive: true, force: true });
});

describe('configuration', () => {
  it('loads YAML values and fills defaults', () => {
    const config = loadConfig(writeConfig('thresholds:\n  cyclomatic: 7\nentryPoints:\n  - src/index.ts\n'));
    expect(config.thresholds).toEqual({ cyclomatic: 7, cognitive: 15 });
    expect(config.entryPoints).toEqual(['src/index.ts']);
    expect(config.extensions).toContain('.tsx');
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

describe('Lemon Squeezy license validation', () => {
  it('accepts an active license for the configured product', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ valid: true, meta: { product_id: 42 } }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await expect(validateLicenseKey('private-test-key', 42)).resolves.toEqual({ valid: true, productId: 42 });
    const call = fetchMock.mock.calls[0];
    expect(String(call?.[0])).toBe('https://api.lemonsqueezy.com/v1/licenses/validate');
    expect(call?.[1]).toMatchObject({ method: 'POST' });
  });

  it('rejects a key from a different product', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ valid: true, meta: { product_id: 43 } }),
    }));

    await expect(validateLicenseKey('private-test-key', 42)).resolves.toMatchObject({
      valid: false,
      reason: 'License key belongs to a different product.',
    });
  });
});
