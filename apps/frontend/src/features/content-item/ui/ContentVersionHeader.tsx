import { Dynamic } from '@solidjs/web';
import IconMdiAlert from '~icons/mdi/alert';
import { Show, type Component } from 'solid-js';

import type { ContentItem, ContentVersion } from '@/features/content';

import {
  ContentDependencyPreview,
  ContentMisfitNote,
  ContentVersionTypeBadge,
} from '@/features/content';
import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui-kit';

import { useContentVersionInstall } from '../lib/useContentVersionInstall';
import { ContentOpenInBrowserButton } from './ContentOpenInBrowserButton';

/** The name of an open version and the one button that installs it. */
export const ContentVersionHeader: Component<{
  version: ContentVersion;
  item: ContentItem | undefined;
}> = (props) => {
  const [{ t }] = useTranslation();

  const {
    install,
    icon,
    installLabel,
    isCurrentVersionInstalled,
    isInstalling,
    isOnItsWay,
    misfit,
  } = useContentVersionInstall(
    () => props.version,
    () => props.item,
  );

  return (
    <div class='gap-3 flex flex-wrap items-center justify-between'>
      <ContentDependencyPreview
        class='order-last w-full'
        item={
          props.item && {
            ...props.item,
            id: props.version.contentId,
          }
        }
        versionId={props.version.id}
        isHidden={
          isCurrentVersionInstalled() || isOnItsWay() || Boolean(misfit())
        }
      />
      <div class='gap-1 flex min-w-0 flex-col wrap-anywhere'>
        <div class='gap-2 flex flex-wrap items-center'>
          <h2 class='text-xl font-semibold text-foreground'>
            {props.version.name || props.version.versionNumber}
          </h2>
          <ContentVersionTypeBadge
            type={props.version.versionType}
            label={t(`contentVersion.channels.${props.version.versionType}`)}
          />
        </div>
        <span class='text-muted-foreground'>{props.version.versionNumber}</span>
      </div>

      <div class='gap-1 ml-auto flex flex-col items-end'>
        <div class='gap-2 flex'>
          <Button
            class='max-w-80'
            variant={misfit() ? 'warning' : 'default'}
            onClick={install}
            loading={isInstalling()}
            disabled={isCurrentVersionInstalled() || !props.item}
          >
            <Dynamic
              class='shrink-0'
              component={misfit() ? IconMdiAlert : icon()}
            />
            <span class='truncate'>
              {installLabel(props.version.versionNumber)}
            </span>
          </Button>
          <Show when={props.version.webUrl}>
            {(href) => <ContentOpenInBrowserButton href={href()} />}
          </Show>
        </div>
        <ContentMisfitNote misfit={misfit()} />
      </div>
    </div>
  );
};
