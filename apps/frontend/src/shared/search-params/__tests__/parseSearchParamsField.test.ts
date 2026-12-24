import { describe, expect, it } from 'vitest';

import {
  parseSearchParamToNumber,
  parseSearchParamToString,
  parseSearchParamToStringArray,
} from '../parseSearchParamsField';

describe('parseSearchParamToString', () => {
  it('should_take_only_a_single_value', () => {
    expect(parseSearchParamToString('a')).toBe('a');
    expect(parseSearchParamToString(['a', 'b'])).toBeUndefined();
    expect(parseSearchParamToString(undefined)).toBeUndefined();
  });
});

describe('parseSearchParamToNumber', () => {
  it('should_read_a_number', () => {
    expect(parseSearchParamToNumber('0')).toBe(0);
    expect(parseSearchParamToNumber('12')).toBe(12);
  });

  it('should_give_nothing_for_what_is_not_one', () => {
    expect(parseSearchParamToNumber('abc')).toBeUndefined();
    expect(parseSearchParamToNumber('')).toBeUndefined();
    expect(parseSearchParamToNumber(['1', '2'])).toBeUndefined();
    expect(parseSearchParamToNumber(undefined)).toBeUndefined();
  });
});

describe('parseSearchParamToStringArray', () => {
  it('should_read_one_value_and_several_alike', () => {
    expect(parseSearchParamToStringArray('a')).toEqual(['a']);
    expect(parseSearchParamToStringArray(['a', 'b'])).toEqual(['a', 'b']);
  });

  it('should_tell_an_absent_field_from_an_empty_one', () => {
    expect(parseSearchParamToStringArray(undefined)).toBeUndefined();
    expect(parseSearchParamToStringArray([])).toEqual([]);
  });
});
