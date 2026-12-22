import * as i18n from '@solid-primitives/i18n';
import { describe, expect, it } from 'vitest';

import type { Dictionary } from '../locales';

import en from '../en.json';
import {
  createI18nError,
  parseI18nError,
  translateFormError,
} from '../i18nError';

const dictionary: Dictionary = i18n.flatten(en);
const t = i18n.translator(() => dictionary, i18n.resolveTemplate);

describe('parseI18nError', () => {
  it('should return the key and values when the error was created by createI18nError', () => {
    const raw = createI18nError('errors.auth.INVALID_USERNAME_LENGTH', {
      min: 3,
      max: 16,
    });

    expect(parseI18nError(raw)).toEqual({
      key: 'errors.auth.INVALID_USERNAME_LENGTH',
      values: { min: 3, max: 16 },
    });
  });

  it('should return undefined when the text is not JSON', () => {
    expect(parseI18nError('plain message')).toBeUndefined();
  });

  it('should return undefined when the JSON has no string key', () => {
    expect(parseI18nError('{"key": 5}')).toBeUndefined();
    expect(parseI18nError('null')).toBeUndefined();
  });
});

describe('translateFormError', () => {
  it('translates a bare key', () => {
    expect(translateFormError(t, 'validation.pathRequired')).toBe(
      en.validation.pathRequired,
    );
  });

  it('fills the values into the text', () => {
    const message = createI18nError('errors.auth.INVALID_USERNAME_LENGTH', {
      min: 3,
      max: 16,
    });

    expect(translateFormError(t, message)).toBe(
      en.errors.auth.INVALID_USERNAME_LENGTH.replace('{{min}}', '3').replace(
        '{{max}}',
        '16',
      ),
    );
  });

  it('shows unknown text and the key of a group as they are', () => {
    expect(translateFormError(t, 'Already translated.')).toBe(
      'Already translated.',
    );
    expect(translateFormError(t, 'validation')).toBe('validation');
  });

  it('returns undefined without a message', () => {
    expect(translateFormError(t)).toBeUndefined();
  });
});
