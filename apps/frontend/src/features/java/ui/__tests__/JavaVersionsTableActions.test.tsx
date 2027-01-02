import { flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type * as Errors from '@/features/errors';
import type * as Ipc from '@/platform/ipc';

import { closeDialog, GlobalDialogRenderer } from '@/shared/dialogs';
import { button, group, isBlocked } from '@/test/dom';
import { setupQueryTest } from '@/test/queryTest';
import { letMutationsRun, waitUntil } from '@/test/waitUntil';

import type { Java } from '../../model/java';

const mocks = vi.hoisted(() => ({
  list: vi.fn<() => Promise<Java[]>>(),
  getActiveInstallations: vi.fn<() => Promise<number[]>>(),
  edit: vi.fn<(java: { majorVersion: number; path: string }) => unknown>(),
  remove: vi.fn<(majorVersion: number) => unknown>(),
  install: vi.fn<(params: { version: number; force: boolean }) => unknown>(),
  discover: vi.fn<() => Promise<Java[]>>(),
  testJre: vi.fn<(path: string) => Promise<Java>>(),
  open: vi.fn<() => Promise<string | null>>(),
  showError: vi.fn(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => {
  const original = await importOriginal<typeof Ipc>();

  return {
    ...original,
    javaCommands: {
      list: mocks.list,
      getActiveInstallations: mocks.getActiveInstallations,
      edit: mocks.edit,
      remove: mocks.remove,
      install: mocks.install,
      discover: mocks.discover,
      testJre: mocks.testJre,
    },
  };
});

vi.mock('@/features/errors', async (importOriginal) => ({
  ...(await importOriginal<typeof Errors>()),
  showError: mocks.showError,
}));

vi.mock('@tauri-apps/plugin-os', () => ({ platform: () => 'windows' }));
vi.mock('@tauri-apps/plugin-dialog', () => ({ open: mocks.open }));

import { JavaVersionsTable } from '../JavaVersionsTable';

const java = (majorVersion: number, path: string): Java => ({
  majorVersion,
  version: `${majorVersion}.0.1`,
  architecture: 'x64',
  path,
});

const { mount } = setupQueryTest();

// What the backend holds.
let installed: Java[] = [];

const save = (majorVersion: number, path: string) => {
  installed = [
    ...installed.filter((item) => item.majorVersion !== majorVersion),
    java(majorVersion, path),
  ];
};

beforeEach(() => {
  // jsdom has no layout: the dropdown trigger scrolls itself into view on a key press.
  Element.prototype.scrollIntoView = () => {};
  vi.clearAllMocks();
  installed = [java(17, 'C:/jdk-17/javaw.exe')];
  mocks.list.mockImplementation(async () => installed);
  mocks.getActiveInstallations.mockResolvedValue([]);
  mocks.edit.mockImplementation(async ({ majorVersion, path }) =>
    save(majorVersion, path),
  );
  mocks.remove.mockImplementation(async (majorVersion) => {
    installed = installed.filter((item) => item.majorVersion !== majorVersion);
  });
  mocks.install.mockImplementation(async ({ version }) =>
    save(version, `C:/installed-${version}/javaw.exe`),
  );
});

afterEach(() => {
  closeDialog('detect-java');
  flush();
});

const pathInput = (majorVersion: number) =>
  document.querySelector<HTMLInputElement>(
    `input[aria-label="Java ${majorVersion} path"]`,
  )!;

const showsPath = (majorVersion: number, path: string) =>
  waitUntil(() => expect(pathInput(majorVersion).value).toBe(path));

const mountTable = async () => {
  const view = mount(() => (
    <>
      <JavaVersionsTable />
      <GlobalDialogRenderer />
    </>
  ));

  await waitUntil(() =>
    expect(pathInput(17)?.value).toBe('C:/jdk-17/javaw.exe'),
  );

  return view;
};

const leaveWith = (majorVersion: number, value: string) => {
  const input = pathInput(majorVersion);

  input.value = value;
  input.dispatchEvent(new InputEvent('input', { bubbles: true }));
  flush();
  input.dispatchEvent(new FocusEvent('blur'));
};

const menuItems = () => [
  ...document.querySelectorAll<HTMLElement>('[role="menuitem"]'),
];

const openActions = async (majorVersion: number) => {
  document
    .querySelector(`button[aria-label="Actions for Java ${majorVersion}"]`)!
    .dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
    );
  await waitUntil(() => expect(menuItems()).not.toHaveLength(0));
};

const menuItem = (name: string) =>
  menuItems().find((item) => item.textContent.trim() === name)!;

const choose = async (majorVersion: number, name: string) => {
  await openActions(majorVersion);
  menuItem(name).dispatchEvent(
    new MouseEvent('pointerup', { bubbles: true, button: 0 }),
  );
  flush();
};

const dialog = () => document.querySelector<HTMLElement>('[role="dialog"]');

describe('JavaVersionsTable path', () => {
  it('removes the Java whose path is cleared', async () => {
    await mountTable();

    leaveWith(17, '  ');

    await waitUntil(() => expect(mocks.list).toHaveBeenCalledTimes(2));
    await showsPath(17, '');
    expect(mocks.remove.mock.calls[0]![0]).toBe(17);
    expect(mocks.edit).not.toHaveBeenCalled();
  });

  it('says nothing when the removed Java was already gone', async () => {
    mocks.remove.mockRejectedValue({
      type: 'java',
      payload: { code: 'NOT_FOUND' },
    });
    await mountTable();

    leaveWith(17, '');

    // The failed removal puts the saved path back.
    await showsPath(17, 'C:/jdk-17/javaw.exe');
    expect(mocks.showError).not.toHaveBeenCalled();
  });

  it('reports any other failure to remove', async () => {
    const err = new Error('locked');
    mocks.remove.mockRejectedValue(err);
    await mountTable();

    leaveWith(17, '');

    await waitUntil(() =>
      expect(mocks.showError).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ title: 'Failed to remove Java', err }),
      ),
    );
    await showsPath(17, 'C:/jdk-17/javaw.exe');
  });
});

describe('JavaVersionsTable actions', () => {
  it('installs the recommended Java over the version of the row', async () => {
    await mountTable();

    await choose(21, 'Install recommended');

    await showsPath(21, 'C:/installed-21/javaw.exe');
    expect(mocks.install.mock.calls[0]![0]).toEqual({
      version: 21,
      force: true,
    });
  });

  it('offers no action on a version that is installing', async () => {
    mocks.getActiveInstallations.mockResolvedValue([17]);
    await mountTable();
    await waitUntil(() => expect(pathInput(17).disabled).toBe(true));

    await openActions(17);

    for (const name of ['Detect', 'Browse', 'Install recommended']) {
      expect(menuItem(name).getAttribute('aria-disabled')).toBe('true');
    }
  });

  it('saves the executable chosen in the file dialog', async () => {
    mocks.open.mockResolvedValue('D:/jdk/bin/javaw.exe');
    await mountTable();

    await choose(17, 'Browse');

    await showsPath(17, 'D:/jdk/bin/javaw.exe');
    expect(mocks.edit.mock.calls[0]![0]).toEqual({
      majorVersion: 17,
      path: 'D:/jdk/bin/javaw.exe',
    });
  });

  it('saves nothing when the file dialog is cancelled', async () => {
    mocks.open.mockResolvedValue(null);
    await mountTable();

    await choose(17, 'Browse');
    await waitUntil(() => expect(mocks.open).toHaveBeenCalled());
    await new Promise((resolve) => setTimeout(resolve));

    expect(mocks.edit).not.toHaveBeenCalled();
    expect(pathInput(17).value).toBe('C:/jdk-17/javaw.exe');
  });

  it('offers the detected installations of that version and saves the chosen one', async () => {
    mocks.discover.mockResolvedValue([
      java(17, 'C:/jdk-17/javaw.exe'),
      java(17, 'D:/other-17/javaw.exe'),
      java(21, 'D:/jdk-21/javaw.exe'),
    ]);
    await mountTable();

    await choose(17, 'Detect');
    await waitUntil(() =>
      expect(dialog()?.textContent).toContain('D:/other-17/javaw.exe'),
    );

    expect(dialog()!.textContent).toContain('Select a Java 17 installation');
    expect(dialog()!.textContent).not.toContain('D:/jdk-21/javaw.exe');
    // The saved installation cannot be chosen again.
    expect(button(dialog()!, 'Selected')!.disabled).toBe(true);

    button(dialog()!, 'Select')!.click();

    await showsPath(17, 'D:/other-17/javaw.exe');
    await waitUntil(() => expect(dialog()).toBeNull());
  });

  it('keeps the detection dialog open when saving the choice fails', async () => {
    mocks.discover.mockResolvedValue([java(17, 'D:/other-17/javaw.exe')]);
    mocks.edit.mockRejectedValue(new Error('refused'));
    await mountTable();

    await choose(17, 'Detect');
    await waitUntil(() => expect(dialog()).not.toBeNull());
    button(dialog()!, 'Select')!.click();

    await waitUntil(() =>
      expect(mocks.showError).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Failed to edit Java' }),
      ),
    );
    expect(dialog()!.textContent).toContain('D:/other-17/javaw.exe');
  });
});

describe('JavaVersionsTable test button', () => {
  // The button is named by what it says: the action, then its state.
  const testButton = (name = 'Test') =>
    button(group(document.body, 'Java 17')!, name)!;

  const showsResult = (text: string) =>
    waitUntil(() => expect(testButton(text)).toBeDefined());

  it.each([
    ['Valid', () => mocks.testJre.mockResolvedValue(java(17, 'x'))],
    ['Version mismatch', () => mocks.testJre.mockResolvedValue(java(21, 'x'))],
    [
      'Version mismatch',
      () =>
        mocks.testJre.mockRejectedValue({
          type: 'java',
          payload: { code: 'INVALID_VERSION' },
        }),
    ],
    ['Error', () => mocks.testJre.mockRejectedValue(new Error('no java'))],
  ])('tells the result: %s', async (result, arrange) => {
    arrange();
    await mountTable();

    testButton().click();

    await showsResult(result);
    expect(mocks.testJre.mock.calls[0]![0]).toBe('C:/jdk-17/javaw.exe');
  });

  it('shows that a slow test is running and takes no second click', async () => {
    mocks.testJre.mockReturnValue(new Promise(() => {}));
    await mountTable();

    testButton().click();

    await showsResult('Testing');
    expect(isBlocked(testButton('Testing'))).toBe(true);
    testButton('Testing').click();
    await letMutationsRun();

    expect(mocks.testJre).toHaveBeenCalledTimes(1);
  });
});
