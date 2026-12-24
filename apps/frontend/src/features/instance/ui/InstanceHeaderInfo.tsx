import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { merge, Show, omit } from 'solid-js';

import { CombinedTooltip, Skeleton } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { Instance } from '../model/instance';

import { InstanceGameVersion } from './InstanceGameVersion';
import { TimePlayed } from './TimePlayed';

export type InstanceHeaderInfoProps = ComponentProps<'div'> & {
  instance: Instance | undefined;
  showTimePlayed?: boolean;
};

export const InstanceHeaderInfo: Component<InstanceHeaderInfoProps> = (
  props,
) => {
  const merged = merge({ showTimePlayed: true }, props);

  const others = omit(merged, 'instance', 'showTimePlayed', 'class');

  return (
    <div
      class={cn(
        'text-muted-foreground flex flex-col justify-evenly',
        merged.class,
      )}
      {...others}
    >
      <Show
        when={merged.instance?.name}
        fallback={<Skeleton class='mb-1' width={96} height={20} radius={4} />}
      >
        {(name) => (
          <CombinedTooltip
            label={name()}
            as='h2'
            class='
              text-2xl font-bold text-foreground line-clamp-2
              [word-break:break-word]
            '
          >
            {name()}
          </CombinedTooltip>
        )}
      </Show>

      <div class='gap-4 flex'>
        <Show
          when={merged.instance}
          fallback={<Skeleton width={128} height={16} radius={4} />}
        >
          {(instance) => (
            <InstanceGameVersion
              loader={instance().loader}
              gameVersion={instance().gameVersion}
            />
          )}
        </Show>

        <Show when={merged.showTimePlayed}>
          <Show
            when={merged.instance}
            fallback={<Skeleton width={128} height={16} radius={4} />}
          >
            {(instance) => (
              <TimePlayed
                lastPlayed={instance().lastPlayed ?? undefined}
                timePlayed={instance().timePlayed ?? undefined}
              />
            )}
          </Show>
        </Show>
      </div>
    </div>
  );
};
