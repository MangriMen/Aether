import { render } from '@solidjs/web';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';

const mocks = vi.hoisted(() => ({
  brokenFailed: false,
  brokenRetrying: false,
  refetch: vi.fn(),
}));

vi.mock('@/features/instance', () => ({
  useInstances: () => ({
    data: () => [],
    isLoading: () => false,
    isFailed: () => false,
    refetch: vi.fn(),
  }),
  useBrokenInstances: () => ({
    data: () => (mocks.brokenFailed || mocks.brokenRetrying ? undefined : []),
    isFailed: () => mocks.brokenFailed,
    refetch: mocks.refetch,
  }),
}));

vi.mock('../BrokenInstanceCard', () => ({ BrokenInstanceCard: () => null }));
vi.mock('../InstanceControlledCard', () => ({
  InstanceControlledCard: () => null,
}));

import { InstancesPanel } from '../InstancesPanel';

let dispose: (() => void) | undefined;

const mount = () => {
  const container = document.createElement('div');
  document.body.append(container);

  dispose = render(
    () => (
      <I18nProvider resources={LOCALE_RESOURCES} fallbackLocale={LOCALES.En}>
        <InstancesPanel />
      </I18nProvider>
    ),
    container,
  );

  return container;
};

afterEach(() => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
  mocks.brokenFailed = false;
  mocks.brokenRetrying = false;
});

describe('InstancesPanel', () => {
  it('says that there are no instances when both lists are empty', () => {
    const container = mount();

    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(container.querySelector('p')).not.toBeNull();
  });

  // A retry of a failed query is loading again: no answer, and no failure either.
  it('does not call the list empty while the damaged ones are loading', () => {
    mocks.brokenRetrying = true;

    const container = mount();

    expect(container.querySelector('p')).toBeNull();
  });

  it('offers a retry, not an empty list, when the damaged ones fail to load', () => {
    mocks.brokenFailed = true;

    const container = mount();

    expect(container.textContent).toContain(
      'Failed to load the damaged instances',
    );
    expect(container.querySelectorAll('p')).toHaveLength(1);

    container.querySelector('button')?.click();

    expect(mocks.refetch).toHaveBeenCalledOnce();
  });
});
