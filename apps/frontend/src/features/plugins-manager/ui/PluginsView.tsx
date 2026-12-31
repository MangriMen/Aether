import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import IconMdiArrowLeft from '~icons/mdi/arrow-left';
import { Show, createSignal, omit } from 'solid-js';

import type { Plugin } from '@/features/plugins';

import { useThemeContext } from '@/features/appearance';
import { useTranslation } from '@/shared/i18n';
import { Button, Separator } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { PluginDetails } from './PluginDetails';

import { useNarrowPluginDetails } from '../lib/useNarrowPluginDetails';
import { usePluginSelection } from '../lib/usePluginSelection';
import { PluginsList } from './PluginsList';

export type PluginsViewProps = ComponentProps<'div'> & {
  pluginDetails: Component<ComponentProps<typeof PluginDetails>>;
  plugins: Plugin[];
};

export const PluginsView: Component<PluginsViewProps> = (props) => {
  const others = omit(props, 'plugins', 'pluginDetails', 'class');

  const [themeContext] = useThemeContext();
  const [{ t }] = useTranslation();

  const {
    selectedPluginId,
    selectedPlugin,
    hasSelectedPlugin,
    selectPluginAnimated,
    unselectPluginAnimated,
  } = usePluginSelection(
    () => props.plugins,
    () => !themeContext.disableAnimations,
  );

  const [root, setRoot] = createSignal<HTMLElement>();
  const { isNarrow, isCovering } = useNarrowPluginDetails(
    root,
    selectedPluginId,
    hasSelectedPlugin,
  );

  return (
    <div
      ref={setRoot}
      class={cn('relative flex overflow-hidden', props.class)}
      style={{ '--min-list-width': '18rem' }}
      {...others}
    >
      <PluginsList
        // Hidden under the details, once they have come in, and out of the Tab order.
        class={cn(
          `
            max-w-full min-w-(--min-list-width) shrink-0 grow
            duration-small transition-[max-width,opacity]
          `,
          {
            'max-w-(--min-list-width)': hasSelectedPlugin() && !isNarrow(),
            // `visibility` moves only on the way out: on the way back the card takes the
            // focus at once.
            'invisible opacity-0 transition-[max-width,opacity,visibility]':
              isCovering(),
          },
        )}
        plugins={props.plugins}
        selectedPluginId={selectedPluginId()}
        onPluginSelect={selectPluginAnimated}
      />

      <div
        class={cn(
          `
            inset-y-0 right-0 absolute left-(--min-list-width) flex
            translate-x-full opacity-0 transition-[transform,opacity]
            duration-small
          `,
          {
            'translate-x-0 opacity-100': hasSelectedPlugin(),
            'gap-2 left-0 flex-col': isNarrow(),
          },
        )}
        inert={!hasSelectedPlugin()}
        onTransitionEnd={(event) => {
          // Not one of the transitions inside the details.
          if (event.target === event.currentTarget) {
            unselectPluginAnimated();
          }
        }}
      >
        <Show
          when={isNarrow()}
          fallback={<Separator class='ml-4 shrink-0' orientation='vertical' />}
        >
          <Show when={selectedPluginId()}>
            {(id) => (
              <Button
                data-plugins-back
                class='ml-4 shrink-0 self-start'
                variant='ghost'
                size='sm'
                leadingIcon={IconMdiArrowLeft}
                // Picking the selected plugin again takes the selection back.
                onClick={() => selectPluginAnimated(id())}
              >
                {t('plugins.back')}
              </Button>
            )}
          </Show>
        </Show>
        {/* Made anew for each plugin, keyed by id: a refetch writes the list in place, and
          its items are matched by position, so the plugin object is not a key. */}
        <Show when={selectedPluginId()} keyed>
          {(_pluginId) => (
            <Show when={selectedPlugin()}>
              {(plugin) => (
                <props.pluginDetails
                  class='min-h-0 min-w-0 flex-1'
                  plugin={plugin()}
                />
              )}
            </Show>
          )}
        </Show>
      </div>
    </div>
  );
};
