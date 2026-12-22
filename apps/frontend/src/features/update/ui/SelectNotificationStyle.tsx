import { createMemo, type Component, omit } from 'solid-js';

import type { KobalteDomProps, Option } from '@/shared/ui-kit';

import { useTranslation } from '@/shared/i18n';
import { SettingsSelect } from '@/shared/settings-layout';
import { cn } from '@/shared/utils';

import {
  UpdateNotificationStyle,
  useUpdateNotificationStyle,
} from '../model/updateNotificationStyle';

export type SelectNotificationStyleProps = Omit<
  KobalteDomProps<'div'>,
  'onChange' | 'aria-labelledby'
>;

export const SelectNotificationStyle: Component<
  SelectNotificationStyleProps
> = (props) => {
  const others = omit(props, 'class');

  const [{ t }] = useTranslation();
  const [updateNotificationStyle, setUpdateNotificationStyle] =
    useUpdateNotificationStyle();

  const options = createMemo<Option<UpdateNotificationStyle>[]>(() =>
    Object.values(UpdateNotificationStyle).map((value) => ({
      value,
      name: t(`update.${value}`) ?? value,
    })),
  );

  return (
    <SettingsSelect
      class={cn('w-40 min-w-40', props.class)}
      options={options()}
      value={updateNotificationStyle()}
      onChange={setUpdateNotificationStyle}
      {...others}
    />
  );
};
