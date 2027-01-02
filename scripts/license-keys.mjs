#!/usr/bin/env node

import { readFileSync } from 'node:fs';
import { createPrivateKey, generateKeyPairSync, sign } from 'node:crypto';

function parseArgs(args) {
  const options = {};
  for (let index = 0; index < args.length; index++) {
    const arg = args[index];
    if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg === '--generate-keypair') options.generateKeypair = true;
    else if (['--id', '--repo', '--expires', '--private-key'].includes(arg)) {
      const value = args[++index];
      if (!value) throw new Error(`Missing value for ${arg}.`);
      options[arg.slice(2)] = value;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return options;
}

function printHelp() {
  process.stdout.write([
    'Generate an Ed25519 key pair:',
    '  node scripts/license-keys.mjs --generate-keypair',
    '',
    'Sign a license (private key from CODEGATE_LICENSE_PRIVATE_KEY or --private-key):',
    '  node scripts/license-keys.mjs --id customer-123 [--repo owner/name] [--expires 2028-12-31]',
    '',
    'Keep the private key offline. Set LICENSE_PUBLIC_KEY in the Action environment.',
  ].join('\n') + '\n');
}

try {
  const options = parseArgs(process.argv.slice(2));
  if (options.help) {
    printHelp();
  } else if (options.generateKeypair) {
    const { privateKey, publicKey } = generateKeyPairSync('ed25519', {
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
      publicKeyEncoding: { type: 'spki', format: 'pem' },
    });
    process.stdout.write(`LICENSE_PUBLIC_KEY (configure as an Actions variable):\n${publicKey}\n`);
    process.stdout.write(`\nPrivate signing key (store offline):\n${privateKey}`);
  } else {
    if (!options.id) throw new Error('--id is required.');
    const privateKeyText = process.env.CODEGATE_LICENSE_PRIVATE_KEY
      ?? (options['private-key'] ? readFileSync(options['private-key'], 'utf8') : '');
    if (!privateKeyText) throw new Error('Set CODEGATE_LICENSE_PRIVATE_KEY or pass --private-key.');
    if (options.expires && !Number.isFinite(Date.parse(options.expires))) {
      throw new Error('--expires must be a valid date.');
    }
    if (options.repo && !/^[^/\s]+\/[^/\s]+$/.test(options.repo)) {
      throw new Error('--repo must use owner/name format.');
    }

    const payload = {
      version: 1,
      id: options.id,
      ...(options.repo ? { repo: options.repo } : {}),
      ...(options.expires ? { expiresAt: new Date(options.expires).toISOString() } : {}),
    };
    const payloadPart = Buffer.from(JSON.stringify(payload)).toString('base64url');
    const signaturePart = sign(null, Buffer.from(payloadPart, 'ascii'), createPrivateKey(privateKeyText)).toString('base64url');
    process.stdout.write(`${payloadPart}.${signaturePart}\n`);
  }
} catch (error) {
  const message = error instanceof Error ? error.message : String(error);
  process.stderr.write(`license-keys: ${message}\n`);
  process.exitCode = 2;
}
