import type { DialogRootProps } from '@kobalte/core/dialog';

import IconMdiAlert from '~icons/mdi/alert';
import IconMdiDownload from '~icons/mdi/download';
import { Show, type Component, omit } from 'solid-js';

import type { Instance } from '@/features/instance';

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
} from '@/shared/ui-kit';

import type {
  ContentFilters,
  ContentItem,
  ContentVersion,
  ProviderId,
} from '../model/contentItem';

import { useVersionChoice } from '../lib/useVersionChoice';
import { findMisfit, type ContentFitFacts } from '../model/contentFit';
import { ContentType } from '../model/contentType';
import { loaderSetup } from '../model/loaderSetup';
import { ContentVersionField } from './ContentVersionField';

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

  const choice = useVersionChoice({
    get item() {
      return props.item;
    },
    get providerId() {
      return props.providerId;
    },
    get filters() {
      return props.filters;
    },
    get instance() {
      return props.instance;
    },
    get askedId() {
      return props.version?.id;
    },
  });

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

    // Only mods depend on a loader.
    const target =
      props.item.contentType === ContentType.Mod && loader !== 'vanilla'
        ? loaderSetup(props.instance)
        : gameVersion;

    if (props.version) {
      return t('content.unsuitable.versionNotFor', {
        // With the game version right, it is the loader the version lacks.
        version: misfit?.kind === 'gameVersion' ? gameVersion : target,
      });
    }

    return t('content.unsuitable.noVersion', { version: target });
  };

  const setup = () =>
    props.instance.loader === 'vanilla'
      ? t('content.unsuitable.vanilla', {
          version: props.instance.gameVersion,
        })
      : loaderSetup(props.instance);

  const handleInstall = () => {
    props.onInstall(choice.versionId());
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
              setup: setup(),
            })}
          </DialogDescription>
        </DialogHeader>
        <p>
          {reason()} {choice.isFitting() ? '' : t('content.unsuitable.risk')}
        </p>
        <ContentVersionField choice={choice} />
        <DialogFooter>
          <Button
            variant={choice.isFitting() ? 'default' : 'warning'}
            disabled={!choice.canInstall()}
            onClick={handleInstall}
          >
            <Show when={!choice.isFitting()} fallback={<IconMdiDownload />}>
              <IconMdiAlert />
            </Show>
            {choice.isFitting()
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
