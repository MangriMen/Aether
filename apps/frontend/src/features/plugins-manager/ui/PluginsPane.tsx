import { createMemo, createSignal, Show, type Component } from 'solid-js';

import type { SettingsPaneProps } from '@/shared/settings-layout';

import {
  useAnsweredPluginProviders,
  usePluginProviders,
  usePlugins,
} from '@/features/plugins';
import { useTranslation } from '@/shared/i18n';
import { SettingsPane } from '@/shared/settings-layout';
import { QueryBoundary, SkeletonList } from '@/shared/ui-kit';

import type { PluginSourceType } from '../model/pluginProvider';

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
  const providers = usePluginProviders();
  // The title shows the providers without waiting for them: it is outside the boundary.
  const { data: answeredProviders } = useAnsweredPluginProviders();

  const [tab, setTab] = createSignal<PluginPaneTab>('view');

  const handlePluginAdd = () => {
    setTab('add');
  };

  const handleBack = () => {
    setTab('view');
  };

  const [pluginAddProvider, setPluginAddProvider] =
    createSignal<PluginSourceType | null>(null);

  // The pick only counts while the backend still offers it; else the first provider is shown.
  const addProvider = createMemo(() =>
    resolvePluginProvider(
      answeredProviders()?.map((provider) => provider.sourceType) ?? [],
      pluginAddProvider(),
    ),
  );

  return (
    <SettingsPane
      label={
        <Show
          when={tab() === 'view'}
          fallback={
            <PluginsPaneAddTitle
              providers={answeredProviders() ?? []}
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
          <QueryBoundary
            query={providers}
            fallback={
              <span class='text-sm text-muted-foreground' role='status'>
                {t('common.loading')}
              </span>
            }
            errorVariant='inline'
            errorMessage={t('common.loadFailed')}
            retryLabel={t('common.retry')}
          >
            {(list) => (
              <Show
                when={list().length > 0}
                fallback={
                  <span class='text-sm text-muted-foreground' role='status'>
                    {t('plugins.noProviders')}
                  </span>
                }
              >
                <AddPluginView
                  provider={addProvider()}
                  onInstalled={handleBack}
                />
              </Show>
            )}
          </QueryBoundary>
        }
      >
        <SkippedPluginDirsNotice />
        <QueryBoundary
          query={plugins}
          fallback={
            <div class='gap-1 p-px flex flex-col'>
              <SkeletonList itemsCount={3} height={60} radius={6} />
            </div>
          }
          errorVariant='inline'
          errorMessage={t('common.loadFailed')}
          retryLabel={t('common.retry')}
        >
          {(list) => (
            <Show
              when={list().length > 0}
              fallback={
                <span class='text-sm text-muted-foreground'>
                  {t('plugins.noPlugins')}
                </span>
              }
            >
              <PluginsView
                class='size-full'
                plugins={list()}
                pluginDetails={PluginDetails}
              />
            </Show>
          )}
        </QueryBoundary>
      </Show>
    </SettingsPane>
  );
};
