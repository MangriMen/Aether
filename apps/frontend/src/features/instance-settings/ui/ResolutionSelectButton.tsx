import type { PhysicalSize } from '@tauri-apps/api/dpi';
import type { Component } from 'solid-js';

import { currentMonitor } from '@tauri-apps/api/window';
import IconMdiMonitor from '~icons/mdi/monitor-screenshot';
import { createMemo, createSignal, For, onSettled, Show } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { logError } from '@/shared/log';
import {
  Badge,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  IconButton,
} from '@/shared/ui-kit';

import { DEFAULT_RESOLUTION, RESOLUTION_OPTIONS } from '../model/resolution';

export type ResolutionSelectButtonProps = {
  disabled?: boolean;
  onResolutionChange?: ([width, height]: [number, number]) => void;
};

export const ResolutionSelectButton: Component<ResolutionSelectButtonProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  const [maxResolution, setMaxResolution] = createSignal<
    PhysicalSize | undefined
  >();

  const updateMaxResolution = async () => {
    const monitor = await currentMonitor();
    setMaxResolution(monitor?.size);
  };

  const handleDropdownOpenChange = (isOpen: boolean) => {
    if (isOpen) {
      updateMaxResolution().catch(logError);
    }
  };

  const filteredResolutions = createMemo(() => {
    const max = maxResolution();

    if (max === undefined) {
      return RESOLUTION_OPTIONS;
    }

    return RESOLUTION_OPTIONS.filter(({ value: [width, height] }) => {
      return width <= max.width && height <= max.height;
    });
  });

  const isDefaultResolution = ([width, height]: [number, number]) => {
    return width === DEFAULT_RESOLUTION[0] && height === DEFAULT_RESOLUTION[1];
  };

  onSettled(() => {
    updateMaxResolution().catch(logError);
  });

  return (
    <DropdownMenu onOpenChange={handleDropdownOpenChange}>
      <DropdownMenuTrigger
        as={IconButton}
        class='flex'
        variant='secondary'
        size='sm'
        disabled={props.disabled}
        icon={IconMdiMonitor}
        aria-label={t('instanceSettings.chooseResolution')}
      />
      <DropdownMenuContent class='max-h-57.5 overflow-auto'>
        <For each={filteredResolutions()}>
          {(option) => (
            <DropdownMenuItem
              onSelect={() => props.onResolutionChange?.(option.value)}
            >
              {option.name}
              <Show when={isDefaultResolution(option.value)}>
                <Badge variant='secondary'>
                  {t('instanceSettings.defaultResolution')}
                </Badge>
              </Show>
            </DropdownMenuItem>
          )}
        </For>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
