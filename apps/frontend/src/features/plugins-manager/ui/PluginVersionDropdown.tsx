import type { ComponentProps } from '@solidjs/web';

import IconMdiChevronDown from '~icons/mdi/chevron-down';
import IconMdiLoading from '~icons/mdi/loading';
import { createMemo, createSignal, For, Show, type Component } from 'solid-js';

import {
  useIsPluginBusy,
  useIsUpdatingPlugin,
  useUpdatesData,
  type Plugin,
} from '@/features/plugins';
import { useTranslation } from '@/shared/i18n';
import {
  Button,
  CombinedTextField,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  useAfterMenuClosed,
} from '@/shared/ui-kit';
import { isNil } from '@/shared/utils';

export type PluginVersionDropdownProps = ComponentProps<'div'> & {
  plugin: Plugin;
  /** Any release, older ones too; the caller shows what it asks for before switching. */
  onSelectVersion: (tag: string) => void;
};

export const PluginVersionDropdown: Component<PluginVersionDropdownProps> = (
  props,
) => {
  const [{ t }] = useTranslation();
  const pluginId = () => props.plugin.manifest.metadata.id;
  const updates = useUpdatesData(pluginId);

  const [searchQuery, setSearchQuery] = createSignal('');

  const isUpdating = useIsUpdatingPlugin(pluginId);
  const isBusy = useIsPluginBusy(pluginId);
  // The choice opens a dialog, which the closing menu must not take the focus from.
  const chosen = useAfterMenuClosed();

  const handleSelect = (tag: string) => {
    const select = props.onSelectVersion;

    chosen.defer(() => select(tag));
  };

  const filteredVersions = createMemo(() => {
    const all = updates()?.allReleases ?? [];
    const query = searchQuery().toLowerCase();

    if (!query) {
      return all;
    }

    return all.filter((r) => r.tagName.toLowerCase().includes(query));
  });

  return (
    // Show dropdown for any plugin that has cached updates
    <Show when={!isNil(updates())}>
      <DropdownMenu>
        <DropdownMenuTrigger
          as={Button<'button'>}
          variant='destructive'
          size='sm'
          class='p-0 text-base aspect-square rounded-[calc(var(--radius-md)-1px)] rounded-l-none border-0'
          aria-label={t('plugins.switchVersion')}
          disabled={isBusy()}
        >
          <Show when={isUpdating()} fallback={<IconMdiChevronDown />}>
            <IconMdiLoading class='animate-spin' />
          </Show>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          class='min-w-52 rounded-lg'
          onCloseAutoFocus={chosen.onMenuClosed}
        >
          <Show when={(updates()?.allReleases.length ?? 0) > 0}>
            <CombinedTextField
              class='p-1'
              value={searchQuery()}
              onChange={setSearchQuery}
              inputProps={{
                placeholder: t('plugins.searchVersion'),
              }}
            />
            <DropdownMenuSeparator />
            <div class='max-h-60 overflow-y-auto'>
              <For each={filteredVersions()}>
                {(release) => (
                  <DropdownMenuItem
                    as={Button}
                    variant='ghost'
                    class='w-full justify-start'
                    onSelect={() => handleSelect(release.tagName)}
                    disabled={
                      isBusy() || release.tagName === updates()?.currentTag
                    }
                  >
                    <span>{release.tagName}</span>
                    <Show when={release.tagName === updates()?.currentTag}>
                      <span class='text-xs text-muted-foreground ml-auto'>
                        {t('common.current')}
                      </span>
                    </Show>
                  </DropdownMenuItem>
                )}
              </For>
              <Show when={filteredVersions().length === 0}>
                <div class='px-2 py-3 text-sm text-muted-foreground text-center'>
                  {t('plugins.noVersionsFound')}
                </div>
              </Show>
            </div>
          </Show>
        </DropdownMenuContent>
      </DropdownMenu>
    </Show>
  );
};
