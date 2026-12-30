import type { Component } from 'solid-js';

import type { ProviderId } from '../model/contentItem';

import { useDependencyName } from '../lib/useDependencyName';

/** One name within a sentence. */
export const KnownDependencyName: Component<{
  dependency: { contentId?: string | null; fileName?: string | null };
  providerId: ProviderId;
}> = (props) => {
  const name = useDependencyName(
    () => props.dependency,
    () => props.providerId,
  );

  return <span>{name()}</span>;
};
