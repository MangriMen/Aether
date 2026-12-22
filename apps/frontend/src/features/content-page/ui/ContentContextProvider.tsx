import type { JSX } from '@solidjs/web';

import { createMemo, type Component, omit } from 'solid-js';

import type {
  ContentContextActions,
  ContentContextType,
  ContentContextValue,
  ContentFilters,
  ContentFiltersLock,
  ContentItem,
  InstalledContentIndexStore,
  InstallContentParams,
  ProviderId,
} from '@/features/content';
import type { Instance } from '@/features/instance';

import {
  ContentContext,
  isAtomicContentType,
  useInstallContent,
  useInstancesContents,
  usePendingContentInstalls,
} from '@/features/content';
import { useInstances } from '@/features/instance';

import { getInstallLoader } from '../model/getInstallLoader';
import { indexInstalledContent } from '../model/indexInstalledContent';

export type ContentContextProviderProps = {
  children: JSX.Element;
  instanceId: string | undefined;
  providerId: ProviderId | undefined;
  filters: ContentFilters | undefined;
  filtersLock: ContentFiltersLock | undefined;
  onFiltersChange?: (filters: ContentFilters) => void;
};

export const ContentContextProvider: Component<ContentContextProviderProps> = (
  props,
) => {
  const others = omit(
    props,
    'instanceId',
    'providerId',
    'filters',
    'filtersLock',
    'onFiltersChange',
  );

  const instances = useInstances();

  const instancesContents = useInstancesContents(() =>
    (instances.data() ?? []).map((instance) => instance.id),
  );

  const installedContentIndex = createMemo<InstalledContentIndexStore>(() => {
    const providerId = props.providerId;

    if (!providerId) {
      return { content: {} };
    }

    return {
      content: indexInstalledContent(
        instancesContents().map(({ instanceId, data }) => ({
          instanceId,
          files: Object.values(data() ?? {}),
        })),
        providerId,
      ),
    };
  });

  const value: ContentContextValue = {
    get installedContentIndex() {
      return installedContentIndex();
    },
    get instanceId() {
      return props.instanceId;
    },
    get providerId() {
      return props.providerId;
    },
    get filters() {
      return props.filters;
    },
    get filtersLock() {
      return props.filtersLock;
    },
  };

  const { mutate: installContent } = useInstallContent();
  const pendingInstalls = usePendingContentInstalls();

  const handleInstallAtomicContent = async (
    item: Pick<ContentItem, 'id' | 'contentType'>,
    instanceId?: Instance['id'],
    contentVersion?: string,
  ) => {
    const contentId = item.id;

    if (!contentId) {
      return;
    }

    const finalInstanceId = instanceId ?? props.instanceId;

    const instance = finalInstanceId
      ? instances.data()?.find((instance) => instance.id === finalInstanceId)
      : undefined;

    const providerId = props.providerId;

    const gameVersion =
      instance?.gameVersion ?? props.filters?.gameVersions?.[0];

    if (!providerId || !finalInstanceId || !gameVersion) {
      return;
    }

    if (!isAtomicContentType(item.contentType)) {
      return;
    }

    const payload: InstallContentParams = {
      type: 'atomic',
      data: {
        instanceId: finalInstanceId,
        gameVersion,
        loader: getInstallLoader(
          item.contentType,
          instance?.loader,
          props.filters?.loaders?.[0],
        ),
        contentId: item.id,
        contentType: item.contentType,
        contentVersion,
        providerId,
      },
    };

    try {
      await installContent(payload);
    } catch {
      /* empty */
    }
  };

  const handleInstallModpack = async (
    item: Pick<ContentItem, 'id' | 'contentType'>,
    contentVersion?: string,
  ) => {
    const contentId = item.id;

    if (!contentId) {
      return;
    }

    const providerId = props.providerId;

    if (!providerId) {
      return;
    }

    const payload: InstallContentParams = {
      type: 'modpack',
      data: {
        contentVersion,
        contentId,
        providerId,
      },
    };

    try {
      await installContent(payload);
    } catch {
      // empty
    }
  };

  const handleInstallContent = async (
    item: Pick<ContentItem, 'id' | 'contentType'>,
    instanceId?: Instance['id'],
    contentVersion?: string,
  ) => {
    const contentId = item.id;

    if (!contentId) {
      return;
    }

    if (item.contentType === 'modpack') {
      void handleInstallModpack(item, contentVersion);
    } else {
      void handleInstallAtomicContent(item, instanceId, contentVersion);
    }
  };

  const actions: ContentContextActions = {
    installContent: handleInstallContent,
    createIsInstalling: (contentId, instanceId) => {
      // We return a standard accessor.
      // The linter complains because it's defined inside an object.

      return () => {
        const contentId_ = contentId();

        if (!contentId_) {
          return false;
        }

        const instanceId_ = instanceId();

        return pendingInstalls().some(
          ({ type, data }) =>
            data.contentId === contentId_ &&
            // A modpack makes its own instance: it shows as installing in every place.
            (type === 'modpack' ||
              !instanceId_ ||
              data.instanceId === instanceId_),
        );
      };
    },
    createIsInstalled: (contentId, instanceId) => {
      return () => {
        const contentId_ = contentId();

        if (!contentId_) {
          return false;
        }

        const instanceId_ = instanceId();

        if (!instanceId_) {
          return false;
        }

        const installedIn = installedContentIndex().content[contentId_];

        if (!installedIn) {
          return false;
        }

        return installedIn[instanceId_] !== undefined;
      };
    },
    createInstalledVersion: (contentId, instanceId) => {
      return () => {
        const contentId_ = contentId();

        if (!contentId_) {
          return;
        }

        const instanceId_ = instanceId();

        if (!instanceId_) {
          return;
        }

        const version =
          installedContentIndex().content[contentId_]?.[instanceId_];

        return version;
      };
    },
    setFilters: (filters) => {
      props.onFiltersChange?.(filters);
    },
  };

  const context: ContentContextType = [value, actions];

  return <ContentContext value={context} {...others} />;
};
