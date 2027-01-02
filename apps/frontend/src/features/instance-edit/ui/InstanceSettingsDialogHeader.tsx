import type { ComponentProps } from '@solidjs/web';

import IconMdiChevronRight from '~icons/mdi/chevron-right';
import { type Component, omit } from 'solid-js';

import {
  getInstanceIconProps,
  type Instance,
  InstanceIcon,
} from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { SettingsTabsHeader } from '@/shared/settings-layout';
import { DialogTitle } from '@/shared/ui-kit';

type InstanceSettingsDialogHeaderProps = ComponentProps<'div'> & {
  instance: Instance;
};

export const InstanceSettingsDialogHeader: Component<
  InstanceSettingsDialogHeaderProps
> = (props) => {
  const others = omit(props, 'instance');

  const [{ t }] = useTranslation();

  return (
    <SettingsTabsHeader {...others}>
      <DialogTitle class='gap-2 min-w-0 text-muted-foreground flex items-center'>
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
    </SettingsTabsHeader>
  );
};
