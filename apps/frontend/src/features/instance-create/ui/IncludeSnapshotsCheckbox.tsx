import type { PolymorphicProps } from '@kobalte/core/polymorphic';
import type { ValidComponent } from '@solidjs/web';
import type { Component } from 'solid-js';

import { splitProps } from 'solid-js';

import type { CheckboxRootProps } from '@/shared/ui-kit';

import { useTranslation } from '@/shared/i18n';
import { Checkbox } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

export type IncludeSnapshotsCheckboxProps<
  T extends ValidComponent = 'checkbox',
> = PolymorphicProps<T, CheckboxRootProps<T>> & {
  show?: boolean;
};

export const IncludeSnapshotsCheckbox: Component<
  IncludeSnapshotsCheckboxProps
> = (props) => {
  const [local, others] = splitProps(props, ['show', 'class']);

  const [{ t }] = useTranslation();

  return (
    <div
      class={cn(
        'gap-2 animate-in fade-in-0 flex min-w-max items-center duration-300',
        {
          'animate-out fade-out-0 invisible': !local.show,
        },
        local.class,
      )}
    >
      <Checkbox
        class='text-sm font-semibold'
        label={t('createInstance.includeSnapshots')}
        {...others}
      />
    </div>
  );
};
