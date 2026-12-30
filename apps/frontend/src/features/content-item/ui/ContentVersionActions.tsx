import type { ComponentProps } from '@solidjs/web';

import IconMdiOpenInNew from '~icons/mdi/open-in-new';
import { Show, type Component, omit } from 'solid-js';

import type { ContentItem, ContentVersion } from '@/features/content';

import { useTranslation } from '@/shared/i18n';
import { IconButton } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { useContentVersionInstall } from '../lib/useContentVersionInstall';

export type ContentVersionActionsProps = ComponentProps<'div'> & {
  version: ContentVersion;
  /** Nothing to install until it has arrived. */
  item?: ContentItem;
};

export const ContentVersionActions: Component<ContentVersionActionsProps> = (
  props,
) => {
  const others = omit(props, 'version', 'item', 'class');

  const [{ t }] = useTranslation();

  const {
    install,
    icon,
    installLabel,
    isCurrentVersionInstalled,
    isInstalling,
  } = useContentVersionInstall(
    () => props.version,
    () => props.item,
  );

  return (
    <div class={cn('gap-1 flex', props.class)} {...others}>
      <IconButton
        class='
          enabled:group-hover:bg-primary
          enabled:group-hover:hover:bg-primary/solid-hover
          focus-visible:bg-primary bg-transparent
        '
        icon={icon()}
        aria-label={installLabel()}
        onClick={install}
        loading={isInstalling()}
        disabled={isCurrentVersionInstalled() || !props.item}
      />
      <Show when={props.version.webUrl}>
        {(href) => (
          <IconButton
            as='a'
            class='
              group-hover:hover:bg-secondary/hover
              bg-transparent
            '
            variant='secondary'
            icon={IconMdiOpenInNew}
            aria-label={t('content.openInBrowser')}
            href={href()}
            target='_blank'
            rel='noreferrer'
          />
        )}
      </Show>
    </div>
  );
};
