import type { JSX } from '@solidjs/web';

import { Show, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';

import type { SourceWarning } from '../model/pluginUpdateSource';

import { PluginRepository } from './PluginRepository';

/** Warns that a plugin comes from another repository than the user may expect. */
export const PluginSourceWarning: Component<{
  /** Where it comes from. */
  identifier: string;
  warning: SourceWarning;
  /** Another alert beside it is read out: a second at the same moment would cut it off. */
  isQuiet?: boolean;
  children?: JSX.Element;
}> = (props) => {
  const [{ t }] = useTranslation();

  return (
    <div
      role={props.isQuiet ? undefined : 'alert'}
      class='gap-3 rounded-md p-3 text-sm flex shrink-0 flex-col border border-warning'
    >
      <span class='font-medium text-warning-soft-foreground'>
        {props.warning.message}
      </span>
      {/* Under one another in the same letters: a look-alike name stands out. */}
      <PluginRepository
        label={t('plugins.updateDialog.source')}
        identifier={props.identifier}
      />
      <Show when={props.warning.expected}>
        {(expected) => <PluginRepository {...expected()} />}
      </Show>
      {props.children}
    </div>
  );
};
