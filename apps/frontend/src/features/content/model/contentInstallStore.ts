import { createStore, type StoreReturn } from 'solid-js';

import type { ContentInstallDto } from '@/platform/bindings/instance';

interface ContentInstallStore {
  /** The installs the backend is running, by their id. */
  installs: Record<string, ContentInstallDto>;
}

let contentInstallStore: StoreReturn<ContentInstallStore> | undefined;

export const useContentInstallStore = () => {
  if (!contentInstallStore) {
    // The store is a module singleton kept whole as a tuple, not read here.
    // eslint-disable-next-line solid/reactivity
    contentInstallStore = createStore<ContentInstallStore>(
      {
        installs: {},
      },
      { name: 'contentInstallStore' },
    );
  }

  return contentInstallStore;
};
