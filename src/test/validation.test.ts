import { describe, expect, it } from 'vitest';
import {
  validateEmail,
  validateLoginForm,
  validatePassword,
} from '../utils/validation';

describe('Login validation helpers', () => {
  it('requires email address', () => {
    expect(validateEmail('')).toBe('Email address is required.');
    expect(validateEmail('   ')).toBe('Email address is required.');
  });

  it('rejects malformed email addresses', () => {
    expect(validateEmail('invalid-email')).toBe(
      'Please enter a valid company email address.',
    );
    expect(validateEmail('user@domain')).toBe(
      'Please enter a valid company email address.',
    );
  });

  it('accepts valid company email addresses', () => {
    expect(validateEmail('alex.morgan@brightgridglobal.com')).toBeUndefined();
  });

  it('requires password and enforces minimum 8 characters', () => {
    expect(validatePassword('')).toBe('Password is required.');
    expect(validatePassword('short')).toBe(
      'Password must be at least 8 characters long.',
    );
    expect(validatePassword('SecurePass#2026')).toBeUndefined();
  });

  it('returns combined field errors from validateLoginForm', () => {
    expect(validateLoginForm('', '123')).toEqual({
      email: 'Email address is required.',
      password: 'Password must be at least 8 characters long.',
    });
    expect(
      validateLoginForm('ceo@brightgridglobal.com', 'StrongPass!9'),
    ).toEqual({});
  });
});
