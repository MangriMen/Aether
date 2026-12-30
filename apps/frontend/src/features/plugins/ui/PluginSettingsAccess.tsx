import { Show, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';

import type { PluginSettings } from '../model/pluginSettings';

import { getSettingsAccess } from '../model/pluginAccess';
import { PluginAccessList } from './PluginAccessList';

export type PluginSettingsAccessProps = {
  label: string | undefined;
  settings: PluginSettings | null | undefined;
  /** The sites the core warns about; those not in `settings` do not count. */
  wideHosts: string[];
  /** What the user can do about it. */
  note?: string | undefined;
};

/** The access a plugin's settings file gives it, whoever wrote it there. */
export const PluginSettingsAccess: Component<PluginSettingsAccessProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  const access = () => getSettingsAccess(props.settings, t);
  const hasWideHost = () =>
    props.settings?.allowedHosts.some((host) => props.wideHosts.includes(host));

  return (
    <Show when={access().length > 0}>
      <div
        class='gap-2 rounded-md p-3 flex shrink-0 flex-col border border-warning'
        data-testid='plugin-settings-access'
      >
        <PluginAccessList label={props.label} access={access()} />
        <Show when={hasWideHost()}>
          <span class='text-sm text-warning-soft-foreground'>
            {t('plugin.allowedHostsWide')}
          </span>
        </Show>
        <Show when={props.note}>
          {(note) => (
            <span class='text-sm text-muted-foreground'>{note()}</span>
          )}
        </Show>
      </div>
    </Show>
  );
};
