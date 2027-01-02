import type { ComponentProps } from '@solidjs/web';

import IconMdiAlert from '~icons/mdi/alert';
import IconMdiOpenInNew from '~icons/mdi/open-in-new';
import { Show, type Component, omit } from 'solid-js';

import type { ContentItem, ContentVersion } from '@/features/content';

import { useTranslation } from '@/shared/i18n';
import { CombinedTooltip, IconButton } from '@/shared/ui-kit';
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
    misfit,
  } = useContentVersionInstall(
    () => props.version,
    () => props.item,
  );

  return (
    <div class={cn('gap-1 flex', props.class)} {...others}>
      <CombinedTooltip
        as='div'
        class='size-min'
        label={misfit() ?? ''}
        disableTooltip={!misfit()}
      >
        <IconButton
          class={cn('bg-transparent', {
            // The primary text color is the one of the row it rests on by day.
            [`
              text-foreground
              enabled:group-hover:bg-primary
              enabled:group-hover:text-primary-foreground
              enabled:group-hover:hover:bg-primary/solid-hover
              focus-visible:bg-primary
              focus-visible:text-primary-foreground
            `]: !misfit(),
            [`
              text-warning-soft-foreground
              enabled:group-hover:bg-warning-soft
              enabled:group-hover:hover:bg-warning-soft/solid-hover
              focus-visible:bg-warning-soft
              [&_svg]:fill-warning-soft-foreground
              enabled:active:bg-warning-soft/solid-active
            `]: Boolean(misfit()),
          })}
          icon={misfit() ? IconMdiAlert : icon()}
          aria-label={
            misfit() ? `${installLabel()}. ${misfit()}` : installLabel()
          }
          onClick={install}
          loading={isInstalling()}
          disabled={!props.item}
          aria-disabled={isCurrentVersionInstalled() ? 'true' : undefined}
        />
      </CombinedTooltip>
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
