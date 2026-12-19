import type { ComponentProps } from '@solidjs/web';

import { createMemo, splitProps, type Component } from 'solid-js';

import type { Option } from '@/shared/ui-kit';

import { useTranslation } from '@/shared/i18n';
import { useSettingsEntryLabel } from '@/shared/settings-layout';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import {
  UpdateNotificationStyle,
  useUpdateNotificationStyle,
} from '../model/updateNotificationStyle';

export type SelectNotificationStyleProps = Omit<
  ComponentProps<'div'>,
  'onChange'
>;

type UpdateNotificationStyleName = 'toast' | 'banner';
type UpdateNotificationStyleOption = Option<
  UpdateNotificationStyle,
  UpdateNotificationStyleName
>;

const options: UpdateNotificationStyleOption[] = [
  {
    name: 'toast',
    value: UpdateNotificationStyle.Toast,
  },
  {
    name: 'banner',
    value: UpdateNotificationStyle.Banner,
  },
] as const;

export const SelectNotificationStyle: Component<
  SelectNotificationStyleProps
> = (props) => {
  const [local, others] = splitProps(props, ['class']);

  const [{ t }] = useTranslation();
  const [updateNotificationStyle, setUpdateNotificationStyle] =
    useUpdateNotificationStyle();

  const currentOption = createMemo(() =>
    options.find((option) => option.value === updateNotificationStyle()),
  );

  const handleChangeNotificationStyle = (
    style: UpdateNotificationStyleOption | null,
  ) => {
    if (style === null) {
      return;
    }

    setUpdateNotificationStyle(style.value);
  };

  return (
    <Select
      class={cn('w-40 min-w-40', local.class)}
      multiple={false}
      options={options}
      optionValue='value'
      optionTextValue='name'
      value={currentOption()}
      onChange={handleChangeNotificationStyle}
      itemComponent={(props) => (
        <SelectItem item={props.item}>
          {t(`update.${props.item.textValue as UpdateNotificationStyle}`)}
        </SelectItem>
      )}
      {...others}
    >
      <SelectTrigger {...useSettingsEntryLabel()}>
        <SelectValue<UpdateNotificationStyleOption>>
          {(state) => t(`update.${state.selectedOption().name}`)}
        </SelectValue>
      </SelectTrigger>
      <SelectContent />
    </Select>
  );
};
