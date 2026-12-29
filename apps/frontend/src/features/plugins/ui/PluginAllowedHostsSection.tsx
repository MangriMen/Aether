import type { ComponentProps } from '@solidjs/web';

import { For, Show, type Component, omit } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { Badge, FieldLabel } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

export type PluginAllowedHostsSectionProps = ComponentProps<'div'> & {
  allowedHosts: string[];
  /** The entries the core finds wide. */
  wideHosts: string[];
};

/** The sites a plugin asks to reach, with a warning on an entry that admits almost any site. */
export const PluginAllowedHostsSection: Component<
  PluginAllowedHostsSectionProps
> = (props) => {
  const others = omit(props, 'allowedHosts', 'wideHosts', 'class');
  const [{ t }] = useTranslation();

  return (
    <div class={cn('gap-2 flex flex-col', props.class)} {...others}>
      <FieldLabel>{t('plugin.allowedHosts')}</FieldLabel>
      <span class='text-sm text-muted-foreground'>
        {t('plugin.allowedHostsDescription')}
      </span>
      <Show
        when={props.allowedHosts.length > 0}
        fallback={<span class='text-sm'>{t('plugin.allowedHostsNone')}</span>}
      >
        <div class='gap-1.5 flex flex-wrap'>
          <For each={props.allowedHosts}>
            {(host) => (
              <Badge variant='outline' class='font-mono'>
                {host}
              </Badge>
            )}
          </For>
        </div>
      </Show>
      <Show when={props.wideHosts.length > 0}>
        <span class='text-sm text-warning-soft-foreground'>
          {t('plugin.allowedHostsWide')}
        </span>
      </Show>
    </div>
  );
};
