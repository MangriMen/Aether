import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { Match, Switch, omit } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { cn } from '@/shared/utils';

import type { PluginSourceType } from '../model/pluginProvider';

import { InstallFromGithubView } from './InstallFromGithubView';

export type AddPluginViewProps = ComponentProps<'div'> & {
  provider?: PluginSourceType | null;
  onInstalled?: () => void;
};

export const AddPluginView: Component<AddPluginViewProps> = (props) => {
  const others = omit(props, 'provider', 'class', 'onInstalled');

  const [{ t }] = useTranslation();

  return (
    <div class={cn('p-0.5 flex flex-col', props.class)} {...others}>
      <Switch
        fallback={
          <span class='text-sm text-muted-foreground' role='status'>
            {t('plugins.unsupportedProvider')}
          </span>
        }
      >
        <Match when={props.provider === 'github'}>
          <InstallFromGithubView onInstalled={props.onInstalled} />
        </Match>
      </Switch>
    </div>
  );
};
