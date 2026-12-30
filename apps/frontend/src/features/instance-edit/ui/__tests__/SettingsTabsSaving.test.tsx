import { flush } from 'solid-js';
import { describe, expect, it, vi } from 'vitest';

import type { Instance } from '@/features/instance';
import type { DefaultInstanceSettings } from '@/features/instance-defaults';
import type * as Ipc from '@/platform/ipc';

import { setupQueryTest } from '@/test/queryTest';
import { letMutationsRun, waitUntil } from '@/test/waitUntil';

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    settingsCommands: {
      ...original.settingsCommands,
      getMaxRam: () => Promise.resolve({ totalMemory: '17179869184' }),
    },
  };
});
vi.mock('@tauri-apps/api/window', () => ({
  currentMonitor: () => Promise.resolve(null),
}));
vi.mock('@tauri-apps/plugin-os', () => ({ platform: () => 'windows' }));

import { HooksTab } from '../HooksTab';
import { JavaAndMemoryTab } from '../JavaAndMemoryTab';
import { WindowTab } from '../WindowTab';

const { mount } = setupQueryTest();

const DEFAULTS: DefaultInstanceSettings = {
  launchArgs: ['-Xdefault'],
  envVars: [['DEFAULT', '1']],
  memory: { maximum: 1024 },
  window: { forceFullscreen: false, gameResolution: [800, 600] },
  hooks: { preLaunch: 'default-pre', wrapper: '', postExit: '' },
};

const instanceWith = (isActive: boolean) =>
  ({
    id: 'one',
    launchArgs: { isActive, data: ['-Xss1M', '-Dname=a b'] },
    envVars: { isActive, data: [['FOO', 'bar']] },
    memory: { isActive, data: { maximum: 4096 } },
    window: {
      isActive,
      data: { forceFullscreen: false, gameResolution: [1280, 720] },
    },
    hooks: {
      isActive,
      data: { preLaunch: 'pre', wrapper: 'wrap', postExit: 'post' },
    },
  }) as unknown as Instance;

const render = (
  Tab: typeof JavaAndMemoryTab | typeof HooksTab | typeof WindowTab,
  isActive: boolean,
) => {
  const editInstance = vi.fn(() => Promise.resolve());

  mount(() => (
    <Tab
      instance={instanceWith(isActive)}
      defaultSettings={DEFAULTS}
      editInstance={editInstance}
    />
  ));

  return editInstance;
};

const labelled = (text: string) => {
  const label = [...document.querySelectorAll('label')].find(
    (item) => item.textContent.trim() === text,
  );

  expect(label, `No label ${text}`).toBeDefined();

  return label!;
};

const byName = (name: string) =>
  document.querySelector<HTMLInputElement>(`input[aria-label="${name}"]`) ??
  (document.getElementById(labelled(name).htmlFor) as HTMLInputElement);

const type = (input: HTMLInputElement, value: string) => {
  input.value = value;
  input.dispatchEvent(new InputEvent('input', { bubbles: true }));
  flush();
};

const leave = (input: HTMLInputElement) =>
  input.dispatchEvent(new FocusEvent('blur'));

async function expectSent(
  editInstance: ReturnType<typeof render>,
  edit: object,
) {
  await waitUntil(() => {
    expect(editInstance).toHaveBeenCalledExactlyOnceWith({ id: 'one', edit });
  });
}

const HOOK_FIELDS = {
  preLaunch: 'Runs before the game starts',
  wrapper: 'Wrapper command for launching Minecraft',
  postExit: 'Runs after the game closes',
} as const;

describe('JavaAndMemoryTab saving', () => {
  it('shows the values of the instance when they override the defaults', () => {
    render(JavaAndMemoryTab, true);

    expect(byName('Memory allocation').value).toBe('4096');
    expect(byName('Java arguments').value).toBe('-Xss1M "-Dname=a b"');
    expect(byName('Environment variables').value).toBe('FOO=bar');
  });

  it('shows the defaults, not editable, when nothing is overridden', () => {
    render(JavaAndMemoryTab, false);

    for (const [name, value] of [
      ['Memory allocation', '1024'],
      ['Java arguments', '-Xdefault'],
      ['Environment variables', 'DEFAULT=1'],
    ] as const) {
      expect(byName(name).value).toBe(value);
      expect(byName(name).disabled).toBe(true);
    }
  });

  it('brings the own value back when the override is unchecked and checked again', async () => {
    render(JavaAndMemoryTab, true);
    const checkbox = labelled('Custom arguments');

    checkbox.click();
    await waitUntil(() => {
      expect(byName('Java arguments').value).toBe('-Xdefault');
    });

    checkbox.click();
    await waitUntil(() => {
      expect(byName('Java arguments').value).toBe('-Xss1M "-Dname=a b"');
    });
    expect(byName('Java arguments').disabled).toBe(false);
  });

  it.each([
    ['Custom memory settings', 'overrideMemory'],
    ['Custom arguments', 'overrideLaunchArgs'],
    ['Custom environment variables', 'overrideEnvVars'],
  ])('saves "%s" as %s alone', async (label, key) => {
    const editInstance = render(JavaAndMemoryTab, false);

    labelled(label).click();

    await expectSent(editInstance, { [key]: true });
  });

  it('saves the typed arguments split, on leaving the field', async () => {
    const editInstance = render(JavaAndMemoryTab, true);
    const input = byName('Java arguments');

    type(input, '-Xss2M "-Da=b c"');
    expect(editInstance).not.toHaveBeenCalled();
    leave(input);

    await expectSent(editInstance, { launchArgs: ['-Xss2M', '-Da=b c'] });
  });

  it('saves the typed variables as pairs, on leaving the field', async () => {
    const editInstance = render(JavaAndMemoryTab, true);
    const input = byName('Environment variables');

    type(input, 'A=1; B=two words');
    leave(input);

    await expectSent(editInstance, {
      envVars: [
        ['A', '1'],
        ['B', 'two words'],
      ],
    });
  });

  it('saves the typed memory', async () => {
    const editInstance = render(JavaAndMemoryTab, true);
    const input = byName('Memory allocation');

    type(input, '2048');
    leave(input);

    await expectSent(editInstance, { memory: { maximum: 2048 } });
  });

  it('saves nothing for fields left unchanged or unreadable', async () => {
    const editInstance = render(JavaAndMemoryTab, true);
    const env = byName('Environment variables');

    leave(byName('Java arguments'));
    leave(env);
    // The blur validates before deciding: let it finish before typing on.
    await letMutationsRun();
    type(env, 'no assignment');
    leave(env);
    await letMutationsRun();

    expect(editInstance).not.toHaveBeenCalled();
  });
});

describe('HooksTab saving', () => {
  it('shows the commands of the instance, editable, when overridden', () => {
    render(HooksTab, true);
    expect(byName(HOOK_FIELDS.wrapper).value).toBe('wrap');
    expect(byName(HOOK_FIELDS.wrapper).disabled).toBe(false);
  });

  it('shows the default commands, not editable, when not overridden', () => {
    render(HooksTab, false);

    expect(byName(HOOK_FIELDS.preLaunch).value).toBe('default-pre');
    expect(byName(HOOK_FIELDS.preLaunch).disabled).toBe(true);
  });

  it('saves the override checkbox alone', async () => {
    const editInstance = render(HooksTab, false);

    labelled('Custom launch hooks').click();

    await expectSent(editInstance, { overrideHooks: true });
  });

  it.each(Object.entries(HOOK_FIELDS))(
    'saves only the %s command, trimmed, on leaving its field',
    async (key, label) => {
      const editInstance = render(HooksTab, true);
      const input = byName(label);

      type(input, '  echo new  ');
      leave(input);

      await expectSent(editInstance, { hooks: { [key]: 'echo new' } });
    },
  );
});

describe('WindowTab saving', () => {
  it('saves the override checkbox alone', async () => {
    const editInstance = render(WindowTab, false);

    labelled('Custom window settings').click();

    await expectSent(editInstance, { overrideWindowSettings: true });
  });

  it('saves the typed height with the rest of the window settings', async () => {
    const editInstance = render(WindowTab, true);
    const height = byName('Window height');

    expect(byName('Window width').value).toBe('1280');
    type(height, '900');
    leave(height);

    await expectSent(editInstance, {
      window: { forceFullscreen: false, gameResolution: [1280, 900] },
    });
  });
});
