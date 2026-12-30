import type { DialogRootProps } from '@kobalte/core/dialog';

import IconMdiAlert from '~icons/mdi/alert';
import IconMdiDownload from '~icons/mdi/download';
import { createMemo, createSignal, Show, type Component, omit } from 'solid-js';

import type { Instance } from '@/features/instance';

import { isUnsupportedOperationError } from '@/features/errors';
import { MOD_LOADER_NAMES } from '@/features/minecraft';
import { formatAlternatives } from '@/shared/format';
import { useTranslation } from '@/shared/i18n';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  LoadError,
  Skeleton,
} from '@/shared/ui-kit';

import type {
  ContentFilters,
  ContentItem,
  ContentVersion,
  ProviderId,
} from '../model/contentItem';

import { useContentVersions } from '../api/contentQueries';
import {
  findMisfit,
  offeredVersions,
  pickDefaultVersion,
  type ContentFitFacts,
} from '../model/contentFit';
import { ContentType } from '../model/contentType';
import { ContentVersionSelect } from './ContentVersionSelect';

export type UnsuitableContentDialogProps = DialogRootProps & {
  item: ContentItem;
  /** The version the user pressed; without it the item as a whole was asked for. */
  version?: Pick<ContentVersion, 'id'> & ContentFitFacts;
  instance: Pick<Instance, 'name' | 'gameVersion' | 'loader'>;
  providerId: ProviderId;
  filters?: ContentFilters;
  /** Without an id where the provider lists no versions: it picks one itself. */
  onInstall: (versionId?: ContentVersion['id']) => void;
};

/** Nothing fits the instance: says why, and installs a version named by the user anyway. */
export const UnsuitableContentDialog: Component<
  UnsuitableContentDialogProps
> = (props) => {
  const others = omit(
    props,
    'item',
    'version',
    'instance',
    'providerId',
    'filters',
    'onInstall',
  );

  const [{ t, locale }] = useTranslation();

  const list = useContentVersions(() => ({
    contentId: props.item.id,
    providerId: { ...props.providerId },
  }));

  const isUnlisted = () =>
    list.isFailed() && isUnsupportedOperationError(list.error());

  const versions = createMemo(() =>
    offeredVersions(
      list.data() ?? [],
      props.item.contentType,
      props.version?.id,
    ),
  );

  const [chosen, setChosen] = createSignal<ContentVersion>();

  const selected = createMemo(
    () =>
      chosen() ??
      versions().find(({ id }) => id === props.version?.id) ??
      pickDefaultVersion(
        versions(),
        props.item.contentType,
        props.filters,
        props.instance,
      ),
  );

  // A version from the list that does fit is installed with no warning.
  const isFitting = () => {
    const version = selected();

    return (
      version !== undefined &&
      version.id !== props.version?.id &&
      version.gameVersions.length > 0 &&
      !findMisfit(props.item.contentType, version, props.instance)
    );
  };

  const reason = () => {
    const { gameVersion, loader } = props.instance;
    const misfit = findMisfit(
      props.item.contentType,
      props.version ?? props.item,
      props.instance,
    );

    if (misfit?.kind === 'loader') {
      const loaders = formatAlternatives(
        misfit.loaders.map((name) => MOD_LOADER_NAMES[name]),
        locale(),
      );

      return loader === 'vanilla'
        ? t('content.unsuitable.needsLoaderVanilla', { loaders })
        : t('content.unsuitable.needsLoader', {
            loaders,
            loader: MOD_LOADER_NAMES[loader],
          });
    }

    if (props.version) {
      return t('content.unsuitable.versionNotFor', { version: gameVersion });
    }

    // Only mods depend on a loader.
    const target =
      props.item.contentType === ContentType.Mod && loader !== 'vanilla'
        ? `${MOD_LOADER_NAMES[loader]} ${gameVersion}`
        : gameVersion;

    return t('content.unsuitable.noVersion', { version: target });
  };

  // The version named by the button needs no list to be installed.
  const versionId = () => selected()?.id ?? props.version?.id;
  const canInstall = () => isUnlisted() || versionId() !== undefined;

  const handleInstall = () => {
    props.onInstall(versionId());
    others.onOpenChange?.(false);
  };

  return (
    <Dialog {...others}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>
            {props.version
              ? t('content.unsuitable.versionTitle')
              : t('content.unsuitable.title')}
          </DialogTitle>
          <DialogDescription>
            {t('content.unsuitable.into', {
              name: props.item.name,
              instance: props.instance.name,
              setup:
                props.instance.loader === 'vanilla'
                  ? t('content.unsuitable.vanilla', {
                      version: props.instance.gameVersion,
                    })
                  : `${MOD_LOADER_NAMES[props.instance.loader]} ${props.instance.gameVersion}`,
            })}
          </DialogDescription>
        </DialogHeader>
        <p>
          {reason()} {isFitting() ? '' : t('content.unsuitable.risk')}
        </p>
        <Show when={!isUnlisted()}>
          <Show
            when={!list.isFailed()}
            fallback={
              <LoadError
                variant='inline'
                message={t('content.unsuitable.versionsFailed')}
                onRetry={list.refetch}
              />
            }
          >
            <div class='gap-1 flex min-w-0 flex-col'>
              <span class='text-sm font-medium'>
                {t('content.unsuitable.version')}
              </span>
              <Show when={list.data()} fallback={<Skeleton height={36} />}>
                <ContentVersionSelect
                  versions={versions()}
                  value={selected()}
                  onChange={setChosen}
                  label={t('content.unsuitable.version')}
                />
              </Show>
            </div>
          </Show>
        </Show>
        <DialogFooter>
          <Button
            variant={isFitting() ? 'default' : 'warning'}
            disabled={!canInstall()}
            onClick={handleInstall}
          >
            <Show when={!isFitting()} fallback={<IconMdiDownload />}>
              <IconMdiAlert />
            </Show>
            {isFitting()
              ? t('common.install')
              : t('content.unsuitable.installAnyway')}
          </Button>
          <Button
            variant='secondary'
            onClick={() => others.onOpenChange?.(false)}
          >
            {t('common.cancel')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
