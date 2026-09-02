// src/connectors/credentialVault.ts
// AES-256-GCM encryption for credential storage

import crypto from 'crypto';
import { db } from '../lib/db';

const ALGORITHM = 'aes-256-gcm';
const KEY_LEN = 32;

function getEncryptionKey(): Buffer {
  if (process.env.NODE_ENV === 'production' && !process.env.CREDENTIAL_ENCRYPTION_KEY) {
    throw new Error('CRITICAL SECURITY ERROR: CREDENTIAL_ENCRYPTION_KEY must be set in production environments.');
  }
  const key = process.env.CREDENTIAL_ENCRYPTION_KEY || 'default-dev-key-change-in-production!!';
  return crypto.scryptSync(key, 'flowforge-salt', KEY_LEN);
}

export function encryptCredential(data: Record<string, unknown>): string {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const plaintext = JSON.stringify(data);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  // Store as: iv:authTag:encrypted (all hex)
  return `${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptCredential(stored: string): Record<string, unknown> {
  const key = getEncryptionKey();
  const [ivHex, authTagHex, encryptedHex] = stored.split(':');
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');
  const encrypted = Buffer.from(encryptedHex, 'hex');
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return JSON.parse(decrypted.toString('utf8'));
}

export async function getCredentialData(credentialId: string, tenantId: string): Promise<Record<string, unknown>> {
  const cred = await db.credential.findFirst({ where: { id: credentialId, tenantId } });
  if (!cred) throw new Error(`Credential ${credentialId} not found`);
  return decryptCredential(cred.data);
}

export async function loadCredentialsForNode(
  credentialId: string | undefined,
  tenantId: string
): Promise<Record<string, any>> {
  if (!credentialId) return {};
  try {
    return await getCredentialData(credentialId, tenantId);
  } catch {
    return {};
  }
}
