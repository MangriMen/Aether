import { describe, expect, it } from 'vitest';

import type { Instance } from '@/features/instance';

import {
  hooksSettingsValuesToEditInstanceSettings,
  javaAndMemorySettingsValuesToEditInstanceSettings,
  windowSettingsValuesToEditInstanceSettings,
} from '../instanceSettingsConverter';

const instance = {
  window: {
    isActive: true,
    data: { forceFullscreen: true, gameResolution: [1280, 720] },
  },
} as Instance;

describe('windowSettingsValuesToEditInstanceSettings', () => {
  it.each([
    [
      'keeps fullscreen when only the resolution changes',
      { resolution: { width: 1920, height: 1080 } },
      { window: { forceFullscreen: true, gameResolution: [1920, 1080] } },
    ],
    [
      'keeps the resolution when only fullscreen changes',
      { forceFullscreen: false },
      { window: { forceFullscreen: false, gameResolution: [1280, 720] } },
    ],
    [
      'sends the override flag alone',
      { overrideWindowSettings: false },
      { overrideWindowSettings: false },
    ],
  ])('%s', (_, values, expected) => {
    expect(
      windowSettingsValuesToEditInstanceSettings(values, instance),
    ).toEqual(expected);
  });
});

describe('javaAndMemorySettingsValuesToEditInstanceSettings', () => {
  it('splits the launch arguments and sends the override flags', () => {
    expect(
      javaAndMemorySettingsValuesToEditInstanceSettings({
        launchArgs: '-Xss1M -Dfoo=bar',
        overrideLaunchArgs: true,
        overrideMemory: false,
        overrideEnvVars: false,
      }),
    ).toEqual({
      launchArgs: ['-Xss1M', '-Dfoo=bar'],
      overrideLaunchArgs: true,
      overrideMemory: false,
      overrideEnvVars: false,
    });
  });
});

describe('hooksSettingsValuesToEditInstanceSettings', () => {
  it('sends only the hooks that changed, an emptied one included', () => {
    expect(hooksSettingsValuesToEditInstanceSettings({ wrapper: '' })).toEqual({
      hooks: { wrapper: '' },
    });
  });
});
