import { render } from '@solidjs/web';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';
import { isBlocked } from '@/test/dom';

import type { ProgressEvent } from '../../model/progressEvent';

import { cancelProgress } from '../../api/cancelProgress';
import { ProgressCard } from '../ProgressCard';

vi.mock('../../api/cancelProgress', () => ({
  cancelProgress: vi.fn(),
}));

const make = (extra: Partial<ProgressEvent> = {}): ProgressEvent => ({
  event: {
    type: 'pack_download',
    instancePath: '',
    packName: 'Pack',
    icon: null,
    packId: null,
    packVersion: null,
  },
  progressBarId: 'plan',
  fraction: 0.5,
  stage: 'downloading',
  status: { type: 'running' },
  parentId: null,
  mirrorOf: null,
  bytesDone: null,
  bytesTotal: null,
  speed: null,
  cancel: null,
  ...extra,
});

let dispose: (() => void) | undefined;

const mount = (payload: ProgressEvent) => {
  const container = document.createElement('div');
  document.body.append(container);

  dispose = render(
    () => (
      <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
        <ProgressCard payload={payload} />
      </I18nProvider>
    ),
    container,
  );

  return container;
};

const button = (container: HTMLElement) =>
  container.querySelector<HTMLButtonElement>('button');

beforeEach(() => {
  vi.mocked(cancelProgress).mockClear();
});

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
});

describe('ProgressCard', () => {
  it('calls the work off from a running bar that can be', async () => {
    const container = mount(make({ cancel: 'open' }));

    await expect
      .poll(() => button(container)?.getAttribute('aria-label'))
      .toBe('Cancel');
    expect(button(container)?.disabled).toBe(false);

    button(container)?.click();

    expect(cancelProgress).toHaveBeenCalledWith('plan');
  });

  it('shows the call-off under way until the bar ends', async () => {
    const container = mount(make({ cancel: 'requested' }));

    await expect.poll(() => container.textContent).toContain('Cancelling…');
    expect(isBlocked(button(container))).toBe(true);
  });

  it('keeps the button disabled once the work can no longer stop', async () => {
    const container = mount(make({ cancel: 'closed' }));

    await expect
      .poll(() => button(container)?.getAttribute('aria-label'))
      .toBe('Finishing, can no longer be cancelled');
    expect(button(container)?.disabled).toBe(true);
  });

  it('offers no call-off for work that cannot be called off or is over', async () => {
    const plain = mount(make());
    await expect.poll(() => plain.textContent).toContain('Pack');
    expect(button(plain)).toBeNull();
    dispose?.();

    const over = mount(make({ cancel: 'open', status: { type: 'cancelled' } }));
    await expect.poll(() => over.textContent).toContain('Cancelled');
    expect(button(over)).toBeNull();
  });

  it('goes by the content being installed, with its instance under it', async () => {
    const container = mount(
      make({
        event: {
          type: 'pack_download',
          instancePath: 'fabric',
          packName: 'Fabric 1.21',
          contentName: 'Sodium',
        },
      }),
    );

    await expect
      .poll(() =>
        container.querySelector('[role=group]')?.getAttribute('aria-label'),
      )
      .toBe('Sodium');
    expect(container.textContent).toContain('Fabric 1.21 · Downloading');
  });

  it('shows a failure in the language of the interface, not its raw text', async () => {
    const container = mount(
      make({
        fraction: null,
        status: {
          type: 'failed',
          error: {
            type: 'instance',
            payload: { code: 'NOT_FOUND', payload: { instanceId: 'abc' } },
          },
        },
      }),
    );

    await expect
      .poll(() => container.textContent)
      .toContain('Instance with id abc not found');
  });
});
