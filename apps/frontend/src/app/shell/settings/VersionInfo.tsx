import type { ComponentProps } from '@solidjs/web';

import { splitProps, type Component } from 'solid-js';

import { useDeveloperModeCounter } from '@/features/settings';
import { cn } from '@/shared/utils';

import { AppVersion } from './AppVersion';
import { OsVersion } from './OsVersion';

export type VersionInfoProps = ComponentProps<'div'>;

export const VersionInfo: Component<VersionInfoProps> = (props) => {
  const [local, others] = splitProps(props, ['class']);

  const [, handleClickLogo] = useDeveloperModeCounter();

  return (
    <div
      class={cn(
        'rounded-md text-muted-foreground inline-flex flex-col select-none',
        local.class,
      )}
      {...others}
    >
      <span>
        <AppVersion class='w-max' onClick={handleClickLogo} />
      </span>
      <OsVersion />
    </div>
  );
};
