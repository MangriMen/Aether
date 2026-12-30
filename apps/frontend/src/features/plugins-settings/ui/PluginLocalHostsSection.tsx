import type { ComponentProps } from '@solidjs/web';

import { For, type Component, omit } from 'solid-js';

import { TechnicalText } from '@/features/plugins';
import { useTranslation } from '@/shared/i18n';
import { Button, FieldLabel } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

export type PluginLocalHostsSectionProps = ComponentProps<'div'> & {
  /** `host` or `host:port`, as the settings list them. */
  localHosts: readonly string[];
  /** Takes one back: the plugin's requests there are refused again. */
  onRevoke: (localHost: string) => void;
  disabled?: boolean;
};

/**
 * The local addresses the user let a plugin reach, each with a way to take it back. One is added
 * only from the error that refused it, behind a warning, never typed in here.
 */
export const PluginLocalHostsSection: Component<
  PluginLocalHostsSectionProps
> = (props) => {
  const others = omit(props, 'localHosts', 'onRevoke', 'disabled', 'class');
  const [{ t }] = useTranslation();

  return (
    <div class={cn('gap-2 flex flex-col', props.class)} {...others}>
      <FieldLabel>{t('pluginSettings.localHosts.title')}</FieldLabel>
      <span class='text-sm text-muted-foreground'>
        {t('pluginSettings.localHosts.description')}
      </span>
      <ul class='rounded-lg bg-surface flex shrink-0 flex-col divide-y border'>
        <For each={props.localHosts}>
          {(localHost) => (
            <li class='gap-3 px-3 py-2 flex items-center justify-between'>
              <TechnicalText class='min-w-0 text-sm' value={localHost} />
              <Button
                size='sm'
                variant='outline'
                disabled={props.disabled}
                onClick={() => props.onRevoke(localHost)}
              >
                {t('pluginSettings.localHosts.revoke')}
              </Button>
            </li>
          )}
        </For>
      </ul>
    </div>
  );
};
