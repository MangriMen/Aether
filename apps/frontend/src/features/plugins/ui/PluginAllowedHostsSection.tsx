import type { ComponentProps } from '@solidjs/web';

import { Show, type Component, omit } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { FieldLabel } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { PluginChipList } from './PluginChipList';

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
      {/* Before the list: a long one would push the warning out of sight. */}
      <Show when={props.wideHosts.length > 0}>
        <span class='text-sm text-warning-soft-foreground'>
          {t('plugin.allowedHostsWide')}
        </span>
      </Show>
      <Show
        when={props.allowedHosts.length > 0}
        fallback={<span class='text-sm'>{t('plugin.allowedHostsNone')}</span>}
      >
        <PluginChipList items={props.allowedHosts} warn={props.wideHosts} />
      </Show>
    </div>
  );
};
