import { flush } from 'solid-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Ipc from '@/platform/ipc';

import { setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

import type { DefaultInstanceSettings } from '../../model/defaultInstanceSettings';

const edit = vi.hoisted(() => vi.fn());

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    settingsCommands: {
      ...original.settingsCommands,
      editDefaultInstanceSettings: edit,
      getMaxRam: () => Promise.resolve({ totalMemory: '17179869184' }),
    },
  };
});
vi.mock('@tauri-apps/plugin-os', () => ({ platform: () => 'windows' }));

import { HooksSettings } from '../HooksSettings';
import { JavaAndMemorySettings } from '../JavaAndMemorySettings';

const { mount } = setupQueryTest();

const STORED: DefaultInstanceSettings = {
  launchArgs: ['-Xss1M', '-Dname=a b'],
  envVars: [['FOO', 'bar']],
  memory: { maximum: 4096 },
  window: { forceFullscreen: false, gameResolution: [1280, 720] },
  hooks: { preLaunch: 'pre', wrapper: 'wrap', postExit: 'post' },
};

beforeEach(() => {
  edit.mockReset().mockResolvedValue(STORED);
});

const byName = (name: string) => {
  const named = document.querySelector<HTMLInputElement>(
    `input[aria-label="${name}"]`,
  );
  const label = [...document.querySelectorAll('label')].find(
    (item) => item.textContent.trim() === name,
  );

  return named ?? (document.getElementById(label!.htmlFor) as HTMLInputElement);
};

const save = (name: string, value: string) => {
  const input = byName(name);

  input.value = value;
  input.dispatchEvent(new InputEvent('input', { bubbles: true }));
  flush();
  input.dispatchEvent(new FocusEvent('blur'));
};

const sent = (dto: object) =>
  waitUntil(() => {
    expect(edit).toHaveBeenCalledTimes(1);
    expect(edit.mock.calls[0]![0]).toEqual(dto);
  });

describe('default Java and memory settings', () => {
  it('shows the stored values', () => {
    mount(() => <JavaAndMemorySettings settings={STORED} />);

    expect(byName('Memory allocation').value).toBe('4096');
    expect(byName('Java arguments').value).toBe('-Xss1M "-Dname=a b"');
    expect(byName('Environment variables').value).toBe('FOO=bar');
  });

  it.each([
    ['Memory allocation', '2048', { memory: { maximum: 2048 } }],
    ['Java arguments', '-Xa "-Db=c d"', { launchArgs: ['-Xa', '-Db=c d'] }],
    ['Environment variables', 'A=1', { envVars: [['A', '1']] }],
  ])('saves a changed "%s" alone', async (name, value, dto) => {
    mount(() => <JavaAndMemorySettings settings={STORED} />);

    save(name, value);

    await sent(dto);
  });
});

describe('default launch hooks', () => {
  it.each([
    ['Runs before the game starts', 'preLaunch'],
    ['Wrapper command for launching Minecraft', 'wrapper'],
    ['Runs after the game closes', 'postExit'],
  ])('saves a changed "%s" as %s alone', async (name, key) => {
    mount(() => <HooksSettings settings={STORED} />);

    save(name, 'echo new');

    await sent({ hooks: { [key]: 'echo new' } });
  });
});
