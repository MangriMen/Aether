import { render } from '@solidjs/web';
import { createSignal, createStore, flush } from 'solid-js';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Instance } from '@/features/instance';

import { I18nProvider, LOCALE_RESOURCES, LOCALES } from '@/shared/i18n';
import { button } from '@/test/dom';
import { runningInstancesValue } from '@/test/runningInstances';
import { waitUntil } from '@/test/waitUntil';

import type * as HeroInstanceModule from '../../lib/useHeroInstance';

const mocks = vi.hoisted(() => ({
  instances: (() => []) as () => unknown[],
  broken: (() => []) as () => unknown[],
  instancesFailed: false,
  brokenFailed: false,
  brokenRetrying: false,
  hasBlock: false,
  pinnedId: (() => null) as () => string | null | undefined,
  isPinLoading: (() => false) as () => boolean,
  refetch: vi.fn(),
  create: vi.fn(),
  openCatalog: vi.fn(),
}));

vi.mock('../../lib/useAddInstance', () => ({
  useAddInstance: () => ({
    create: mocks.create,
    openCatalog: mocks.openCatalog,
  }),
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
  usePinnedInstanceId: () => ({
    data: () => mocks.pinnedId(),
    isLoading: () => mocks.isPinLoading(),
  }),
}));

// None: the groups of the user are looked at with real queries, in `InstanceGroups.test`.
vi.mock('@/features/instance-groups', async (importOriginal) => ({
  ...(await importOriginal<object>()),
  useInstanceGroups: () => ({
    data: () => [],
    isLoading: () => false,
    isFailed: () => false,
    refetch: vi.fn(),
  }),
  useAskToRemoveGroup: () => vi.fn(),
  useMoveInstanceGroup: () => ({ mutate: vi.fn() }),
}));

vi.mock('../BrokenInstanceCard', () => ({
  BrokenInstanceCard: (props: { instance: { id: string } }) => (
    <button data-arrow-nav-item='' data-card={props.instance.id} />
  ),
}));
vi.mock('../InstanceControlledCard', () => ({
  InstanceControlledCard: (props: {
    instance: { id: string };
    view: string;
  }) => (
    <div>
      <button
        data-arrow-nav-item=''
        data-card={props.instance.id}
        data-view={props.view}
      />
      <button data-play={props.instance.id} />
    </div>
  ),
}));

// The block takes an instance out of the usual list, so it is off but where it is looked at.
vi.mock('../../lib/useHeroInstance', async (importOriginal) => {
  const original = await importOriginal<typeof HeroInstanceModule>();

  return {
    useHeroInstance: (...args: Parameters<typeof original.useHeroInstance>) => {
      const block = original.useHeroInstance(...args);

      return mocks.hasBlock ? block : { ...block, hero: () => undefined };
    },
  };
});

vi.mock('../InstanceHero', () => ({
  InstanceHero: (props: { instance: { id: string }; isPinned?: boolean }) => (
    <div data-hero={props.instance.id} data-pinned={String(props.isPinned)} />
  ),
}));

import type { Arrangement } from '../../model/instanceOrder';

import { ARRANGEMENT_STORAGE_KEY } from '../../model/instanceArrangementStore';
import {
  FILTERS_STORAGE_KEY,
  resetInstanceFilterSession,
  setSearchQuery,
} from '../../model/instanceFilterStore';
import { InstancesPanel } from '../InstancesPanel';

const instance = (
  id: string,
  loader = 'fabric',
  gameVersion = '1.21.4',
  created = '2026-01-01',
) =>
  ({
    id,
    name: id,
    loader,
    gameVersion,
    installStage: 'installed',
    created,
    lastPlayed: null,
    timePlayed: 0,
  }) as Instance;

// The newer first, so the default order keeps them as listed.
const FOUR = [
  instance('alpha', 'fabric', '1.21.4', '2026-04-01'),
  instance('beta', 'forge', '1.21.4', '2026-03-01'),
  instance('gamma', 'fabric', '1.20.1', '2026-02-01'),
  instance('delta', 'vanilla', '1.20.1', '2026-01-01'),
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
  mocks.hasBlock = false;
  mocks.pinnedId = () => null;
  mocks.isPinLoading = () => false;
});

const cards = (container: HTMLElement) =>
  [...container.querySelectorAll<HTMLElement>('[data-card]')]
    .filter((card) => !card.closest('[hidden]'))
    .map((card) => card.dataset.card);

const hero = (container: HTMLElement) =>
  container.querySelector<HTMLElement>('[data-hero]')?.dataset.hero;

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

/** Returns the chosen item of the menu, to look at it after. */
const chooseRows = async (container: HTMLElement) => {
  press(trigger(container, 'Order, groups and view'), 'Enter');
  const item = () =>
    [...document.querySelectorAll('[role="menuitemradio"]')].find((element) =>
      element.textContent.includes('Rows'),
    )!;
  await waitUntil(() => expect(item()).toBeDefined());
  press(item(), 'Enter');

  return item;
};

const NO_INSTANCES = 'Your first instance will be here';
const NEW_INSTANCE = 'New instance';

/** What an earlier run would have left. */
const store = (arrangement: Partial<Arrangement>) => {
  localStorage.setItem(ARRANGEMENT_STORAGE_KEY, JSON.stringify(arrangement));
};

const headers = (container: HTMLElement) =>
  [...container.querySelectorAll('h3')]
    .filter((header) => !header.closest('[hidden]'))
    .map((header) => header.textContent);

describe('InstancesPanel', () => {
  it('offers the two ways to a first instance when both lists are empty', () => {
    const container = mount();

    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(container.textContent).toContain(NO_INSTANCES);

    button(container, 'Create instance')!.click();
    button(container, 'Choose from the catalog')!.click();

    expect(mocks.create).toHaveBeenCalledOnce();
    expect(mocks.openCatalog).toHaveBeenCalledOnce();
  });

  it('does not call the list empty when the instances fail to load', () => {
    mocks.instancesFailed = true;

    const container = mount();

    expect(container.querySelector('[role="alert"]')).not.toBeNull();
    expect(container.textContent).not.toContain(NO_INSTANCES);
    expect(button(container, NEW_INSTANCE)).toBeUndefined();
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

  // jsdom has no `moveBefore`, as some webviews: a moved node loses the focus by itself.
  it('keeps the card and its focus when it moves to another group', () => {
    store({ grouping: 'loader' });
    // A store, as the query keeps the instances: a change is of a field, not of the object.
    const [instances, setInstances] = createStore(
      FOUR.map((item) => ({ ...item })),
    );
    mocks.instances = () => instances;

    const container = mount();
    const card = container.querySelector<HTMLElement>('[data-card="beta"]')!;
    card.focus();
    setInstances((draft) => {
      draft[1]!.loader = 'vanilla';
    });
    flush();

    expect(headers(container)).toEqual(['Vanilla2', 'Fabric2']);
    expect(container.querySelector('[data-card="beta"]')).toBe(card);
    expect(document.activeElement).toBe(card);

    // The focus stays the same element between the two moves: it is kept again.
    setInstances((draft) => {
      draft[1]!.loader = 'forge';
    });
    flush();

    expect(container.querySelector('[data-card="beta"]')).toBe(card);
    expect(document.activeElement).toBe(card);
  });

  it('groups by the loader, with the damaged ones apart, and hides an empty group', () => {
    store({ grouping: 'loader' });
    mocks.instances = () => FOUR;
    mocks.broken = () => [{ id: 'broken', reason: {} }];

    const container = mount();

    expect(headers(container)).toEqual([
      'Vanilla1',
      'Forge1',
      'Fabric2',
      'Damaged1',
    ]);
    expect(cards(container)).toEqual([
      'delta',
      'beta',
      'alpha',
      'gamma',
      'broken',
    ]);

    setSearchQuery('alpha');
    flush();

    expect(headers(container)).toEqual(['Fabric1']);
  });

  it('shows three by the last play, whatever order and groups are stored', () => {
    store({ order: 'name', grouping: 'loader' });
    mocks.instances = () => FOUR.slice(1);

    const container = mount();

    expect(headers(container)).toEqual([]);
    expect(cards(container)).toEqual(['beta', 'gamma', 'delta']);
  });

  it('does not move a card that is played while the page is open', () => {
    const [instances, setInstances] = createSignal(FOUR);
    mocks.instances = instances;

    const container = mount();
    setInstances([
      FOUR[0]!,
      FOUR[1]!,
      FOUR[2]!,
      { ...FOUR[3]!, lastPlayed: '2026-05-01', timePlayed: 60 },
    ]);
    flush();

    expect(cards(container)).toEqual(['alpha', 'beta', 'gamma', 'delta']);
  });

  it('does not move a card whose play time grows, under the order by it', () => {
    store({ order: 'played' });
    const [instances, setInstances] = createSignal(FOUR);
    mocks.instances = instances;

    const container = mount();
    setInstances([...FOUR.slice(0, 3), { ...FOUR[3]!, timePlayed: 60 }]);
    flush();

    expect(cards(container)).toEqual(['alpha', 'beta', 'delta', 'gamma']);
  });

  it('puts first a new instance that got the id of a removed one', () => {
    const [instances, setInstances] = createSignal(FOUR);
    mocks.instances = instances;

    const container = mount();
    setInstances(FOUR.slice(0, 3));
    flush();
    setInstances([
      ...FOUR.slice(0, 3),
      instance('delta', 'vanilla', '1.20.1', '2026-06-01'),
    ]);
    flush();

    expect(cards(container)).toEqual(['delta', 'alpha', 'beta', 'gamma']);
  });

  it('shows the damaged ones under their header when the others fail to load', () => {
    store({ grouping: 'loader' });
    mocks.instancesFailed = true;
    mocks.broken = () => ['a', 'b', 'c', 'd'].map((id) => ({ id, reason: {} }));

    const container = mount();

    expect(headers(container)).toEqual(['Damaged4']);
    expect(cards(container)).toEqual(['a', 'b', 'c', 'd']);
  });

  it('adds the damaged ones at the end when they answer after the others', () => {
    store({ grouping: 'loader' });
    const [broken, setBroken] = createSignal<unknown[]>([]);
    mocks.instances = () => FOUR;
    mocks.broken = broken;

    const container = mount();
    setBroken([{ id: 'broken', reason: {} }]);
    flush();

    expect(headers(container).at(-1)).toBe('Damaged1');
    expect(cards(container).at(-1)).toBe('broken');
  });

  it('regroups a card whose version changes', () => {
    store({ grouping: 'version' });
    const [instances, setInstances] = createSignal(FOUR);
    mocks.instances = instances;

    const container = mount();
    setInstances([...FOUR.slice(0, 3), { ...FOUR[3]!, gameVersion: '1.21.4' }]);
    flush();

    expect(headers(container)).toEqual(['1.21.43', '1.20.11']);
  });

  it('takes the arrows from one group to the next, past the header', () => {
    store({ grouping: 'loader' });
    mocks.instances = () => FOUR;

    const container = mount();
    const card = (id: string) =>
      container.querySelector<HTMLElement>(`[data-card="${id}"]`)!;

    card('delta').focus();
    press(card('delta'), 'ArrowRight');

    expect(document.activeElement).toBe(card('beta'));
  });

  it('moves a renamed card to its place by name', () => {
    store({ order: 'name' });
    const [instances, setInstances] = createSignal(FOUR);
    mocks.instances = instances;

    const container = mount();
    setInstances([{ ...FOUR[0]!, name: 'zeta' }, ...FOUR.slice(1)]);
    flush();

    expect(cards(container)).toEqual(['beta', 'delta', 'gamma', 'alpha']);
  });

  it('chooses the order in the menu, and keeps it between mounts', async () => {
    // jsdom has no scrolling; the menu calls it on its trigger.
    Element.prototype.scrollIntoView = () => {};
    mocks.instances = () => FOUR;

    let container = mount();
    press(trigger(container, 'Order, groups and view'), 'Enter');

    const item = () =>
      [...document.querySelectorAll('[role="menuitemradio"]')].find((element) =>
        element.textContent.includes('By name'),
      )!;
    await waitUntil(() => expect(item()).toBeDefined());

    // Named by its button, which keeps its id under the tooltip.
    const menu = document.querySelector('[role="menu"]')!;
    expect(document.getElementById(menu.getAttribute('aria-labelledby')!)).toBe(
      trigger(container, 'Order, groups and view'),
    );

    press(item(), 'Enter');

    expect(cards(container)).toEqual(['alpha', 'beta', 'delta', 'gamma']);

    unmount();
    container = mount();

    expect(cards(container)).toEqual(['alpha', 'beta', 'delta', 'gamma']);
  });

  it('changes the view without counting the order anew', async () => {
    Element.prototype.scrollIntoView = () => {};
    const [instances, setInstances] = createSignal(FOUR);
    mocks.instances = instances;

    const container = mount();
    const card = container.querySelector('[data-card="alpha"]');
    // Played while the page is open: the card stays where it is until a new order.
    setInstances([
      ...FOUR.slice(0, 3),
      { ...FOUR[3]!, lastPlayed: '2026-05-01' },
    ]);
    flush();

    const item = await chooseRows(container);

    expect(item().getAttribute('aria-checked')).toBe('true');
    expect(cards(container)).toEqual(['alpha', 'beta', 'gamma', 'delta']);
    expect(container.querySelector('[data-card="alpha"]')).toBe(card);
  });

  it('should_keep_the_stored_order_and_groups_when_the_view_is_changed', async () => {
    Element.prototype.scrollIntoView = () => {};
    store({ order: 'name', grouping: 'loader' });
    mocks.instances = () => FOUR;

    await chooseRows(mount());

    expect(JSON.parse(localStorage.getItem(ARRANGEMENT_STORAGE_KEY)!)).toEqual({
      order: 'name',
      grouping: 'loader',
      view: 'rows',
    });
  });

  it('should_show_tiles_when_there_are_a_few_whatever_view_is_stored', () => {
    store({ view: 'rows' });
    const [instances, setInstances] = createSignal(FOUR.slice(0, 2));
    mocks.instances = instances;

    const container = mount();
    const views = () =>
      [...container.querySelectorAll<HTMLElement>('[data-card]')].map(
        (element) => element.dataset.view,
      );

    expect(views()).toEqual(['tile', 'tile']);

    // With a fourth the stored view is back.
    setInstances(FOUR);
    flush();

    expect(views()).toEqual(['rows', 'rows', 'rows', 'rows']);
  });

  it('takes the instance of the block out of the usual list only', () => {
    mocks.hasBlock = true;
    mocks.instances = () => FOUR;

    const container = mount();

    expect(hero(container)).toBe('alpha');
    expect(cards(container)).toEqual(['beta', 'gamma', 'delta']);
    // It is on the page, so nothing was found short.
    expect(container.querySelector('[role="status"]')?.textContent).toBe('');

    setSearchQuery('a');
    flush();

    expect(hero(container)).toBe('alpha');
    expect(cards(container)).toEqual(['alpha', 'beta', 'gamma', 'delta']);
  });

  it.each([{ order: 'name' }, { grouping: 'loader' }] as const)(
    'keeps the instance of the block in the list arranged by %o',
    (arrangement) => {
      mocks.hasBlock = true;
      store(arrangement);
      mocks.instances = () => FOUR;

      expect(cards(mount())).toContain('alpha');
    },
  );

  it.each([
    { count: 1, rest: [] },
    { count: 3, rest: ['beta', 'gamma'] },
  ])(
    'has the block and the ways to one more with $count instances',
    ({ count, rest }) => {
      mocks.hasBlock = true;
      // What a filter stored with more of them would hide is not applied.
      localStorage.setItem(FILTERS_STORAGE_KEY, '{"loader":"forge"}');
      mocks.instances = () => FOUR.slice(0, count);

      const container = mount();

      expect(hero(container)).toBe('alpha');
      expect(cards(container)).toEqual(rest);

      button(container, NEW_INSTANCE)!.click();
      button(container, 'Find in the catalog')!.click();

      expect(mocks.create).toHaveBeenCalledOnce();
      expect(mocks.openCatalog).toHaveBeenCalledOnce();
    },
  );

  it('has no block, but the ways to one more, with only damaged ones', () => {
    mocks.hasBlock = true;
    mocks.broken = () => [{ id: 'broken' }];

    const container = mount();

    expect(hero(container)).toBeUndefined();
    expect(cards(container)).toEqual(['broken']);
    expect(button(container, NEW_INSTANCE)).toBeDefined();
    expect(container.textContent).not.toContain(NO_INSTANCES);
  });

  it('keeps the block and the focus when a fourth instance takes the tiles away', () => {
    mocks.hasBlock = true;
    const [instances, setInstances] = createSignal(FOUR.slice(0, 3));
    mocks.instances = instances;

    const container = mount();
    const block = container.querySelector('[data-hero]');
    button(container, NEW_INSTANCE)!.focus();
    setInstances(FOUR);
    flush();

    expect(button(container, NEW_INSTANCE)).toBeUndefined();
    expect(container.querySelector('[data-hero]')).toBe(block);
    expect((document.activeElement as HTMLElement).dataset.card).toBeDefined();
  });

  it('should keep the pinned instance in the block and out of the list when it is pinned', () => {
    mocks.hasBlock = true;
    mocks.instances = () => FOUR;
    mocks.pinnedId = () => 'gamma';

    const container = mount();

    expect(hero(container)).toBe('gamma');
    expect(cards(container)).toEqual(['alpha', 'beta', 'delta']);
    expect(container.querySelector('[data-pinned="true"]')).not.toBeNull();
  });

  it('should not call the block pinned when the pinned instance cannot be read', () => {
    mocks.hasBlock = true;
    mocks.instances = () => FOUR;
    mocks.broken = () => [{ id: 'broken', reason: {} }];
    mocks.pinnedId = () => 'broken';

    const container = mount();

    expect(hero(container)).toBe('alpha');
    expect(container.querySelector('[data-pinned="true"]')).toBeNull();
  });

  it('should keep the block when the pin is read again after a failed read', () => {
    mocks.hasBlock = true;
    mocks.instances = () => FOUR;
    const [isLoading, setLoading] = createSignal(true);
    mocks.isPinLoading = isLoading;
    mocks.pinnedId = () => undefined;

    const container = mount();
    // Not before the pin has answered: the block would change its instance on screen.
    expect(hero(container)).toBeUndefined();

    setLoading(false);
    flush();
    expect(hero(container)).toBe('alpha');

    setLoading(true);
    flush();
    expect(hero(container)).toBe('alpha');
  });

  it('should give the focus to the neighbour when the focused card is pinned', async () => {
    mocks.hasBlock = true;
    mocks.instances = () => FOUR;
    const [pinnedId, setPinnedId] = createSignal<string | null>(null);
    mocks.pinnedId = pinnedId;

    const container = mount();
    const card = (id: string) =>
      container.querySelector<HTMLElement>(`[data-card="${id}"]`)!;
    card('gamma').focus();
    setPinnedId('gamma');
    flush();

    expect(hero(container)).toBe('gamma');
    // `alpha` has come back to the list: the place the card had is now that of `beta`.
    await waitUntil(() => expect(document.activeElement).toBe(card('beta')));
  });

  it('should give the focus to the neighbour when the card goes before its menu gives it back', async () => {
    mocks.hasBlock = true;
    mocks.instances = () => FOUR;
    const [pinnedId, setPinnedId] = createSignal<string | null>(null);
    mocks.pinnedId = pinnedId;

    const container = mount();
    const card = (id: string) =>
      container.querySelector<HTMLElement>(`[data-card="${id}"]`)!;
    // The menu of the card: focus in it is still that of the card.
    const menu = document.createElement('div');
    menu.setAttribute('role', 'menu');
    const item = document.createElement('button');
    menu.append(item);
    card('gamma').parentElement!.append(menu);
    card('gamma').focus();
    item.focus();
    // It goes, and the command answers before the focus is given back.
    item.blur();
    await Promise.resolve();
    setPinnedId('gamma');
    flush();

    await waitUntil(() => expect(document.activeElement).toBe(card('beta')));
  });

  it('should put the last one played in the block when the pin is taken off', () => {
    mocks.hasBlock = true;
    const [instances, setInstances] = createSignal(FOUR);
    mocks.instances = instances;
    const [pinnedId, setPinnedId] = createSignal<string | null>('beta');
    mocks.pinnedId = pinnedId;

    const container = mount();
    // Played while another one holds the block.
    setInstances([
      ...FOUR.slice(0, 3),
      { ...FOUR[3]!, lastPlayed: '2026-05-01' },
    ]);
    flush();
    setPinnedId(null);
    flush();

    expect(hero(container)).toBe('delta');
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
