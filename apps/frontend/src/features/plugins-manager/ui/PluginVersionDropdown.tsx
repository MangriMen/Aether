import type { ComponentProps } from '@solidjs/web';

import IconMdiChevronDown from '~icons/mdi/chevron-down';
import IconMdiLoading from '~icons/mdi/loading';
import { createMemo, createSignal, For, Show, type Component } from 'solid-js';

import {
  PluginUpdateDialog,
  useCheckPluginUpdates,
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
} from '@/shared/ui-kit';

export type PluginVersionDropdownProps = ComponentProps<'div'> & {
  plugin: Plugin;
  disabled?: boolean;
};

export const PluginVersionDropdown: Component<PluginVersionDropdownProps> = (
  props,
) => {
  const [{ t }] = useTranslation();
  const pluginId = () => props.plugin.manifest.metadata.id;
  const updates = useUpdatesData(pluginId);
  const checkUpdates = useCheckPluginUpdates();

  const [searchQuery, setSearchQuery] = createSignal('');

  // The release the update dialog shows; null while it is closed.
  const [switchTag, setSwitchTag] = createSignal<string | null>(null);

  // Show dropdown for any plugin that has cached updates
  const hasChecked = createMemo(() => updates() != null);

  const isUpdating = useIsUpdatingPlugin(pluginId);

  const isDisabled = createMemo(
    () => props.disabled || isUpdating() || checkUpdates.isPending,
  );

  const filteredVersions = createMemo(() => {
    const all = updates()?.allReleases ?? [];
    const query = searchQuery().toLowerCase();

    if (!query) {
      return all;
    }

    return all.filter((r) => r.tagName.toLowerCase().includes(query));
  });

  const handleCheckUpdates = () => {
    void checkUpdates.mutate(pluginId());
  };

  // Any version, older ones too, goes through the dialog that shows what it asks for.
  const handleSwitchVersion = (tag: string) => {
    setSwitchTag(tag);
  };

  return (
    <>
      {/* Outside the `Show`: an update drops the check while its dialog is still open. */}
      <PluginUpdateDialog
        plugin={props.plugin}
        tag={switchTag()}
        onClose={() => setSwitchTag(null)}
      />
      <Show when={hasChecked() || checkUpdates.isPending}>
        <DropdownMenu>
          <DropdownMenuTrigger
            as={Button<'button'>}
            variant='destructive'
            size='sm'
            class='p-0 text-base aspect-square rounded-none border-0'
            aria-label={t('plugins.switchVersion')}
            disabled={isDisabled()}
          >
            <Show when={isUpdating()} fallback={<IconMdiChevronDown />}>
              <IconMdiLoading class='animate-spin' />
            </Show>
          </DropdownMenuTrigger>
          <DropdownMenuContent class='min-w-52 rounded-lg'>
            <Show
              when={hasChecked()}
              fallback={
                <div class='p-2'>
                  <Button
                    variant='default'
                    size='sm'
                    class='w-full'
                    onClick={handleCheckUpdates}
                    disabled={checkUpdates.isPending}
                    loading={checkUpdates.isPending}
                  >
                    {t('plugins.checkUpdates')}
                  </Button>
                </div>
              }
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
                        onSelect={() => handleSwitchVersion(release.tagName)}
                        disabled={
                          isDisabled() ||
                          release.tagName === updates()?.currentTag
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
                    <div
                      class='
                    px-2 py-3 text-sm text-muted-foreground text-center
                  '
                    >
                      {t('plugins.noVersionsFound')}
                    </div>
                  </Show>
                </div>
              </Show>
            </Show>
          </DropdownMenuContent>
        </DropdownMenu>
      </Show>
    </>
  );
};
