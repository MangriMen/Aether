import { createRoot, runWithOwner, type Owner } from 'solid-js';

/**
 * A root for what outlives the call that makes it (an imperative toast, say), made under `owner`
 * so it reads that owner's contexts. Give the owner of a hook body, not of an effect: a root made
 * under an effect goes when the effect reruns.
 */
export const createRootUnder = <T>(
  owner: Owner | null,
  fn: (dispose: () => void) => T,
): T | undefined => runWithOwner(owner, () => createRoot(fn));
