import crypto from 'node:crypto';
import { hash as argon2Hash, verify as argon2Verify, Algorithm } from '@node-rs/argon2';

const LEGACY_SCRYPT_PREFIX = '$legacy-scrypt$';

/**
 * Formats an existing SQLite scrypt (salt, hash) pair into a single self-describing
 * credential string stored in PostgreSQL `users.password_hash` without plaintext access.
 */
export function encodeLegacyScryptCredential(saltHex: string, hashHex: string): string {
  return `${LEGACY_SCRYPT_PREFIX}${saltHex}$${hashHex}`;
}

/**
 * Hashes new/upgraded passwords strictly using Argon2id.
 */
export async function hashPasswordArgon2id(plainPassword: string): Promise<string> {
  return argon2Hash(plainPassword, {
    algorithm: Algorithm.Argon2id,
    memoryCost: 19456,
    timeCost: 2,
    parallelism: 1,
  });
}

export interface PasswordVerificationOutcome {
  valid: boolean;
  needsUpgradeToArgon2id: boolean;
  upgradedHash?: string;
}

/**
 * Verifies either Argon2id hashes or migrated legacy SQLite scrypt hashes.
 * When a legacy scrypt login succeeds, transparently returns an Argon2id hash so
 * the caller can persist the upgrade without invalidating any existing account.
 */
export async function verifyAndUpgradePassword(
  plainPassword: string,
  storedHash: string | null | undefined,
): Promise<PasswordVerificationOutcome> {
  if (!storedHash || !plainPassword) {
    return { valid: false, needsUpgradeToArgon2id: false };
  }

  if (storedHash.startsWith(LEGACY_SCRYPT_PREFIX)) {
    const rest = storedHash.slice(LEGACY_SCRYPT_PREFIX.length);
    const parts = rest.split('$');
    if (parts.length !== 2) {
      return { valid: false, needsUpgradeToArgon2id: false };
    }
    const [saltHex, expectedHex] = parts;
    const derived = crypto.scryptSync(plainPassword, saltHex, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (derived.length !== expected.length || !crypto.timingSafeEqual(derived, expected)) {
      return { valid: false, needsUpgradeToArgon2id: false };
    }
    const upgradedHash = await hashPasswordArgon2id(plainPassword);
    return {
      valid: true,
      needsUpgradeToArgon2id: true,
      upgradedHash,
    };
  }

  try {
    const valid = await argon2Verify(storedHash, plainPassword);
    return { valid, needsUpgradeToArgon2id: false };
  } catch {
    return { valid: false, needsUpgradeToArgon2id: false };
  }
}
