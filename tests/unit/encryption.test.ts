import { describe, expect, it } from 'vitest';
import { decryptField, encryptField } from '@/lib/crypto';
import { logger } from '@/lib/logger';

describe('Health data encryption at rest & PHI-safe logging', () => {
  it('encrypts sensitive medicine fields with unique IVs and decrypts losslessly', () => {
    const plain = 'Amlodipine 5mg — 1 tab every morning';
    const c1 = encryptField(plain);
    const c2 = encryptField(plain);

    expect(c1).toMatch(/^enc:v1:/);
    expect(c1).not.toBe(plain);
    expect(c1).not.toBe(c2); // random 96-bit IV per encryption
    expect(decryptField(c1)).toBe(plain);
    expect(decryptField(c2)).toBe(plain);
  });

  it('rejects tampered ciphertext via GCM authentication tag', () => {
    const encrypted = encryptField('Thyronorm 50 mcg');
    const parts = encrypted.split(':');
    // Flip a character in ciphertext segment
    parts[4] = parts[4].slice(0, -2) + 'AA';
    expect(() => decryptField(parts.join(':'))).toThrow();
  });

  it('redacts medicine names, dosage, notes, and PII from log metadata', () => {
    const sanitized = logger.sanitizeMeta({
      userId: 'usr_123',
      brandName: 'Amlod-5',
      genericName: 'Amlodipine',
      dosageSchedule: '1 tablet daily',
      email: 'patient@example.com',
      count: 2,
    }) as Record<string, unknown>;

    expect(sanitized.userId).toBe('usr_123');
    expect(sanitized.count).toBe(2);
    expect(sanitized.brandName).toBe('[REDACTED_SENSITIVE]');
    expect(sanitized.genericName).toBe('[REDACTED_SENSITIVE]');
    expect(sanitized.dosageSchedule).toBe('[REDACTED_SENSITIVE]');
    expect(sanitized.email).toBe('[REDACTED_SENSITIVE]');
  });
});
