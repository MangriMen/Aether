import type { ComponentProps } from '@solidjs/web';

import { type Component, omit } from 'solid-js';

import { cn } from '@/shared/utils';

import { useDeveloperModeCounter } from '../lib/useDeveloperModeCounter';
import { AppVersion } from './AppVersion';
import { OsVersion } from './OsVersion';

export type VersionInfoProps = ComponentProps<'div'>;

export const VersionInfo: Component<VersionInfoProps> = (props) => {
  const others = omit(props, 'class');

  const [, handleClickLogo] = useDeveloperModeCounter();

  return (
    <div
      class={cn(
        'rounded-md text-muted-foreground inline-flex flex-col select-none',
        props.class,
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
