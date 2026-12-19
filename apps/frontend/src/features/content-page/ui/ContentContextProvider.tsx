import type { JSX } from 'solid-js';

import { createMemo, splitProps, type Component } from 'solid-js';
import { createStore, produce } from 'solid-js/store';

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
  getContentIdFromUpdateInfo,
  isAtomicContentType,
  useInstallContent,
  useInstancesContents,
} from '@/features/content';
import { useInstances } from '@/features/instance';

import { getInstallLoader } from '../model/getInstallLoader';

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
  const [local, others] = splitProps(props, [
    'instanceId',
    'providerId',
    'filters',
    'filtersLock',
    'onFiltersChange',
  ]);

  const instances = useInstances();

  const instancesContents = useInstancesContents(() =>
    (instances.data ?? []).map((instance) => instance.id),
  );

  const installedContentIndex = createMemo<InstalledContentIndexStore>(() => {
    const newContentMap: InstalledContentIndexStore['content'] = {};
    const providerId = local.providerId;

    if (!providerId || !instances.data) {
      return { content: newContentMap };
    }

    instancesContents.forEach((contents, index) => {
      if (!contents.data) {
        return;
      }

      const instance = instances.data?.[index];

      if (!instance) {
        return;
      }

      const instanceId = instance.id;

      for (const content of Object.values(contents.data)) {
        if (!content.version) {
          continue;
        }

        const contentId = getContentIdFromUpdateInfo(content, providerId);

        if (!contentId) {
          continue;
        }

        if (!newContentMap[contentId]) {
          newContentMap[contentId] = {};
        }

        if (!newContentMap[contentId][instanceId]) {
          newContentMap[contentId][instanceId] = content.version;
        }
      }
    });

    return { content: newContentMap };
  });

  const [store, setStore] = createStore<ContentContextValue>({
    get installedContentIndex() {
      return installedContentIndex();
    },
    installingContentIds: {},
    get instanceId() {
      return local.instanceId;
    },
    get providerId() {
      return local.providerId;
    },
    get filters() {
      return local.filters;
    },
    get filtersLock() {
      return local.filtersLock;
    },
  });

  const { mutateAsync: installContent } = useInstallContent();

  const handleInstallAtomicContent = async (
    item: Pick<ContentItem, 'id' | 'contentType'>,
    instanceId?: Instance['id'],
    contentVersion?: string,
  ) => {
    const contentId = item.id;

    if (!contentId) {
      return;
    }

    const finalInstanceId = instanceId ?? local.instanceId;

    const instance = finalInstanceId
      ? instances.data?.find((instance) => instance.id === finalInstanceId)
      : undefined;

    const providerId = store.providerId;

    const gameVersion =
      instance?.gameVersion ?? local.filters?.gameVersions?.[0];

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
          local.filters?.loaders?.[0],
        ),
        contentId: item.id,
        contentType: item.contentType,
        contentVersion,
        providerId,
      },
    };

    setStore(
      'installingContentIds',
      produce((ids) => {
        ids[contentId] = true;
      }),
    );

    try {
      await installContent(payload);
    } catch {
      /* empty */
    } finally {
      setStore(
        'installingContentIds',
        produce((ids) => {
          ids[contentId] = false;
        }),
      );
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

    const providerId = store.providerId;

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

    setStore(
      'installingContentIds',
      produce((ids) => {
        ids[contentId] = true;
      }),
    );

    try {
      await installContent(payload);
    } catch {
      // empty
    } finally {
      setStore(
        'installingContentIds',
        produce((ids) => {
          ids[contentId] = false;
        }),
      );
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
    createIsInstalling: (contentId) => {
      // We return a standard accessor.
      // The linter complains because it's defined inside an object.

      return () => {
        const contentId_ = contentId();

        if (!contentId_) {
          return false;
        }

        // Accessing the store key here IS reactive when this returned function
        // is eventually called inside a component's JSX or createMemo.
        return store.installingContentIds[contentId_] ?? false;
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
      local.onFiltersChange?.(filters);
    },
  };

  const context: ContentContextType = [store, actions];

  return <ContentContext.Provider value={context} {...others} />;
};
