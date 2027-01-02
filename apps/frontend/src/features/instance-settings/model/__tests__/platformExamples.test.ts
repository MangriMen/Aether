import * as i18n from '@solid-primitives/i18n';
import { describe, expect, it } from 'vitest';

import { enDictionary, ruDictionary } from '@/shared/i18n';

import { getExampleKeys } from '../platformExamples';

const WINDOWS_ONLY = /cmd|C:\\|\.exe|\.bat/;

const textsOf = (platform: 'windows' | 'linux' | 'macos') => {
  const { variables, command, commandHelp } = getExampleKeys(platform);

  return [enDictionary, ruDictionary].flatMap((raw) => {
    const dictionary = i18n.flatten(raw);

    return [variables, command, commandHelp].map((key) => dictionary[key]);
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

  it('should_show_the_java_folder_of_macos_on_macos', () => {
    const texts = textsOf('macos');

    expect(texts).not.toContain(undefined);
    expect(texts.join()).toContain('/Library/Java/JavaVirtualMachines/');
    expect(texts.join()).not.toContain('/usr/lib/jvm');
    expect(texts.join()).not.toMatch(WINDOWS_ONLY);
  });
});
