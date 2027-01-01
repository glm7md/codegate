import { z } from 'zod';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { load as loadYaml } from 'js-yaml';

export const ComplexityThresholdsSchema = z.object({
  cyclomatic: z.number().int().positive().default(10),
  cognitive: z.number().int().positive().default(15),
});

export const IgnorePatternSchema = z.string();

export const ConfigSchema = z.object({
  thresholds: ComplexityThresholdsSchema.optional(),
  ignorePatterns: z.array(IgnorePatternSchema).default([
    'node_modules',
    'dist',
    'build',
    'lib',
    '.git',
    'coverage',
    '.next',
    'out',
    '*.config.*',
    '*.test.*',
    '*.spec.*',
    '*.d.ts',
  ]),
  extensions: z.array(z.string()).default(['.js', '.ts', '.jsx', '.tsx', '.mjs', '.cjs']),
  entryPoints: z.array(z.string()).default([]),

  output: z
    .object({
      format: z.enum(['json', 'sarif', 'markdown', 'text']).default('json'),
      file: z.string().optional(),
      includeDetails: z.boolean().default(true),
    })
    .optional(),

  githubAction: z
    .object({
      failOnThreshold: z.boolean().default(true),
      commentOnPR: z.boolean().default(true),
      annotateCode: z.boolean().default(true),
    })
    .optional(),

  license: z
    .object({
      key: z.string().optional(),
      productId: z.number().int().positive().optional(),
      apiUrl: z.string().url().optional(),
    })
    .optional(),
});

export type Config = z.infer<typeof ConfigSchema>;
export type ComplexityThresholds = z.infer<typeof ComplexityThresholdsSchema>;

export const defaultConfig: Config = {
  thresholds: { cyclomatic: 10, cognitive: 15 },
  ignorePatterns: [
    'node_modules',
    'dist',
    'build',
    'lib',
    '.git',
    'coverage',
    '.next',
    'out',
    '*.config.*',
    '*.test.*',
    '*.spec.*',
    '*.d.ts',
  ],
  extensions: ['.js', '.ts', '.jsx', '.tsx', '.mjs', '.cjs'],
  entryPoints: [],
  output: {
    format: 'json',
    includeDetails: true,
  },
  githubAction: {
    failOnThreshold: true,
    commentOnPR: true,
    annotateCode: true,
  },
};

export function loadConfig(configPath?: string): Config {
  const path = resolve(process.cwd(), configPath ?? 'codegate.config.yml');
  if (!existsSync(path)) {
    if (configPath) throw new Error(`Config file not found: ${path}`);
    return ConfigSchema.parse(defaultConfig);
  }

  let value: unknown;
  try {
    value = loadYaml(readFileSync(path, 'utf8')) ?? {};
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Could not parse config file ${path}: ${message}`);
  }

  try {
    return ConfigSchema.parse(value);
  } catch (error) {
    if (error instanceof z.ZodError) {
      const details = error.issues
        .map(issue => `${issue.path.join('.') || '(root)'}: ${issue.message}`)
        .join('; ');
      throw new Error(`Invalid config file ${path}: ${details}`);
    }
    throw error;
  }
}

export function mergeConfig(userConfig: Partial<Config>): Config {
  return ConfigSchema.parse({ ...defaultConfig, ...userConfig });
}

export interface LicenseValidationResult {
  valid: boolean;
  productId?: number;
  reason?: string;
}

/** Validate a Lemon Squeezy license key without exposing a store API secret. */
export async function validateLicenseKey(
  licenseKey: string,
  expectedProductId?: number,
  apiUrl = 'https://api.lemonsqueezy.com/v1/licenses/validate'
): Promise<LicenseValidationResult> {
  const endpoint = new URL(apiUrl);
  if (endpoint.protocol !== 'https:' || endpoint.hostname !== 'api.lemonsqueezy.com') {
    throw new Error('License validation endpoint must use https://api.lemonsqueezy.com.');
  }

  const body = new URLSearchParams({ license_key: licenseKey });
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
    signal: AbortSignal.timeout(10_000),
  });
  const typedResponse = response as unknown as {
    json(): Promise<{ valid?: boolean; error?: string | null; meta?: { product_id?: number } }>;
    ok: boolean;
    status: number;
  };
  const payload = await typedResponse.json();

  if (!typedResponse.ok || payload.valid !== true) {
    return { valid: false, reason: payload.error ?? `License validation failed (${typedResponse.status}).` };
  }

  const productId = payload.meta?.product_id;
  if (expectedProductId !== undefined && productId !== expectedProductId) {
    return { valid: false, productId, reason: 'License key belongs to a different product.' };
  }

  return { valid: true, productId };
}
