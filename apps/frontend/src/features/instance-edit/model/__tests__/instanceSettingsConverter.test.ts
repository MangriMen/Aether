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
  it('keeps fullscreen when only the resolution changes', () => {
    expect(
      windowSettingsValuesToEditInstanceSettings(
        { resolution: { width: 1920, height: 1080 } },
        instance,
      ),
    ).toEqual({
      window: { forceFullscreen: true, gameResolution: [1920, 1080] },
    });
  });

  it('keeps the resolution when only fullscreen changes', () => {
    expect(
      windowSettingsValuesToEditInstanceSettings(
        { forceFullscreen: false },
        instance,
      ),
    ).toEqual({
      window: { forceFullscreen: false, gameResolution: [1280, 720] },
    });
  });

  it('sends the override flag alone', () => {
    expect(
      windowSettingsValuesToEditInstanceSettings(
        { overrideWindowSettings: false },
        instance,
      ),
    ).toEqual({ overrideWindowSettings: false });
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
