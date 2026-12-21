import {
  createMemo,
  createSignal,
  Match,
  Show,
  Switch,
  type Component,
} from 'solid-js';

import type { SettingsPaneProps } from '@/shared/settings-layout';

import { usePluginProviders, usePlugins } from '@/features/plugins';
import { useTranslation } from '@/shared/i18n';
import { loadedData } from '@/shared/query';
import { SettingsPane } from '@/shared/settings-layout';
import { LoadError } from '@/shared/ui-kit';

import type { PluginSourceType } from '../model/pluginProvider';

import { pluginsPaneState } from '../model/pluginsPaneState';
import { resolvePluginProvider } from '../model/resolvePluginProvider';
import { AddPluginView } from './AddPluginView';
import { PluginDetails } from './PluginDetails';
import { PluginsPaneAddTitle } from './PluginsPaneAddTitle';
import { PluginsPaneTitle } from './PluginsPaneTitle';
import { PluginsView } from './PluginsView';
import { SkippedPluginDirsNotice } from './SkippedPluginDirsNotice';

export type PluginsPaneProps = SettingsPaneProps;

type PluginPaneTab = 'view' | 'add';

export const PluginsPane: Component<PluginsPaneProps> = (props) => {
  const [{ t }] = useTranslation();

  const plugins = usePlugins();

  const [tab, setTab] = createSignal<PluginPaneTab>('view');

  const handlePluginAdd = () => {
    setTab('add');
  };

  const handleBack = () => {
    setTab('view');
  };

  const [pluginAddProvider, setPluginAddProvider] =
    createSignal<PluginSourceType | null>(null);

  const providers = usePluginProviders();
  const providersData = () => loadedData(providers);
  const pluginsData = () => loadedData(plugins);

  // The pick only counts while the backend still offers it; else the first provider is shown.
  const addProvider = createMemo(() =>
    resolvePluginProvider(
      providersData()?.map((provider) => provider.sourceType) ?? [],
      pluginAddProvider(),
    ),
  );

  const addState = createMemo(() =>
    pluginsPaneState({
      isError: providers.isError,
      isLoading: providers.isLoading,
      count: providersData()?.length,
    }),
  );

  const paneState = createMemo(() =>
    pluginsPaneState({
      isError: plugins.isError,
      isLoading: plugins.isLoading,
      count: pluginsData()?.length,
    }),
  );

  return (
    <SettingsPane
      label={
        <Show
          when={tab() === 'view'}
          fallback={
            <PluginsPaneAddTitle
              providers={providersData() ?? []}
              provider={addProvider()}
              onProviderChange={setPluginAddProvider}
              onBackClick={handleBack}
            />
          }
        >
          <PluginsPaneTitle onPluginAddClick={handlePluginAdd} />
        </Show>
      }
      {...props}
    >
      <Show
        when={tab() === 'view'}
        fallback={
          <Switch
            fallback={
              <AddPluginView
                provider={addProvider()}
                onInstalled={handleBack}
              />
            }
          >
            <Match when={addState() === 'error'}>
              <LoadError
                variant='inline'
                message={t('common.loadFailed')}
                retryLabel={t('common.retry')}
                onRetry={() => void providers.refetch()}
              />
            </Match>
            <Match when={addState() === 'loading'}>
              <span class='text-sm text-muted-foreground' role='status'>
                {t('common.loading')}
              </span>
            </Match>
            <Match when={addState() === 'empty'}>
              <span class='text-sm text-muted-foreground' role='status'>
                {t('plugins.noProviders')}
              </span>
            </Match>
          </Switch>
        }
      >
        <SkippedPluginDirsNotice />
        <Switch
          fallback={
            <PluginsView
              class='size-full'
              plugins={pluginsData()}
              isLoading={plugins.isLoading}
              pluginDetails={PluginDetails}
            />
          }
        >
          <Match when={paneState() === 'error'}>
            <LoadError
              variant='inline'
              message={t('common.loadFailed')}
              retryLabel={t('common.retry')}
              onRetry={() => void plugins.refetch()}
            />
          </Match>
          <Match when={paneState() === 'empty'}>
            <span class='text-sm text-muted-foreground'>
              {t('plugins.noPlugins')}
            </span>
          </Match>
        </Switch>
      </Show>
    </SettingsPane>
  );
};
