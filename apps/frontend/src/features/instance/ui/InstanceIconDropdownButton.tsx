import type { ComponentProps } from '@solidjs/web';

import IconMdiDelete from '~icons/mdi/delete';
import IconMdiImageEditOutline from '~icons/mdi/image-edit-outline';
import IconMdiImageOutline from '~icons/mdi/image-outline';
import IconMdiRefresh from '~icons/mdi/refresh';
import { Show, type Component, omit } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import {
  Button,
  CombinedTooltip,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  useMenuFocusReturn,
} from '@/shared/ui-kit';

import type { InstanceCubeSource } from '../model/instanceIconProps';

import { InstanceIcon } from './InstanceIcon';

export type InstanceIconDropdownButtonProps = ComponentProps<'div'> & {
  src?: string | undefined;
  /** The size of the picture, when it is not the usual one. */
  iconClass?: string;
  /** Of an instance that exists: without a picture it shows its cube. */
  cube?: InstanceCubeSource | undefined;
  onSelectIcon?: () => void;
  onRemoveIcon?: () => void;
  /** Offered while the instance shows its cube. */
  onRollCube?: () => void;
};

export const InstanceIconDropdownButton: Component<
  InstanceIconDropdownButtonProps
> = (props) => {
  const others = omit(
    props,
    'src',
    'iconClass',
    'cube',
    'onSelectIcon',
    'onRemoveIcon',
    'onRollCube',
    'class',
  );

  const [{ t }] = useTranslation();
  const { setTrigger, fromTrigger } = useMenuFocusReturn();

  return (
    <DropdownMenu modal={false}>
      <CombinedTooltip
        as={(triggerProps: ComponentProps<typeof Button>) => (
          <DropdownMenuTrigger
            as={Button}
            {...triggerProps}
            // Beside the ref of the menu; spread, as the types know only the one of `as`.
            {...{ ref: [triggerProps.ref, setTrigger] }}
          />
        )}
        label={t('instance.changeIcon')}
        aria-label={t('instance.changeIcon')}
        class='
            group p-0
            active:animate-bump-out
            relative size-full max-h-max max-w-max
          '
        variant='ghost'
        placement='top'
        {...others}
      >
        <InstanceIcon
          class={props.iconClass}
          src={props.src}
          id={props.cube?.id}
          cubeSeed={props.cube?.cubeSeed}
          installStage={props.cube?.installStage}
          timePlayed={props.cube?.timePlayed}
          alt={t('instance.icon')}
        />
        {/* The picture covers the whole button: its ring is drawn above the picture. */}
        <div
          class='
              inset-0 rounded-md
              group-focus-visible:ring-ring
              hover:bg-popover/50
              group-focus-visible:bg-popover/50
              absolute flex size-full items-center justify-center opacity-0
              transition-opacity group-focus-visible:transition-none
              group-focus-visible:opacity-100 group-focus-visible:ring-2
              group-focus-visible:ring-inset
              hover:opacity-100
            '
        >
          <IconMdiImageEditOutline class='text-2xl text-muted-foreground' />
        </div>
      </CombinedTooltip>
      <DropdownMenuContent onEscapeKeyDown={fromTrigger()}>
        <DropdownMenuItem
          as={Button}
          class='w-full justify-start'
          variant='ghost'
          leadingIcon={IconMdiImageOutline}
          onSelect={fromTrigger(() => props.onSelectIcon?.())}
        >
          <Show
            when={props.src === undefined}
            fallback={t('instance.changeIcon')}
          >
            {t('instance.selectIcon')}
          </Show>
        </DropdownMenuItem>
        <Show when={props.src === undefined && props.onRollCube}>
          {/* The menu stays open, so that cubes can be tried one after another. */}
          <DropdownMenuItem
            as={Button}
            class='w-full justify-start'
            variant='ghost'
            leadingIcon={IconMdiRefresh}
            closeOnSelect={false}
            onSelect={props.onRollCube}
          >
            {t('instance.otherCube')}
          </DropdownMenuItem>
        </Show>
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
            onSelect={fromTrigger(() => props.onRemoveIcon?.())}
          >
            {t('instance.removeIcon')}
          </DropdownMenuItem>
        </Show>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
