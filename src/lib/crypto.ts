import crypto from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH = 12; // 96-bit nonce recommended for GCM
const AUTH_TAG_LENGTH = 16;
const VERSION_PREFIX = 'enc:v1:';

/**
 * Resolves the 32-byte symmetric encryption key from FIELD_ENCRYPTION_KEY.
 * In development/test, falls back to a deterministic dev-only key if unset
 * (never permitted in production).
 */
function getEncryptionKey(): Buffer {
  const hexKey = process.env.FIELD_ENCRYPTION_KEY;
  if (hexKey) {
    if (!/^[0-9a-fA-F]{64}$/.test(hexKey)) {
      throw new Error('FIELD_ENCRYPTION_KEY must be a 64-character hex string (32 bytes).');
    }
    return Buffer.from(hexKey, 'hex');
  }

  if (process.env.NODE_ENV === 'production') {
    throw new Error('FIELD_ENCRYPTION_KEY is required in production.');
  }

  // Dev/test fallback so local builds and unit tests work without secrets
  return crypto.createHash('sha256').update('medirefill-dev-only-key').digest();
}

/**
 * Encrypts a sensitive string field at rest using AES-256-GCM.
 * Returns empty string for empty/nullish inputs to keep optional fields clean.
 */
export function encryptField(plaintext: string | null | undefined): string {
  if (!plaintext) return '';
  if (plaintext.startsWith(VERSION_PREFIX)) return plaintext;

  const key = getEncryptionKey();
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH,
  });

  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  // Format: enc:v1:<iv_b64>:<tag_b64>:<ciphertext_b64>
  return `${VERSION_PREFIX}${iv.toString('base64')}:${authTag.toString('base64')}:${encrypted.toString('base64')}`;
}

/**
 * Decrypts a value produced by encryptField().
 * Safely returns legacy plaintext strings untouched if not prefixed.
 */
export function decryptField(payload: string | null | undefined): string {
  if (!payload) return '';
  if (!payload.startsWith(VERSION_PREFIX)) return payload;

  const parts = payload.slice(VERSION_PREFIX.length).split(':');
  if (parts.length !== 3) {
    throw new Error('Malformed encrypted field payload.');
  }

  const [ivB64, tagB64, dataB64] = parts;
  const key = getEncryptionKey();
  const iv = Buffer.from(ivB64, 'base64');
  const authTag = Buffer.from(tagB64, 'base64');
  const encrypted = Buffer.from(dataB64, 'base64');

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv, {
    authTagLength: AUTH_TAG_LENGTH,
  });
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
  return decrypted.toString('utf8');
}

/**
 * Produces a non-reversible SHA-256 hash for anonymous tracking / dedup keys
 * without exposing raw emails, phone numbers, or medicine names in logs.
 */
export function hashIdentifier(value: string): string {
  return crypto.createHash('sha256').update(value.trim().toLowerCase()).digest('hex').slice(0, 16);
}
