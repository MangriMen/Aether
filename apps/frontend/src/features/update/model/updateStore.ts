import { createStore, type StoreReturn } from 'solid-js';

interface UpdateStore {
  isUpdating: boolean;
}

let updateStore: StoreReturn<UpdateStore> | undefined;

const getOrCreateUpdateStore = () => {
  if (!updateStore) {
    // The store is a module singleton kept whole as a tuple, not read here.
    // eslint-disable-next-line solid/reactivity
    updateStore = createStore<UpdateStore>(
      {
        isUpdating: false,
      },
      { name: 'updateStore' },
    );
  }

  return updateStore;
};

export const useUpdateStore = () => {
  return getOrCreateUpdateStore();
};
