import { verify } from 'node:crypto';

interface LicensePayload {
  version: 1;
  id: string;
  repo?: string;
  expiresAt?: string;
}

export interface LicenseValidationResult {
  valid: boolean;
  id?: string;
  expiresAt?: string;
  reason?: string;
}

/** Verify a compact Ed25519-signed license without network access. */
export function validateLicenseKey(
  licenseKey: string,
  publicKey: string,
  expectedRepository?: string,
  now = new Date()
): LicenseValidationResult {
  try {
    const [payloadPart, signaturePart, extra] = licenseKey.split('.');
    if (!payloadPart || !signaturePart || extra !== undefined) {
      return { valid: false, reason: 'License key format is invalid.' };
    }

    const signature = Buffer.from(signaturePart, 'base64url');
    const isValidSignature = verify(
      null,
      Buffer.from(payloadPart, 'ascii'),
      publicKey.replaceAll('\\n', '\n'),
      signature
    );
    if (!isValidSignature) return { valid: false, reason: 'License signature is invalid.' };

    const payload = JSON.parse(Buffer.from(payloadPart, 'base64url').toString('utf8')) as Partial<LicensePayload>;
    if (payload.version !== 1 || typeof payload.id !== 'string' || payload.id.length === 0) {
      return { valid: false, reason: 'License payload is invalid.' };
    }
    if (payload.expiresAt && (!Number.isFinite(Date.parse(payload.expiresAt)) || Date.parse(payload.expiresAt) < now.getTime())) {
      return { valid: false, id: payload.id, expiresAt: payload.expiresAt, reason: 'License has expired.' };
    }
    if (payload.repo && expectedRepository && payload.repo.toLowerCase() !== expectedRepository.toLowerCase()) {
      return { valid: false, id: payload.id, expiresAt: payload.expiresAt, reason: 'License is for a different repository.' };
    }

    return { valid: true, id: payload.id, expiresAt: payload.expiresAt };
  } catch {
    return { valid: false, reason: 'License key could not be verified.' };
  }
}
