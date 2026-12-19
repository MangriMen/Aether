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
  createComputed,
  createSignal,
  mergeProps,
  onCleanup,
  onMount,
} from 'solid-js';
import { createStore, reconcile } from 'solid-js/store';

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
  const baseOptions = mergeProps(
    {
      observeElementRect,
      observeElementOffset,
      scrollToFn: elementScroll,
    },
    options,
  ) as VirtualizerOptions<TScrollElement, TItemElement, TKey>;

  const instance = new Virtualizer<TScrollElement, TItemElement, TKey>(
    baseOptions,
  );

  const [virtualItems, setVirtualItems] = createStore(
    instance.getVirtualItems(),
  );
  const [totalSize, setTotalSize] = createSignal(instance.getTotalSize());

  // The two reads that the views make go to the signals; everything else to the instance.
  const virtualizer = new Proxy(instance, {
    get(target, prop) {
      switch (prop) {
        case 'getVirtualItems':
          return () => virtualItems;
        case 'getTotalSize':
          return () => totalSize();
        default:
          return Reflect.get(target, prop);
      }
    },
  });

  const publish = () => {
    setVirtualItems(reconcile(instance.getVirtualItems(), { key: 'index' }));
    setTotalSize(instance.getTotalSize());
  };

  onMount(() => {
    const cleanup = virtualizer._didMount();

    virtualizer._willUpdate();
    onCleanup(cleanup);
  });

  createComputed(() => {
    virtualizer.setOptions(
      // eslint-disable-next-line solid/reactivity
      mergeProps(baseOptions, options, {
        onChange: (
          changed: Virtualizer<TScrollElement, TItemElement, TKey>,
          sync: boolean,
        ) => {
          changed._willUpdate();
          publish();
          options.onChange?.(changed, sync);
        },
      }) as VirtualizerOptions<TScrollElement, TItemElement, TKey>,
    );
    virtualizer._willUpdate();
    publish();
  });

  return virtualizer;
};
