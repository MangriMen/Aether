import { For, Show, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { Badge, FieldLabel } from '@/shared/ui-kit';
import { isNil } from '@/shared/utils';

import type { PluginUpdateDiff } from '../model/plugin';

const ChangeList: Component<{
  label: string | undefined;
  /** Shown only when it has items. */
  items: { text: string; warn?: boolean; mono?: boolean }[];
}> = (props) => (
  <Show when={props.items.length > 0}>
    <div class='gap-1.5 flex flex-col'>
      <FieldLabel>{props.label}</FieldLabel>
      <div class='gap-1.5 flex flex-wrap'>
        <For each={props.items}>
          {(item) => (
            <Badge
              variant={item.warn ? 'warning' : 'outline'}
              class={item.mono ? 'font-mono' : undefined}
            >
              {item.text}
            </Badge>
          )}
        </For>
      </div>
    </div>
  </Show>
);

/** What the new version asks for against the installed one, as the core compared it. */
export const PluginUpdateDiffView: Component<{ diff: PluginUpdateDiff }> = (
  props,
) => {
  const [{ t }] = useTranslation();

  const capability = (c: PluginUpdateDiff['addedCapabilities'][number]) => {
    const kind = t(`plugins.updateDialog.capabilityKind.${c.kind}`);

    return { text: `${c.name} (${kind})` };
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
      <div class='gap-3 flex flex-col' data-testid='plugin-update-diff'>
        <Show when={props.diff.addsRisk}>
          <div
            role='alert'
            class='gap-1 rounded-md p-3 flex flex-col border border-warning'
          >
            <span class='text-sm font-medium text-warning-soft-foreground'>
              {t('plugins.updateDialog.addsRisk')}
            </span>
            <For each={warnings()}>
              {(text) => (
                <span class='text-sm text-warning-soft-foreground'>{text}</span>
              )}
            </For>
          </div>
        </Show>
        <ChangeList
          label={t('plugins.updateDialog.addedHostFunctions')}
          items={props.diff.addedHostFunctions.map((f) => ({
            text: f.name,
            warn: !isNil(f.risk),
            mono: true,
          }))}
        />
        <ChangeList
          label={t('plugins.updateDialog.addedHosts')}
          items={props.diff.addedAllowedHosts.map((host) => ({
            text: host.entry,
            warn: host.wide,
            mono: true,
          }))}
        />
        <ChangeList
          label={t('plugins.updateDialog.addedCapabilities')}
          items={props.diff.addedCapabilities.map(capability)}
        />
        <ChangeList
          label={t('plugins.updateDialog.changedCapabilities')}
          items={props.diff.changedCapabilities.map(capability)}
        />
        <ChangeList
          label={t('plugins.updateDialog.removedHostFunctions')}
          items={props.diff.removedHostFunctions.map((f) => ({
            text: f.name,
            mono: true,
          }))}
        />
        <ChangeList
          label={t('plugins.updateDialog.removedHosts')}
          items={props.diff.removedAllowedHosts.map((entry) => ({
            text: entry,
            mono: true,
          }))}
        />
        <ChangeList
          label={t('plugins.updateDialog.removedCapabilities')}
          items={props.diff.removedCapabilities.map(capability)}
        />
      </div>
    </Show>
  );
};
