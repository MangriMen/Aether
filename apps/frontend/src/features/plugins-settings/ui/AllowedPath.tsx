import type { ComponentProps } from '@solidjs/web';

import IconMdiAlert from '~icons/mdi/alert';
import IconMdiArrowRightBold from '~icons/mdi/arrow-right-bold';
import IconMdiMonitor from '~icons/mdi/monitor';
import IconMdiPuzzle from '~icons/mdi/puzzle';
import { Show, type Component, omit } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { Badge, CombinedTooltip } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { AllowedItemProps } from '../model/allowedItem';
import type { AllowedPathValue } from '../model/pluginSettingsSchema';

import { AllowedItemLeadingItems } from './AllowedItemLeadingItems';
import { AllowedPathComponent } from './AllowedPathComponent';
import { UnagreedNote } from './UnagreedNote';

export type AllowedPathProps = ComponentProps<'div'> &
  AllowedItemProps<AllowedPathValue>;

export const AllowedPath: Component<AllowedPathProps> = (props) => {
  const others = omit(props, 'value', 'leadingItems', 'mark', 'class');

  const [{ t }] = useTranslation();

  const accessLabel = () =>
    props.value?.readOnly === false
      ? t('pluginSettings.readWrite')
      : t('pluginSettings.readOnly');

  const ignoredLabel = () => {
    const reason = props.value?.ignoredReason;
    return reason === undefined
      ? undefined
      : t(`pluginSettings.ignoredPath.${reason}`);
  };

  return (
    <div class={cn('flex flex-col', props.class)} {...others}>
      <div
        class='
          group min-h-7.5 gap-2 rounded-sm px-2 py-1
          hover:bg-secondary/hover
          flex items-start justify-between select-none
        '
      >
        <Show when={ignoredLabel()}>
          {(label) => (
            <CombinedTooltip
              as='span'
              label={label()}
              class='text-warning-soft-foreground my-auto shrink-0'
            >
              <IconMdiAlert role='img' aria-label={label()} />
            </CombinedTooltip>
          )}
        </Show>
        <div class='grid w-full min-w-0 grid-cols-[1fr_auto_1fr] items-start'>
          <div class='flex h-full min-w-0 flex-col'>
            <AllowedPathComponent
              class='grow'
              label={t('pluginSettings.host')}
              icon={IconMdiMonitor}
              value={props.value?.hostPath}
            />
          </div>
          <IconMdiArrowRightBold class='mx-2 my-auto shrink-0' />
          <div class='gap-2 flex h-full min-w-0 grow items-center'>
            <AllowedPathComponent
              class='grow'
              label={t('pluginSettings.plugin')}
              icon={IconMdiPuzzle}
              value={props.value?.pluginPath}
            />
            <Badge variant='outline' class='shrink-0'>
              {accessLabel()}
            </Badge>
          </div>
        </div>
        <AllowedItemLeadingItems items={props.leadingItems} />
      </div>
      <UnagreedNote mark={props.mark} />
    </div>
  );
};
