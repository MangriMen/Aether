import { describe, expect, it } from 'vitest';

import { enDictionary, ruDictionary } from '..';

const flatten = (value: unknown, prefix = ''): string[] =>
  value !== null && typeof value === 'object'
    ? Object.entries(value).flatMap(([k, v]) =>
        flatten(v, prefix ? `${prefix}.${k}` : k),
      )
    : [prefix];

const collectStrings = (value: unknown): string[] => {
  if (typeof value === 'string') {
    return [value];
  }

  if (value !== null && typeof value === 'object') {
    return Object.values(value).flatMap(collectStrings);
  }

  return [];
};

/** Every text with its dotted key. */
const leaves = (value: unknown, prefix = ''): [string, string][] =>
  value !== null && typeof value === 'object'
    ? Object.entries(value).flatMap(([k, v]) =>
        leaves(v, prefix ? `${prefix}.${k}` : k),
      )
    : [[prefix, String(value)]];

/** The names of the `{{…}}` parameters of a text, each once, in one order. */
const paramsOf = (text: string): string[] =>
  [
    ...new Set([...text.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((m) => m[1]!)),
  ].sort();

describe('dictionary parity', () => {
  it('en and ru have the same keys', () => {
    const en = new Set(flatten(enDictionary));
    const ru = new Set(flatten(ruDictionary));

    expect({
      missingInRu: [...en].filter((k) => !ru.has(k)),
      missingInEn: [...ru].filter((k) => !en.has(k)),
    }).toEqual({ missingInRu: [], missingInEn: [] });
  });

  it('should_take_the_same_parameters_in_en_and_ru', () => {
    const ru = new Map(leaves(ruDictionary));

    expect(
      leaves(enDictionary)
        .map(([key, text]) => ({
          key,
          en: paramsOf(text),
          ru: paramsOf(ru.get(key) ?? ''),
        }))
        .filter(({ en, ru }) => en.join() !== ru.join()),
    ).toEqual([]);
  });

  // Code outside a component formats with the language of the dictionary it was given.
  it('should_name_its_own_language_in_each_dictionary', () => {
    expect(enDictionary.common.localeCode).toBe('en');
    expect(ruDictionary.common.localeCode).toBe('ru');
  });

  it('should_not_contain_invisible_characters_when_dictionaries_are_loaded', () => {
    const invisible = /[​-‍﻿]/;
    const offenders = [enDictionary, ruDictionary].flatMap((dictionary) =>
      collectStrings(dictionary).filter((value) => invisible.test(value)),
    );

    expect(offenders).toEqual([]);
  });
});
