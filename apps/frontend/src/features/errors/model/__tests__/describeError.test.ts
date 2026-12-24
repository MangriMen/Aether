import { describe, expect, it } from 'vitest';

import type { TFunction } from '@/shared/i18n';

import { describeError } from '../describeError';

const t = ((key: string) => `t:${key}`) as unknown as TFunction;

const launcherError = {
  type: 'application',
  payload: { code: 'INTERNAL', payload: {} },
};

describe('describeError', () => {
  it('should_translate_a_launcher_error_even_when_a_fallback_is_given', () => {
    expect(describeError(launcherError, t, 'fallback')).toBe(
      't:errors.application.INTERNAL',
    );
  });

  it('should_show_an_error_that_only_looks_like_a_launcher_one_as_it_is', () => {
    expect(describeError({ type: 'x', payload: null }, t)).toContain(
      '"payload": null',
    );
  });

  it('should_say_the_fallback_for_any_other_error', () => {
    expect(describeError(new Error('raw'), t, 'fallback')).toBe('fallback');
  });

  it('should_show_the_raw_text_without_a_fallback', () => {
    expect(describeError(new Error('raw'), t)).toBe('raw');
    expect(describeError('raw', t)).toBe('raw');
    expect(describeError({ a: 1 }, t)).toBe('{\n  "a": 1\n}');
    expect(describeError(undefined, t)).toBe('undefined');
  });

  it('should_not_throw_for_an_error_that_cannot_be_serialized', () => {
    const cyclic: Record<string, unknown> = {};
    cyclic.self = cyclic;

    expect(describeError(cyclic, t)).toBe('[object Object]');
    expect(describeError(1n, t)).toBe('1');
  });
});
