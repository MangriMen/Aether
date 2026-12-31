import { flush } from 'solid-js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { deferred, type Deferred } from '@/test/deferred';
import { setupQueryTest } from '@/test/queryTest';
import { waitUntil } from '@/test/waitUntil';

const commands = vi.hoisted(() => ({
  listPluginReleases: vi.fn(),
  previewPluginRelease: vi.fn(),
  installPluginFromProvider: vi.fn(),
}));

vi.mock('@/platform/ipc', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  pluginsCommands: commands,
}));

import { InstallFromGithubView } from '../InstallFromGithubView';

const release = (tag: string) => ({
  tagName: tag,
  version: tag,
  isPrerelease: false,
  publishedAt: '',
  htmlUrl: '',
  downloadUrl: '',
});

const releases = [release('v2'), release('v1')];

const listing = { owner: 'o', repo: 'r', releases, defaultTag: 'v2' };

const previewOf = (tag: string) => ({
  tag,
  manifest: {
    id: 'p',
    name: 'Plugin',
    version: tag,
    description: null,
    authors: [],
    license: null,
    apiVersion: null,
    allowedHosts: [],
    wideAllowedHosts: [],
    hostFunctions: null,
    hostFunctionRisks: [],
  },
  capabilities: null,
  archiveSha256: `sha-of-${tag}`,
  identifier: 'o/r',
  repositoryId: '1',
  redirectedFrom: null as string | null,
  replaces: null,
  replacedSource: null,
  hasLeftoverCache: false,
});

/** A preview over a plugin installed from another repository. */
const replacingPreview = (tag: string, token: string) => ({
  ...previewOf(tag),
  replacedSource: { type: 'recorded_elsewhere', identifier: 'other/repo' },
  replaces: {
    token,
    installed: null,
    source: {
      source: 'remote',
      sourceType: 'github',
      identifier: 'other/repo',
      currentTag: 'v0',
      currentVersion: '0',
    },
    settings: null,
    hasUnagreedAccess: false,
    enabled: false,
  },
});

const findButton = (container: HTMLElement, text: string) =>
  [...container.querySelectorAll('button')].find(
    (b) => b.textContent?.trim() === text,
  );

const queryTest = setupQueryTest();

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  // Not `vi.resetAllMocks()`: it would reset the console spies of `setupQueryTest` too.
  Object.values(commands).forEach((command) => command.mockReset());
  commands.listPluginReleases.mockResolvedValue(listing);
  commands.previewPluginRelease.mockImplementation(
    (_provider: string, _url: string, tag: string) =>
      Promise.resolve(previewOf(tag)),
  );
  commands.installPluginFromProvider.mockResolvedValue('installed');
});

afterEach(() => {
  vi.useRealTimers();
});

const mountView = () =>
  queryTest.mount(() => <InstallFromGithubView />).container;

/** The URL is applied after this pause in typing. */
const URL_DEBOUNCE_MS = 500;

const changeUrl = (container: HTMLElement, url: string) => {
  const input = container.querySelector('input')!;
  input.value = url;
  input.dispatchEvent(new InputEvent('input', { bubbles: true }));
};

/** Types the URL and waits out the pause after it. */
const typeUrl = async (container: HTMLElement, url: string) => {
  changeUrl(container, url);
  await vi.advanceTimersByTimeAsync(URL_DEBOUNCE_MS);
  flush();
};

/** The release picker of the view. */
const picker = () =>
  document.querySelector<HTMLElement>(
    '[role="combobox"], button[aria-haspopup]',
  );

const pickTag = async (tag: string) => {
  picker()!.dispatchEvent(
    new PointerEvent('pointerdown', {
      bubbles: true,
      button: 0,
      pointerType: 'mouse',
    }),
  );
  await vi.waitFor(() => {
    expect(document.querySelector('[role="option"]')).not.toBeNull();
  });
  const option = [
    ...document.querySelectorAll<HTMLElement>('[role="option"]'),
  ].find((o) => o.textContent?.includes(tag))!;

  for (const type of ['pointerdown', 'pointerup']) {
    option.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        button: 0,
        pointerType: 'mouse',
      }),
    );
  }

  option.click();
};

describe('InstallFromGithubView', () => {
  it('should_not_preview_a_new_url_with_the_tag_of_the_previous_one', async () => {
    commands.listPluginReleases.mockImplementation(
      (_provider: string, url: string) =>
        Promise.resolve(
          url.endsWith('/o/r')
            ? listing
            : {
                ...listing,
                releases: [release('b2'), release('b1')],
                defaultTag: 'b2',
              },
        ),
    );
    const container = mountView();

    await typeUrl(container, 'https://github.com/o/r');
    await vi.waitFor(() => {
      expect(findButton(container, 'Install')?.disabled).toBe(false);
    });
    await pickTag('v1');
    await vi.waitFor(() => {
      expect(commands.previewPluginRelease).toHaveBeenLastCalledWith(
        'github',
        'https://github.com/o/r',
        'v1',
      );
    });

    await typeUrl(container, 'https://github.com/o/b');
    await vi.waitFor(() => {
      expect(commands.previewPluginRelease).toHaveBeenLastCalledWith(
        'github',
        'https://github.com/o/b',
        'b2',
      );
    });

    const previewedNew = commands.previewPluginRelease.mock.calls.filter(
      ([, url]: string[]) => url === 'https://github.com/o/b',
    );
    expect(previewedNew.map(([, , tag]: string[]) => tag)).toEqual(['b2']);
  });

  it('should_preview_the_picked_tag_and_install_with_the_hash_of_that_preview', async () => {
    const container = mountView();

    await typeUrl(container, 'https://github.com/o/r');

    await vi.waitFor(() => {
      expect(commands.listPluginReleases).toHaveBeenCalledWith(
        'github',
        'https://github.com/o/r',
      );
      expect(commands.previewPluginRelease).toHaveBeenCalledWith(
        'github',
        'https://github.com/o/r',
        'v2',
      );
      expect(findButton(container, 'Install')?.disabled).toBe(false);
    });

    await pickTag('v1');

    await vi.waitFor(() => {
      expect(commands.previewPluginRelease).toHaveBeenLastCalledWith(
        'github',
        'https://github.com/o/r',
        'v1',
      );
      // The screen keeps showing the previous preview until the new one has loaded, so the
      // picked tag shown means the preview of it is the one the button installs.
      expect(picker()?.textContent).toContain('v1');
      expect(findButton(container, 'Install')?.disabled).toBe(false);
    });

    findButton(container, 'Install')!.click();

    expect(commands.listPluginReleases).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => {
      expect(commands.installPluginFromProvider).toHaveBeenCalledWith(
        'github',
        'o/r',
        '1',
        'v1',
        'sha-of-v1',
        null,
      );
    });
  });

  it('should_warn_and_install_from_the_real_repository_when_the_link_leads_to_another', async () => {
    commands.previewPluginRelease.mockResolvedValue({
      ...previewOf('v2'),
      identifier: 'new/home',
      redirectedFrom: 'o/r',
    });
    const container = mountView();

    await typeUrl(container, 'https://github.com/o/r');
    await waitUntil(() =>
      expect(findButton(container, 'Install')?.disabled).toBe(false),
    );
    const alert = container.querySelector('[role="alert"]')?.textContent;
    expect(alert).toContain('Downloads from GitHubnew/home');
    expect(alert).toContain('Named in the linko/r');

    findButton(container, 'Install')!.click();
    await vi.waitFor(() =>
      expect(commands.installPluginFromProvider).toHaveBeenCalledWith(
        'github',
        'new/home',
        '1',
        'v2',
        'sha-of-v2',
        null,
      ),
    );
  });

  it('should_install_once_when_clicked_twice_in_a_row', async () => {
    const container = mountView();

    await typeUrl(container, 'https://github.com/o/r');
    await waitUntil(() =>
      expect(findButton(container, 'Install')?.disabled).toBe(false),
    );

    const button = findButton(container, 'Install')!;
    button.click();
    button.click();

    await vi.waitFor(() =>
      expect(commands.installPluginFromProvider).toHaveBeenCalled(),
    );
    expect(commands.installPluginFromProvider).toHaveBeenCalledTimes(1);
  });

  it('should_show_the_replaced_plugin_and_confirm_again_after_a_refused_install', async () => {
    commands.previewPluginRelease
      .mockResolvedValueOnce(replacingPreview('v2', 'token-1'))
      .mockResolvedValueOnce(replacingPreview('v2', 'token-2'));
    commands.installPluginFromProvider.mockRejectedValueOnce(
      new Error('changed'),
    );
    const container = mountView();

    await typeUrl(container, 'https://github.com/o/r');
    await waitUntil(() =>
      expect(findButton(container, 'Install')?.disabled).toBe(false),
    );
    expect(container.textContent).toContain(
      'Its updates come from other/repo now. After this they will come from o/r.',
    );

    findButton(container, 'Install')!.click();
    await vi.waitFor(() =>
      expect(commands.previewPluginRelease).toHaveBeenCalledTimes(2),
    );
    await waitUntil(() =>
      expect(findButton(container, 'Install')?.disabled).toBe(false),
    );
    findButton(container, 'Install')!.click();

    await vi.waitFor(() =>
      expect(commands.installPluginFromProvider).toHaveBeenLastCalledWith(
        'github',
        'o/r',
        '1',
        'v2',
        'sha-of-v2',
        'token-2',
      ),
    );
  });
});

describe('InstallFromGithubView picked release', () => {
  const URL = 'https://github.com/o/r';

  const lastPreviewed = () => commands.previewPluginRelease.mock.lastCall?.[2];

  const shows = (container: HTMLElement, tag: string) =>
    waitUntil(() => {
      expect(picker()?.textContent).toContain(tag);
      expect(findButton(container, 'Install')?.disabled).toBe(false);
    });

  const mountWithPickedV1 = async () => {
    const view = queryTest.mount(() => <InstallFromGithubView />);

    await typeUrl(view.container, URL);
    await shows(view.container, 'v2');
    await pickTag('v1');
    await shows(view.container, 'v1');

    return view;
  };

  it('should_keep_the_tag_when_a_refetched_list_names_another_default', async () => {
    const { client, container } = queryTest.mount(() => (
      <InstallFromGithubView />
    ));

    await typeUrl(container, URL);
    await shows(container, 'v2');

    commands.listPluginReleases.mockResolvedValue({
      ...listing,
      releases: [release('v3'), ...releases],
      defaultTag: 'v3',
    });
    await client.refetchQueries();
    await shows(container, 'v2');

    expect(lastPreviewed()).toBe('v2');
  });

  it('should_start_from_the_default_when_a_typed_character_is_erased', async () => {
    const { container } = await mountWithPickedV1();

    // Both within the pause, so only the last one is applied.
    changeUrl(container, `${URL}x`);
    await typeUrl(container, URL);

    await shows(container, 'v2');
    expect(lastPreviewed()).toBe('v2');
  });

  it('should_start_from_the_default_on_returning_to_a_url', async () => {
    const { container } = await mountWithPickedV1();
    commands.listPluginReleases.mockClear();

    await typeUrl(container, `${URL}x`);
    await vi.waitFor(() =>
      expect(commands.listPluginReleases).toHaveBeenCalled(),
    );
    await typeUrl(container, URL);

    await shows(container, 'v2');
    expect(lastPreviewed()).toBe('v2');
  });

  it('should_start_from_the_default_after_the_url_was_cleared', async () => {
    const { container } = await mountWithPickedV1();

    findButton(container, 'Clear')!.click();
    await waitUntil(() =>
      expect(findButton(container, 'Install')).toBeUndefined(),
    );
    await typeUrl(container, URL);

    await shows(container, 'v2');
    expect(picker()?.textContent).not.toContain('v1');
  });
});

describe('InstallFromGithubView answers', () => {
  type Preview = ReturnType<typeof previewOf>;

  /** The previews wait for the answer the test gives, by the index of the call. */
  const manualPreviews = () => {
    const calls: Deferred<Preview>[] = [];

    commands.previewPluginRelease.mockImplementation(() => {
      const call = deferred<Preview>();

      calls.push(call);

      return call.promise;
    });

    return calls;
  };

  const installDisabled = (container: HTMLElement) =>
    findButton(container, 'Install')?.disabled;

  it('should_show_no_loading_when_the_url_is_cleared', async () => {
    const container = mountView();

    await typeUrl(container, 'https://github.com/o/r');
    await waitUntil(() => expect(installDisabled(container)).toBe(false));

    findButton(container, 'Clear')!.click();
    await waitUntil(() =>
      expect(findButton(container, 'Install')).toBeUndefined(),
    );

    expect(container.textContent).not.toContain('Loading');
    queryTest.expectNothingLeaked();
  });

  it('should_not_be_ready_until_its_answer_when_another_repository_has_the_same_tag', async () => {
    const previews = manualPreviews();
    const container = mountView();

    await typeUrl(container, 'https://github.com/o/r');
    await vi.waitFor(() => expect(previews).toHaveLength(1));
    previews[0]!.resolve(previewOf('v2'));
    await waitUntil(() => expect(installDisabled(container)).toBe(false));

    await typeUrl(container, 'https://github.com/o/b');
    await vi.waitFor(() => expect(previews).toHaveLength(2));
    await waitUntil(() => expect(installDisabled(container)).toBe(true));

    previews[1]!.resolve(previewOf('v2'));
    await waitUntil(() => expect(installDisabled(container)).toBe(false));
    queryTest.expectNothingLeaked();
  });

  it('should_not_be_ready_until_a_new_answer_when_returning_to_a_tag', async () => {
    const previews = manualPreviews();
    const container = mountView();

    await typeUrl(container, 'https://github.com/o/r');
    await vi.waitFor(() => expect(previews).toHaveLength(1));
    previews[0]!.resolve(previewOf('v2'));
    await waitUntil(() => expect(installDisabled(container)).toBe(false));

    await pickTag('v1');
    await vi.waitFor(() => expect(previews).toHaveLength(2));
    previews[1]!.resolve(previewOf('v1'));
    await waitUntil(() => {
      expect(picker()?.textContent).toContain('v1');
      expect(installDisabled(container)).toBe(false);
    });

    await pickTag('v2');
    await waitUntil(() => expect(picker()?.textContent).toContain('v2'));

    // What is installed may have changed since the cached answer.
    await vi.waitFor(() => expect(previews).toHaveLength(3));
    await waitUntil(() => expect(installDisabled(container)).toBe(true));
    previews[2]!.resolve(previewOf('v2'));
    await waitUntil(() => expect(installDisabled(container)).toBe(false));
    queryTest.expectNothingLeaked();
  });
});
