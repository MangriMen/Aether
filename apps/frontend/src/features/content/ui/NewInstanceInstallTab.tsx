import { onFlush, snapshot, type Component } from 'solid-js';

import type { NewInstance } from '@/features/instance';

import { CreateInstanceForm } from '@/features/instance-create';

import type { ContentItem, ProviderId } from '../model/contentItem';

import { useCreateAndInstallContent } from '../api/contentMutations';
import { createContentLoaderChoices } from '../lib/createContentLoaderChoices';
import { type AskedVersion } from '../model/contentFit';
import { KnownDependencies } from './KnownDependencies';
import { NewInstanceInstallFooter } from './NewInstanceInstallFooter';

export type NewInstanceInstallTabProps = {
  item: ContentItem;
  /** Only this version is installed. */
  version?: AskedVersion;
  providerId: ProviderId | undefined;
  onCloseDialog: () => void;
};

/** A new instance to install the content into, made with what the content runs on. */
export const NewInstanceInstallTab: Component<NewInstanceInstallTabProps> = (
  props,
) => {
  const choices = createContentLoaderChoices(props);
  const createAndInstall = useCreateAndInstallContent();

  const handleSubmit = async (instance: NewInstance) => {
    if (!props.providerId) {
      return;
    }

    // Copies: the request outlives the dialog, and these may be stores.
    const { id, name, contentType } = props.item;
    const request = {
      instance,
      item: { id, name, contentType },
      providerId: snapshot(props.providerId),
      contentVersion: props.version?.id,
    };

    // `mutate` holds writes queued before it: without onFlush the dialog closes only once the
    // whole chain ends.
    onFlush(() => props.onCloseDialog());

    try {
      await createAndInstall.mutate(request);
    } catch {
      // The mutation shows the error.
    }
  };

  return (
    <CreateInstanceForm
      class='grow'
      choices={choices}
      onSubmit={handleSubmit}
      isFooterWide
      footer={(canSubmit) => (
        <NewInstanceInstallFooter
          name={props.item.name}
          versionNumber={props.version?.versionNumber}
          canSubmit={canSubmit() && props.providerId !== undefined}
          needs={
            <KnownDependencies
              item={props.item}
              version={props.version}
              providerId={props.providerId}
            />
          }
        />
      )}
    />
  );
};
