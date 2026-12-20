import type {
  Key,
  PartialKeys,
  VirtualizerOptions,
} from '@tanstack/virtual-core';

import {
  Virtualizer,
  elementScroll,
  observeElementOffset,
  observeElementRect,
} from '@tanstack/virtual-core';
import {
  createMemo,
  createRenderEffect,
  createSignal,
  createStore,
  merge,
  onSettled,
} from 'solid-js';

// Port of the Solid 2 adapter in TanStack/virtual#1350 (ryansolid/virtual@solid-virtual-solid-2),
// element scrolling only.

type CreateVirtualizerOptions<
  TScrollElement extends Element,
  TItemElement extends Element,
  TKey extends Key,
> = PartialKeys<
  VirtualizerOptions<TScrollElement, TItemElement, TKey>,
  'observeElementRect' | 'observeElementOffset' | 'scrollToFn'
>;

/**
 * A virtualizer of an element's children whose `getVirtualItems()` and `getTotalSize()` can be
 * read in a reactive scope. Options may be reactive: getters on `options` are read again when
 * their signals change.
 */
export const createVirtualizer = <
  TScrollElement extends Element,
  TItemElement extends Element,
  TKey extends Key = Key,
>(
  options: CreateVirtualizerOptions<TScrollElement, TItemElement, TKey>,
): Virtualizer<TScrollElement, TItemElement, TKey> => {
  const resolvedOptions = merge(
    {
      observeElementRect,
      observeElementOffset,
      scrollToFn: elementScroll,
    },
    options,
  ) as VirtualizerOptions<TScrollElement, TItemElement, TKey>;

  // Built in a memo, so it waits under `Loading` while an option (such as a
  // `count` from a query) is still loading, instead of throwing. Once built
  // the memo returns it without reading; the options effect below applies
  // later changes.
  let built: Virtualizer<TScrollElement, TItemElement, TKey> | undefined;
  const core = createMemo(
    () =>
      (built ??= new Virtualizer<TScrollElement, TItemElement, TKey>(
        resolvedOptions,
      )),
  );

  // The virtualizer reports changes from scroll and resize observers and from
  // inside the options effect below; each report bumps `version`, which the
  // item projection (reconciled by index) and the total size re-read.
  const [version, setVersion] = createSignal(0, {
    equals: false,
    ownedWrite: true,
  });
  const [virtualItems] = createStore(
    () => {
      version();
      return core().getVirtualItems();
    },
    [],
    { key: 'index' },
  );
  const totalSize = createMemo(() => {
    version();
    return core().getTotalSize();
  });

  const sync = () => setVersion(0);

  // Once built the virtualizer is read directly, so `ref={v.measureElement}`
  // and other reads in a component body stay plain; before that a read goes
  // through the memo and waits like any other pending value.
  const current = () => built ?? core();

  const virtualizer = new Proxy(
    {},
    {
      get(_, prop) {
        switch (prop) {
          case 'getVirtualItems':
            return () => virtualItems;
          case 'getTotalSize':
            return () => totalSize();

          default: {
            // Solid checks whether a computed value is a promise with an
            // untracked read, which gives no virtualizer while it is pending.
            const instance = current() as object | undefined;
            return instance && Reflect.get(instance, prop);
          }
        }
      },
      set: (_, prop, value) => Reflect.set(current(), prop, value),
    },
  ) as Virtualizer<TScrollElement, TItemElement, TKey>;

  // Reading every option here tracks them; the effect half then applies the
  // snapshot to the core virtualizer.
  createRenderEffect(
    () => ({ ...resolvedOptions }),
    (snapshot) => {
      virtualizer.setOptions({
        ...snapshot,
        onChange: (
          instance: Virtualizer<TScrollElement, TItemElement, TKey>,
          isSync: boolean,
        ) => {
          instance._willUpdate();
          sync();
          snapshot.onChange?.(instance, isSync);
        },
      });
      virtualizer._willUpdate();
      sync();
    },
  );

  onSettled(() => {
    const cleanup = virtualizer._didMount();
    virtualizer._willUpdate();
    return cleanup;
  });

  return virtualizer;
};
