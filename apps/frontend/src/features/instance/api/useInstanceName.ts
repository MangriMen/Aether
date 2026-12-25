import type { Instance } from '../model/instance';

import { useInstances } from './instanceQueries';

/** For a message about an instance: its name, or its id while the list has no answer. */
export const useInstanceName = () => {
  const instances = useInstances();

  return (id: Instance['id']): string =>
    instances.data()?.find((instance) => instance.id === id)?.name ?? id;
};
