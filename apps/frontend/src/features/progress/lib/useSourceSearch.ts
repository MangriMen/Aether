import { createMemo, type Accessor } from 'solid-js';

import { useProgressIndex } from '../model/progressStore';
import { findSourceSearch } from '../model/sourceSearch';

/** The search for the source of an instance's files that goes on now, if any. */
export const useSourceSearch = (instanceId: Accessor<string>) => {
  const index = useProgressIndex();

  return createMemo(() => findSourceSearch(index(), instanceId()));
};
