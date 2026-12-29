import type { ComponentProps } from '@solidjs/web';

import { For, Match, Switch, type Component, omit } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { Badge, FieldLabel } from '@/shared/ui-kit';
import { cn, isNil } from '@/shared/utils';

import type { HostFunctionRisk } from '../model/plugin';

export type PluginHostFunctionsSectionProps = ComponentProps<'div'> & {
  /** `null`/`undefined`: the manifest does not declare `api.hostFunctions`. */
  hostFunctions: string[] | null | undefined;
  /** What the core warns about in `hostFunctions`. */
  risks: HostFunctionRisk[];
};

/** The host functions a plugin is linked with — what it may ask the launcher to do. */
export const PluginHostFunctionsSection: Component<
  PluginHostFunctionsSectionProps
> = (props) => {
  const others = omit(props, 'hostFunctions', 'risks', 'class');
  const [{ t }] = useTranslation();

  return (
    <div class={cn('gap-2 flex flex-col', props.class)} {...others}>
      <FieldLabel>{t('plugin.hostFunctions')}</FieldLabel>
      <span class='text-sm text-muted-foreground'>
        {t('plugin.hostFunctionsDescription')}
      </span>
      <For each={props.risks}>
        {(risk) => (
          <span class='text-sm text-warning-soft-foreground'>
            {t(`plugin.hostRisk.${risk}`)}
          </span>
        )}
      </For>
      <Switch>
        <Match when={isNil(props.hostFunctions)}>
          <span class='text-sm text-warning-soft-foreground'>
            {t('plugin.hostFunctionsNotDeclared')}
          </span>
        </Match>
        <Match when={props.hostFunctions?.length === 0}>
          <span class='text-sm'>{t('plugin.hostFunctionsNone')}</span>
        </Match>
        <Match when={props.hostFunctions}>
          {(hostFunctions) => (
            <div class='gap-1.5 flex flex-wrap'>
              <For each={hostFunctions()}>
                {(name) => (
                  <Badge variant='outline' class='font-mono'>
                    {name}
                  </Badge>
                )}
              </For>
            </div>
          )}
        </Match>
      </Switch>
    </div>
  );
};
