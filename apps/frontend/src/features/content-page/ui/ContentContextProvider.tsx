import type { JSX } from '@solidjs/web';

import {
  createMemo,
  type Component,
  createStore,
  omit,
  onFlush,
} from 'solid-js';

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
} from '@/features/content';
import { useInstances } from '@/features/instance';

import { getInstallLoader } from '../model/getInstallLoader';
import { indexInstalledContent } from '../model/indexInstalledContent';

/** Stands for the instance a modpack install creates: it has no id yet. */
const NEW_INSTANCE = '';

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

  const [store, setStore] = createStore<ContentContextValue>({
    get installedContentIndex() {
      return installedContentIndex();
    },
    installingContent: {},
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
  });

  const setInstalling = (
    contentId: string,
    instanceId: Instance['id'],
    installing: boolean,
  ) => {
    setStore((store) => {
      store.installingContent[contentId] ??= {};
      store.installingContent[contentId][instanceId] = installing;
    });
  };

  const { mutate: installContent } = useInstallContent();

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

    const providerId = store.providerId;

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

    // `mutate` holds writes queued before it: without onFlush the flag shows only once the install ends.
    onFlush(() => setInstalling(contentId, finalInstanceId, true));

    try {
      await installContent(payload);
    } catch {
      /* empty */
    } finally {
      setInstalling(contentId, finalInstanceId, false);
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

    onFlush(() => setInstalling(contentId, NEW_INSTANCE, true));

    try {
      await installContent(payload);
    } catch {
      // empty
    } finally {
      setInstalling(contentId, NEW_INSTANCE, false);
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

        // Accessing the store key here IS reactive when this returned function
        // is eventually called inside a component's JSX or createMemo.
        const installingInto = store.installingContent[contentId_];

        if (!installingInto) {
          return false;
        }

        const instanceId_ = instanceId();

        if (!instanceId_) {
          return Object.values(installingInto).some(Boolean);
        }

        return Boolean(
          installingInto[instanceId_] || installingInto[NEW_INSTANCE],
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

  const context: ContentContextType = [store, actions];

  return <ContentContext value={context} {...others} />;
};
