import crypto from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  encodeLegacyScryptCredential,
  hashPasswordArgon2id,
  verifyAndUpgradePassword,
} from '../src/utils/password.js';

describe('Authentication Migration Compatibility (SQLite scrypt -> PostgreSQL Argon2id)', () => {
  it('verifies migrated SQLite scrypt hashes and signals transparent upgrade to Argon2id', async () => {
    // Reproduces exact server/utils/crypto.ts scrypt hashing
    const saltHex = crypto.randomBytes(16).toString('hex');
    const hashHex = crypto.scryptSync('Employee@2026', saltHex, 64).toString('hex');
    const migratedStoredHash = encodeLegacyScryptCredential(saltHex, hashHex);

    const badRes = await verifyAndUpgradePassword('WrongPassword', migratedStoredHash);
    expect(badRes.valid).toBe(false);
    expect(badRes.needsUpgradeToArgon2id).toBe(false);

    const okRes = await verifyAndUpgradePassword('Employee@2026', migratedStoredHash);
    expect(okRes.valid).toBe(true);
    expect(okRes.needsUpgradeToArgon2id).toBe(true);
    expect(okRes.upgradedHash?.startsWith('$argon2id$')).toBe(true);

    // Subsequent login with the upgraded Argon2id hash works directly with no re-upgrade needed
    const postUpgrade = await verifyAndUpgradePassword('Employee@2026', okRes.upgradedHash);
    expect(postUpgrade.valid).toBe(true);
    expect(postUpgrade.needsUpgradeToArgon2id).toBe(false);
  });

  it('verifies native Argon2id hashes directly and rejects empty hashes', async () => {
    const freshHash = await hashPasswordArgon2id('Executive@2026');
    expect(freshHash.startsWith('$argon2id$')).toBe(true);

    const ok = await verifyAndUpgradePassword('Executive@2026', freshHash);
    expect(ok.valid).toBe(true);
    expect(ok.needsUpgradeToArgon2id).toBe(false);

    const empty = await verifyAndUpgradePassword('anything', null);
    expect(empty.valid).toBe(false);
  });
});
