import type { AuthErrorDto } from '@/platform/bindings/errors';

export const isAuthValidationError = (error: AuthErrorDto) =>
  error.code === 'INVALID_USERNAME_CHARS' ||
  error.code === 'INVALID_USERNAME_LENGTH' ||
  error.code === 'ACCOUNT_ALREADY_EXISTS';
