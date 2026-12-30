import { createMemo, createSignal } from 'solid-js';

import { useInstances } from '@/features/instance';

export type InstallTargetTab = 'existing' | 'new';

/** Which tab of the install dialog is open. */
export const useInstallTargetTab = () => {
  const instances = useInstances();
  const [chosen, choose] = createSignal<InstallTargetTab>();

  // Decided once, with the first answer: an instance that appears later does not move the user.
  const initial = createMemo<InstallTargetTab | undefined>((previous) => {
    const count = instances.data()?.length;

    if (previous || count === undefined) {
      return previous;
    }

    return count === 0 ? 'new' : 'existing';
  });

  const tab = () => chosen() ?? initial() ?? 'existing';

  // The form asks for the manifests: not before its tab is seen, and it keeps its input after.
  const isNewSeen = createMemo<boolean>(
    (previous) => Boolean(previous) || tab() === 'new',
  );

  return { tab, choose, isNewSeen };
};
