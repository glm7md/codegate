import { z } from 'zod';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { load as loadYaml } from 'js-yaml';
export { validateLicenseKey } from './license';
export type { LicenseValidationResult } from './license';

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
    '.git',
    'coverage',
    '.next',
    'out',
    '*.config.*',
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
    '.git',
    'coverage',
    '.next',
    'out',
    '*.config.*',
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
