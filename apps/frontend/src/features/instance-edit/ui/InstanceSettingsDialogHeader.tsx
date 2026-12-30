import type { ComponentProps } from '@solidjs/web';

import IconMdiChevronRight from '~icons/mdi/chevron-right';
// import IconMdiMenu from '~icons/mdi/menu';
import { type Component, omit } from 'solid-js';

import {
  getInstanceIconProps,
  type Instance,
  InstanceIcon,
} from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { DialogHeader, DialogTitle } from '@/shared/ui-kit';

type InstanceSettingsDialogHeaderProps = ComponentProps<'div'> & {
  instance: Instance;
  isTabListOpen?: boolean;
  onTabListOpenChange?: (open: boolean) => void;
};

export const InstanceSettingsDialogHeader: Component<
  InstanceSettingsDialogHeaderProps
> = (props) => {
  const others = omit(
    props,
    'instance',
    'isTabListOpen',
    'onTabListOpenChange',
  );

  const [{ t }] = useTranslation();

  return (
    <DialogHeader {...others}>
      <DialogTitle class='gap-2 pl-6 text-muted-foreground flex items-center'>
        {/* <IconButton
          class='z-50'
          variant='ghost'
          icon={IconMdiMenu}
          onClick={toggleTabList}
        /> */}
        <div class='gap-1 flex items-center'>
          <div class='gap-2 flex items-center'>
            <InstanceIcon
              class='size-8'
              {...getInstanceIconProps(props.instance)}
            />
            <span class='leading-8 line-clamp-1 [word-break:break-word]'>
              {props.instance.name}
            </span>
          </div>
          <IconMdiChevronRight />
          <span class='text-foreground'>{t('instance.settings')}</span>
        </div>
      </DialogTitle>
    </DialogHeader>
  );
};
