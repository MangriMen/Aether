import { describe, expect, it } from 'vitest';

import type { DefaultInstanceSettings } from '../defaultInstanceSettings';

import { windowSettingsValuesToEditDefaultInstanceSettings } from '../defaultInstanceSettingsConverter';

const settings: DefaultInstanceSettings = {
  launchArgs: [],
  envVars: [],
  memory: { maximum: 2048 },
  window: { forceFullscreen: true, gameResolution: [1280, 720] },
  hooks: { preLaunch: '', wrapper: '', postExit: '' },
};

describe('windowSettingsValuesToEditDefaultInstanceSettings', () => {
  it.each([
    [
      'keeps fullscreen when only the resolution changes',
      { resolution: { width: 1920, height: 1080 } },
      { window: { forceFullscreen: true, gameResolution: [1920, 1080] } },
    ],
    [
      'saves fullscreen when it changes alone',
      { forceFullscreen: false },
      { window: { forceFullscreen: false, gameResolution: [1280, 720] } },
    ],
    ['returns an empty edit when nothing changed', {}, {}],
  ])('%s', (_, values, expected) => {
    expect(
      windowSettingsValuesToEditDefaultInstanceSettings(values, settings),
    ).toEqual(expected);
  });
});
