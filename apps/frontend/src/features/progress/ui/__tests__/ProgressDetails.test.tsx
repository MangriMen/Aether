import { render } from '@solidjs/web';
import { afterEach, describe, expect, it } from 'vitest';

import type { LauncherError } from '@/features/errors';

import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';

import type { ProgressEvent } from '../../model/progressEvent';

import { buildProgressIndex } from '../../model/progressTree';
import { ProgressDetails } from '../ProgressDetails';

/** A failure with no category, as the backend sends one. */
const failure = (details: string): LauncherError => ({
  type: 'application',
  payload: {
    code: 'INTERNAL',
    payload: { cause: { type: 'unknown', details } },
  },
});

const make = (
  id: string,
  parentId: string | null,
  extra: Partial<ProgressEvent> = {},
): ProgressEvent => ({
  event: { type: 'file_download', fileName: id },
  progressBarId: id,
  fraction: 0.5,
  message: '',
  stage: 'downloading',
  status: { type: 'running' },
  parentId,
  mirrorOf: null,
  bytesDone: null,
  bytesTotal: null,
  speed: null,
  cancel: null,
  ...extra,
});

const done = (id: string, parentId: string | null): ProgressEvent =>
  make(id, parentId, { fraction: 1, status: { type: 'done' } });

let dispose: (() => void) | undefined;

const mount = (bars: ProgressEvent[]) => {
  const container = document.createElement('div');
  document.body.append(container);

  dispose = render(
    () => (
      <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
        <ProgressDetails index={() => buildProgressIndex(bars)} />
      </I18nProvider>
    ),
    container,
  );

  return container;
};

const openAll = (container: HTMLElement) => {
  for (let round = 0; round < 3; round += 1) {
    container
      .querySelectorAll<HTMLElement>(
        'button[aria-label="Show details"][aria-expanded="false"]',
      )
      .forEach((button) => button.click());
  }
};

const titles = (container: HTMLElement, names: string[]) =>
  [...container.querySelectorAll('[role="group"][aria-label]')]
    .map((bar) => bar.getAttribute('aria-label')!)
    .filter((name) => names.includes(name));

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('ProgressDetails', () => {
  it('says there is nothing to show when there are no bars', async () => {
    const container = mount([]);

    await expect
      .poll(() => container.textContent)
      .toContain('No downloads right now');
  });

  it('keeps the children where they were while the parent works', async () => {
    const container = mount([
      make('root', null),
      make('a', 'root'),
      done('b', 'root'),
      make('c', 'root'),
    ]);

    await expect.poll(() => container.textContent).toContain('root');
    openAll(container);

    await expect
      .poll(() => titles(container, ['a', 'b', 'c']))
      .toEqual(['a', 'b', 'c']);
    expect(container.textContent).not.toContain('Completed: 1');
  });

  it('folds the finished children once the parent is over', async () => {
    const container = mount([
      done('root', null),
      make('a', 'root', { status: { type: 'failed', error: failure('boom') } }),
      done('b', 'root'),
    ]);

    await expect.poll(() => container.textContent).toContain('root');
    openAll(container);

    await expect.poll(() => container.textContent).toContain('Completed: 1');
    expect(titles(container, ['a', 'b'])).toEqual(['a']);
  });

  it('shows the translated failure under a folded bar, its raw text only in the details', async () => {
    const container = mount([
      make('root', null),
      make('a', 'root', {
        status: {
          type: 'failed',
          error: {
            type: 'request',
            payload: {
              code: 'REQUEST_SEND',
              payload: { cause: { type: 'unknown', details: 'boom' } },
            },
          },
        },
      }),
    ]);

    await expect
      .poll(() => container.textContent)
      .toContain('Failed to send request');
    expect(container.textContent).toContain('Details');
    expect(container.textContent).not.toContain('boom');
  });

  it('says a failure once when a folded bar failed with the error of its part', async () => {
    const status = { type: 'failed', error: failure('boom') } as const;
    const container = mount([
      make('root', null, { status }),
      make('a', 'root', { status }),
    ]);

    await expect.poll(() => container.textContent).toContain('boom');
    expect(container.textContent.match(/Unexpected error/g)).toHaveLength(1);
    expect(container.textContent.match(/boom/g)).toHaveLength(1);
  });

  it.each([
    [
      'under a folded bar',
      [
        make('root', null),
        make('a', 'root', {
          status: { type: 'failed', error: failure('boom') },
        }),
      ],
    ],
    [
      'of the bar itself',
      [
        make('root', null, {
          status: { type: 'failed', error: failure('boom') },
        }),
      ],
    ],
  ])(
    'shows the raw text of an internal failure %s open',
    async (_, bars: ProgressEvent[]) => {
      const container = mount(bars);

      await expect
        .poll(() => container.textContent)
        .toContain('Unexpected error');
      expect(container.textContent).toContain('boom');
    },
  );

  it('keeps the raw text of a categorized failure of the bar itself folded', async () => {
    const container = mount([
      make('root', null, {
        status: {
          type: 'failed',
          error: {
            type: 'request',
            payload: {
              code: 'REQUEST_SEND',
              payload: { cause: { type: 'unknown', details: 'tls alert' } },
            },
          },
        },
      }),
    ]);

    await expect.poll(() => container.textContent).toContain('Details');
    expect(container.textContent).not.toContain('tls alert');
  });
});
