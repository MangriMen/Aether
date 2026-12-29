import type { ComponentProps } from '@solidjs/web';

import IconMdiDelete from '~icons/mdi/delete';
import IconMdiDownload from '~icons/mdi/download';
import IconMdiImageEditOutline from '~icons/mdi/image-edit-outline';
import { Show, type Component, omit } from 'solid-js';

import { InstanceIcon } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import {
  Button,
  CombinedTooltip,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/ui-kit';

export type InstanceIconDropdownButtonProps = ComponentProps<'div'> & {
  src?: string | undefined;
  onSelectIcon?: () => void;
  onRemoveIcon?: () => void;
};

export const InstanceIconDropdownButton: Component<
  InstanceIconDropdownButtonProps
> = (props) => {
  const others = omit(props, 'src', 'onSelectIcon', 'onRemoveIcon', 'class');

  const [{ t }] = useTranslation();

  return (
    <DropdownMenu modal={false}>
      <CombinedTooltip
        as={(triggerProps: ComponentProps<typeof Button>) => (
          <DropdownMenuTrigger as={Button} {...triggerProps} />
        )}
        label={t('instance.changeIcon')}
        aria-label={t('instance.changeIcon')}
        class='
            p-0
            active:animate-bump-out
            relative size-full max-h-max max-w-max
          '
        variant='ghost'
        placement='top'
        {...others}
      >
        <InstanceIcon src={props.src} alt={t('instance.icon')} />
        <div
          class='
              inset-0
              hover:bg-popover/50
              absolute flex size-full items-center justify-center opacity-0
              transition-opacity
              hover:opacity-100
              focus:opacity-100
            '
        >
          <IconMdiImageEditOutline class='text-2xl text-muted-foreground' />
        </div>
      </CombinedTooltip>
      <DropdownMenuContent>
        <DropdownMenuItem
          as={Button}
          class='w-full justify-start'
          variant='ghost'
          leadingIcon={IconMdiDownload}
          onSelect={props.onSelectIcon}
        >
          <Show
            when={props.src === undefined}
            fallback={t('instance.changeIcon')}
          >
            {t('instance.selectIcon')}
          </Show>
        </DropdownMenuItem>
        <Show when={props.src !== undefined}>
          <DropdownMenuItem
            as={Button}
            class='
              text-destructive-soft-foreground
              enabled:hover:text-destructive-soft-foreground
              w-full justify-start
            '
            variant='ghost'
            leadingIcon={IconMdiDelete}
            onSelect={props.onRemoveIcon}
          >
            {t('instance.removeIcon')}
          </DropdownMenuItem>
        </Show>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
