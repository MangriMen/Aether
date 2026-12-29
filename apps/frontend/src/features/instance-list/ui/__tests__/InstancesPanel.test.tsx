import { render } from '@solidjs/web';
import { createSignal, flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Instance } from '@/features/instance';

import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';
import { button } from '@/test/dom';
import { runningInstancesValue } from '@/test/runningInstances';
import { waitUntil } from '@/test/waitUntil';

const mocks = vi.hoisted(() => ({
  instances: (() => []) as () => unknown[],
  broken: (() => []) as () => unknown[],
  instancesFailed: false,
  brokenFailed: false,
  brokenRetrying: false,
  refetch: vi.fn(),
}));

vi.mock('@/features/instance', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useInstances: () => ({
    data: () => (mocks.instancesFailed ? undefined : mocks.instances()),
    isLoading: () => false,
    isFailed: () => mocks.instancesFailed,
    refetch: vi.fn(),
  }),
  useBrokenInstances: () => ({
    data: () =>
      mocks.brokenFailed || mocks.brokenRetrying ? undefined : mocks.broken(),
    isLoading: () => mocks.brokenRetrying,
    isFailed: () => mocks.brokenFailed,
    refetch: mocks.refetch,
  }),
  useRunningInstancesContext: () => runningInstancesValue(),
}));

vi.mock('../BrokenInstanceCard', () => ({
  BrokenInstanceCard: (props: { instance: { id: string } }) => (
    <button data-arrow-nav-item='' data-card={props.instance.id} />
  ),
}));
vi.mock('../InstanceControlledCard', () => ({
  InstanceControlledCard: (props: { instance: { id: string } }) => (
    <div>
      <button data-arrow-nav-item='' data-card={props.instance.id} />
      <button data-play={props.instance.id} />
    </div>
  ),
}));

import {
  FILTERS_STORAGE_KEY,
  resetInstanceFilterSession,
  setSearchQuery,
} from '../../model/instanceFilterStore';
import { InstancesPanel } from '../InstancesPanel';

const instance = (id: string, loader = 'fabric', gameVersion = '1.21.4') =>
  ({
    id,
    name: id,
    loader,
    gameVersion,
    installStage: 'installed',
    lastPlayed: null,
  }) as Instance;

const FOUR = [
  instance('alpha'),
  instance('beta', 'forge'),
  instance('gamma', 'fabric', '1.20.1'),
  instance('delta', 'vanilla', '1.20.1'),
];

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
  flush();

  return container;
};

const unmount = () => {
  dispose?.();
  dispose = undefined;
  document.body.innerHTML = '';
};

afterEach(() => {
  unmount();
  localStorage.clear();
  resetInstanceFilterSession();
  mocks.instances = () => [];
  mocks.broken = () => [];
  mocks.instancesFailed = false;
  mocks.brokenFailed = false;
  mocks.brokenRetrying = false;
});

const cards = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLElement>('[data-card]')]
    .filter((card) => !card.closest('[hidden]'))
    .map((card) => card.dataset.card);

const search = (container: HTMLElement) =>
  container.querySelector<HTMLInputElement>('[role="search"] input');

const trigger = (container: HTMLElement, name: string) =>
  container.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`)!;

const press = (element: Element, key: string) => {
  element.dispatchEvent(
    new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
  );
  flush();
};

const options = () => [
  ...document.querySelectorAll<HTMLElement>('[role="option"]'),
];

/** Chooses by the label alone: an option also shows how many it would leave. */
const choose = async (element: Element, label: string) => {
  press(element, 'Enter');
  await waitUntil(() => expect(options()).not.toHaveLength(0));

  const option = options().find((item) => item.textContent.startsWith(label))!;

  press(option, 'Enter');

  if (options().length > 0) {
    press(document.activeElement!, 'Escape');
  }

  await waitUntil(() => expect(options()).toHaveLength(0));
};

const NO_INSTANCES = 'No instances available';

describe('InstancesPanel', () => {
  it('says that there are no instances when both lists are empty', () => {
    const container = mount();

    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(container.textContent).toContain(NO_INSTANCES);
  });

  // A retry of a failed query is loading again: no answer, and no failure either.
  it('does not call the list empty while the damaged ones are loading', () => {
    mocks.brokenRetrying = true;

    const container = mount();

    expect(container.textContent).not.toContain(NO_INSTANCES);
  });

  it('offers a retry, not an empty list, when the damaged ones fail to load', () => {
    mocks.brokenFailed = true;

    const container = mount();

    expect(container.textContent).toContain(
      'Failed to load the damaged instances',
    );
    expect(container.textContent).not.toContain(NO_INSTANCES);

    button(container, 'Retry')?.click();

    expect(mocks.refetch).toHaveBeenCalledOnce();
  });
});

describe('InstancesPanel search and filters', () => {
  it('has no bar, and filters nothing, with three instances', () => {
    localStorage.setItem(FILTERS_STORAGE_KEY, '{"loader":"forge"}');
    setSearchQuery('alpha');
    mocks.instances = () => FOUR.slice(0, 3);

    const container = mount();

    expect(search(container)).toBeNull();
    expect(cards(container)).toEqual(['alpha', 'beta', 'gamma']);
  });

  it('counts the damaged ones towards the bar', () => {
    mocks.instances = () => FOUR.slice(0, 3);
    mocks.broken = () => [{ id: 'broken' }];

    expect(search(mount())).not.toBeNull();
  });

  it('shows the damaged ones under a stored filter when the others fail to load', () => {
    localStorage.setItem(FILTERS_STORAGE_KEY, '{"loader":"forge"}');
    mocks.instancesFailed = true;
    mocks.broken = () => [{ id: 'broken' }];

    expect(cards(mount())).toEqual(['broken']);
  });

  it('searches the name, the loader and the version, and keeps the text while the launcher runs', () => {
    mocks.instances = () => FOUR;

    let container = mount();
    setSearchQuery('  VANILLA 1.20 ');
    flush();

    expect(cards(container)).toEqual(['delta']);
    expect(container.querySelector('[role="status"]')?.textContent).toBe(
      'Found: 1',
    );

    unmount();
    container = mount();

    expect(search(container)?.value).toBe('  VANILLA 1.20 ');
    expect(cards(container)).toEqual(['delta']);
  });

  it('keeps a chosen filter between mounts, and "Any" takes it off', async () => {
    mocks.instances = () => FOUR;

    let container = mount();
    await choose(trigger(container, 'Loader'), 'Forge');

    expect(cards(container)).toEqual(['beta']);

    unmount();
    container = mount();

    expect(cards(container)).toEqual(['beta']);

    await choose(trigger(container, 'Loader'), 'Any');

    expect(cards(container)).toHaveLength(4);
  });

  it('tells how many each value would leave', async () => {
    mocks.instances = () => FOUR;

    const container = mount();
    press(trigger(container, 'Version'), 'Enter');

    await waitUntil(() =>
      expect(options().map((option) => option.textContent)).toEqual([
        '1.21.42',
        '1.20.12',
      ]),
    );
  });

  it('keeps the list of versions open while several are chosen', async () => {
    mocks.instances = () => FOUR;

    const container = mount();
    press(trigger(container, 'Version'), 'Enter');
    await waitUntil(() => expect(options()).toHaveLength(2));

    press(options()[0]!, 'Enter');

    expect(options()).toHaveLength(2);

    press(options()[1]!, 'Enter');

    expect(options()).toHaveLength(2);
    expect(cards(container)).toHaveLength(4);
    expect(trigger(container, 'Version').textContent).toContain('Version: 2');
  });

  it('keeps a chosen version that no instance has any more', () => {
    localStorage.setItem(FILTERS_STORAGE_KEY, '{"versions":["1.0"]}');
    mocks.instances = () => FOUR;

    const container = mount();

    expect(cards(container)).toEqual([]);
    expect(trigger(container, 'Version').textContent).toContain('1.0');
  });

  it('says that nothing is found, and resets back to the search field', () => {
    mocks.instances = () => FOUR;

    const container = mount();
    setSearchQuery('nothing like it');
    flush();

    expect(container.textContent).toContain('Nothing found.');

    button(container, 'Reset search and filters')!.click();
    flush();

    expect(cards(container)).toHaveLength(4);
    expect(document.activeElement).toBe(search(container));
  });

  it('ignores what is stored and cannot be read', () => {
    localStorage.setItem(FILTERS_STORAGE_KEY, 'not json');
    mocks.instances = () => FOUR;

    expect(cards(mount())).toHaveLength(4);
  });

  it('takes typing on the page to the search, and Escape clears it', () => {
    mocks.instances = () => FOUR;

    const container = mount();
    press(document.body, 'a');

    expect(document.activeElement).toBe(search(container));

    setSearchQuery('beta');
    press(search(container)!, 'Escape');

    expect(cards(container)).toHaveLength(4);
  });

  it('clears what would hide an instance that has just appeared', () => {
    const [instances, setInstances] = createSignal(FOUR);
    mocks.instances = instances;

    const container = mount();
    setSearchQuery('alpha');
    flush();
    setInstances([...FOUR, instance('epsilon')]);
    flush();

    expect(cards(container)).toHaveLength(5);
  });

  it('moves the focus to the neighbour of a card that leaves the list', () => {
    const [instances, setInstances] = createSignal(FOUR);
    mocks.instances = instances;

    const container = mount();
    container.querySelector<HTMLElement>('[data-card="beta"]')!.focus();
    setInstances(FOUR.filter(({ id }) => id !== 'beta'));
    flush();

    expect((document.activeElement as HTMLElement).dataset.card).toBe('gamma');
  });

  it('moves the focus on when it was on a button of the card that leaves', () => {
    const [instances, setInstances] = createSignal(FOUR);
    mocks.instances = instances;

    const container = mount();
    container.querySelector<HTMLElement>('[data-play="beta"]')!.focus();
    setInstances(FOUR.filter(({ id }) => id !== 'beta'));
    flush();

    expect((document.activeElement as HTMLElement).dataset.card).toBe('gamma');
  });

  it('keeps the card it filters out, and does not build it again', () => {
    mocks.instances = () => FOUR;

    const container = mount();
    const card = container.querySelector('[data-card="beta"]');

    setSearchQuery('alpha');
    flush();
    expect(cards(container)).not.toContain('beta');

    setSearchQuery('');
    flush();
    expect(container.querySelector('[data-card="beta"]')).toBe(card);
  });

  it('does not change a filter by a letter typed on its button', () => {
    mocks.instances = () => FOUR;

    const container = mount();
    const loader = trigger(container, 'Loader');
    loader.focus();
    press(loader, 'f');

    expect(cards(container)).toHaveLength(4);
    expect(document.activeElement).toBe(search(container));
  });

  it('leaves typing outside of the page where it is', () => {
    mocks.instances = () => FOUR;

    const container = mount();
    const outside = document.createElement('button');
    document.body.append(outside);
    outside.focus();
    press(outside, 'a');

    expect(document.activeElement).toBe(outside);
    expect(container.contains(document.activeElement)).toBe(false);
  });
});
