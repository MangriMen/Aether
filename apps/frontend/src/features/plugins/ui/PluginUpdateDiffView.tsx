import { For, Show, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { isNil } from '@/shared/utils';

import type { PluginUpdateDiff } from '../model/plugin';

import { cleanPluginText } from '../model/pluginText';
import { PluginChangeList } from './PluginChangeList';

export type PluginUpdateDiffViewProps = {
  diff: PluginUpdateDiff;
  /** Said when the plugin asks for more that can harm; by default, that a new version does. */
  riskText?: string | undefined;
};

/** What a build asks for against the one the user knows, as the core compared them. */
export const PluginUpdateDiffView: Component<PluginUpdateDiffViewProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  const capability = (c: PluginUpdateDiff['addedCapabilities'][number]) => {
    const kind = t(`plugins.updateDialog.capabilityKind.${c.kind}`);

    return { text: `${cleanPluginText(c.name)} (${kind})` };
  };

  const warnings = (): (string | undefined)[] => [
    ...props.diff.addedRisks.map((risk) => t(`plugin.hostRisk.${risk}`)),
    ...(props.diff.addedAllowedHosts.some((host) => host.wide)
      ? [t('plugin.allowedHostsWide')]
      : []),
  ];

  return (
    <Show
      when={!props.diff.isEmpty}
      fallback={<p class='text-sm'>{t('plugins.updateDialog.noChanges')}</p>}
    >
      <div
        class='gap-3 flex shrink-0 flex-col'
        data-testid='plugin-update-diff'
      >
        <Show when={props.diff.addsRisk}>
          <div
            role='alert'
            class='gap-1 rounded-md p-3 flex flex-col border border-warning'
          >
            <span class='text-sm font-medium text-warning-soft-foreground'>
              {props.riskText ?? t('plugins.updateDialog.addsRisk')}
            </span>
            <For each={warnings()}>
              {(text) => (
                <span class='text-sm text-warning-soft-foreground'>{text}</span>
              )}
            </For>
          </div>
        </Show>
        <PluginChangeList
          label={t('plugins.updateDialog.addedHostFunctions')}
          items={props.diff.addedHostFunctions.map((f) => ({
            text: f.name,
            warn: !isNil(f.risk),
            technical: true,
          }))}
        />
        <PluginChangeList
          label={t('plugins.updateDialog.addedHosts')}
          items={props.diff.addedAllowedHosts.map((host) => ({
            text: host.entry,
            warn: host.wide,
            technical: true,
          }))}
        />
        <PluginChangeList
          label={t('plugins.updateDialog.addedCapabilities')}
          items={props.diff.addedCapabilities.map(capability)}
        />
        <PluginChangeList
          label={t('plugins.updateDialog.changedCapabilities')}
          items={props.diff.changedCapabilities.map(capability)}
        />
        <PluginChangeList
          label={t('plugins.updateDialog.removedHostFunctions')}
          items={props.diff.removedHostFunctions.map((f) => ({
            text: f.name,
            technical: true,
          }))}
        />
        <PluginChangeList
          label={t('plugins.updateDialog.removedHosts')}
          items={props.diff.removedAllowedHosts.map((entry) => ({
            text: entry,
            technical: true,
          }))}
        />
        <PluginChangeList
          label={t('plugins.updateDialog.removedCapabilities')}
          items={props.diff.removedCapabilities.map(capability)}
        />
      </div>
    </Show>
  );
};
