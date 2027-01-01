#!/usr/bin/env node

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { Command, InvalidArgumentError } from 'commander';
import { loadConfig, defaultConfig, validateLicenseKey } from '@codegate/config';
import { analyzeProject } from '@codegate/core';
import {
  generateJsonReport,
  generateMarkdownReport,
  generateSarifReport,
} from '@codegate/reporters';
import { dump } from 'js-yaml';

type OutputFormat = 'json' | 'markdown' | 'sarif' | 'text';

function parsePositiveInt(value: string): number {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new InvalidArgumentError('expected a positive integer');
  }
  return parsed;
}

function parseFormat(value: string): OutputFormat {
  if (value === 'json' || value === 'markdown' || value === 'sarif' || value === 'text') return value;
  throw new InvalidArgumentError('expected json, markdown, sarif, or text');
}

function renderText(analysis: Awaited<ReturnType<typeof analyzeProject>>): string {
  const { summary } = analysis;
  const lines = [
    'CodeGate analysis',
    `Files: ${summary.totalFiles}   Lines: ${summary.totalLines}   Functions: ${summary.totalFunctions}`,
    `Cyclomatic: average ${summary.avgCyclomaticComplexity.toFixed(1)}, max ${summary.maxCyclomaticComplexity}`,
    `Cognitive: average ${summary.avgCognitiveComplexity.toFixed(1)}, max ${summary.maxCognitiveComplexity}`,
    `Circular dependencies: ${summary.circularDependencies}`,
    `Unused exports: ${summary.deadExports}   Unreachable files: ${summary.unreachableFiles}`,
    `Files over complexity thresholds: ${summary.filesExceedingThreshold}`,
  ];

  const complex = analysis.files.flatMap(file =>
    file.functions
      .filter(fn => fn.cyclomatic > file.cyclomaticComplexity.threshold || fn.cognitive > file.cognitiveComplexity.threshold)
      .map(fn => `  ${file.path}:${fn.location.start.line} ${fn.name} (cyclomatic ${fn.cyclomatic}, cognitive ${fn.cognitive})`)
  );
  if (complex.length) lines.push('', 'Complex functions:', ...complex);
  return `${lines.join('\n')}\n`;
}

async function analyze(targetPath: string, options: {
  config?: string;
  format?: OutputFormat;
  output?: string;
  cyclomatic?: number;
  cognitive?: number;
  entryPoint?: string[];
  failOnThreshold: boolean;
}): Promise<void> {
  const rootDir = resolve(targetPath);
  const config = loadConfig(options.config);
  const licenseKey = process.env['CODEGATE_LICENSE_KEY'] ?? config.license?.key;
  if (licenseKey) {
    const validation = await validateLicenseKey(
      licenseKey,
      config.license?.productId,
      config.license?.apiUrl
    );
    if (!validation.valid) throw new Error(`License is not valid: ${validation.reason ?? 'unknown reason'}`);
  }
  const analysis = await analyzeProject({
    rootDir,
    thresholds: {
      cyclomatic: options.cyclomatic ?? config.thresholds?.cyclomatic,
      cognitive: options.cognitive ?? config.thresholds?.cognitive,
    },
    ignorePatterns: config.ignorePatterns,
    extensions: config.extensions,
    entryPoints: options.entryPoint ?? config.entryPoints,
  });
  const format = options.format ?? config.output?.format ?? 'json';
  let report: string;
  switch (format) {
    case 'markdown': report = generateMarkdownReport(analysis); break;
    case 'sarif': report = generateSarifReport(analysis); break;
    case 'text': report = renderText(analysis); break;
    default: report = generateJsonReport(analysis, config.output?.includeDetails ?? true);
  }

  if (options.output ?? config.output?.file) {
    const outputPath = resolve(options.output ?? config.output!.file!);
    mkdirSync(dirname(outputPath), { recursive: true });
    writeFileSync(outputPath, report, 'utf8');
    process.stderr.write(`CodeGate report written to ${outputPath}\n`);
  } else {
    process.stdout.write(report);
  }

  if (options.failOnThreshold && (analysis.summary.filesExceedingThreshold > 0 || analysis.summary.circularDependencies > 0)) {
    process.exitCode = 1;
  }
}

const program = new Command();
program
  .name('codegate')
  .description('Analyze code complexity, dependency cycles, and dead code')
  .version('0.1.0');

program
  .command('analyze')
  .description('Analyze a JavaScript or TypeScript project')
  .argument('[path]', 'project directory', '.')
  .option('-c, --config <path>', 'YAML configuration file')
  .option('-f, --format <format>', 'json, markdown, sarif, or text', parseFormat)
  .option('-o, --output <path>', 'write the report to a file')
  .option('--threshold-cyclomatic <number>', 'cyclomatic complexity threshold', parsePositiveInt)
  .option('--threshold-cognitive <number>', 'cognitive complexity threshold', parsePositiveInt)
  .option('--entry-point <path...>', 'explicit entry points for reachability analysis')
  .option('--no-fail-on-threshold', 'always exit successfully after analysis')
  .action(async (path: string, options: {
    config?: string;
    format?: OutputFormat;
    output?: string;
    thresholdCyclomatic?: number;
    thresholdCognitive?: number;
    entryPoint?: string[];
    failOnThreshold: boolean;
  }) => {
    try {
      await analyze(path, {
        config: options.config,
        format: options.format,
        output: options.output,
        cyclomatic: options.thresholdCyclomatic,
        cognitive: options.thresholdCognitive,
        entryPoint: options.entryPoint,
        failOnThreshold: options.failOnThreshold,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      process.stderr.write(`CodeGate: ${message}\n`);
      process.exitCode = 2;
    }
  });

program
  .command('init')
  .description('Create a default codegate.config.yml in the current directory')
  .option('-f, --force', 'overwrite existing config file')
  .action(async (options: { force: boolean }) => {
    const configPath = resolve(process.cwd(), 'codegate.config.yml');
    try {
      const yaml = dump(defaultConfig, { indent: 2, lineWidth: 120 });
      writeFileSync(configPath, yaml, 'utf8');
      process.stderr.write(`Created ${configPath}\n`);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      process.stderr.write(`CodeGate: ${message}\n`);
      process.exitCode = 2;
    }
  });

program.parseAsync(process.argv).catch(error => {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`CodeGate: ${message}\n`);
  process.exitCode = 2;
});
