import * as i18n from '@solid-primitives/i18n';
import { describe, expect, it } from 'vitest';

import { enDictionary, ruDictionary } from '@/shared/i18n';

import { getExampleKeys } from '../platformExamples';

const WINDOWS_ONLY = /cmd|C:\\|\.exe|\.bat/;

const textsOf = (platform: 'windows' | 'linux') => {
  const { variables, hints } = getExampleKeys(platform);

  return [enDictionary, ruDictionary].flatMap((raw) => {
    const dictionary = i18n.flatten(raw);

    return [variables, ...hints].map((key) => dictionary[key]);
  });
};

describe('the examples of the game settings', () => {
  it('should_show_windows_paths_and_commands_on_windows', () => {
    expect(textsOf('windows').join()).toMatch(WINDOWS_ONLY);
  });

  it('should_show_none_of_them_on_linux', () => {
    const texts = textsOf('linux');

    expect(texts).not.toContain(undefined);
    expect(texts.join()).not.toMatch(WINDOWS_ONLY);
  });
});
