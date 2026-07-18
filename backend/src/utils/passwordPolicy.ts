import type { Settings } from '@admin/shared';
import { ValidationError } from './errors';

/**
 * Validate a plain-text password against the policy stored in system settings.
 *
 * Reads:
 *   - settings.auth.passwordMinLength   (default: 8)
 *   - settings.auth.passwordRequireUppercase
 *   - settings.auth.passwordRequireNumber
 *
 * Throws a ValidationError with a `password` field-error array listing every
 * failing constraint.  If no constraints are violated the function returns
 * normally.  Call this BEFORE hashing.
 */
export function validatePasswordPolicy(
  password: string,
  settings: Pick<Settings, 'auth'>,
): void {
  const { auth } = settings;
  const minLength = auth.passwordMinLength ?? 8;
  const requireUpper = auth.passwordRequireUppercase ?? false;
  const requireNumber = auth.passwordRequireNumber ?? false;

  const errors: string[] = [];

  if (password.length < minLength) {
    errors.push(`Must be at least ${minLength} characters long`);
  }
  if (requireUpper && !/[A-Z]/.test(password)) {
    errors.push('Must contain at least one uppercase letter');
  }
  if (requireNumber && !/[0-9]/.test(password)) {
    errors.push('Must contain at least one number');
  }

  if (errors.length > 0) {
    throw new ValidationError('Password does not meet security requirements', {
      password: errors,
    });
  }
}
