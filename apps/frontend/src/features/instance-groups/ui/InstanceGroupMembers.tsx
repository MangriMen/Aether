import type { Component } from 'solid-js';

import { createMemo, For, Show } from 'solid-js';

import {
  isBrokenItem,
  useBrokenInstances,
  useInstances,
  type Instance,
} from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { Checkbox, DialogScrollArea, LoadError } from '@/shared/ui-kit';

import { getMemberOptions, type InstanceGroup } from '../model/instanceGroup';

export type InstanceGroupMembersProps = {
  group: InstanceGroup | undefined;
  checkedIds: ReadonlySet<string>;
  onToggle: (id: string, isChecked: boolean) => void;
};

/** The instances to choose the members of a group from. */
export const InstanceGroupMembers: Component<InstanceGroupMembersProps> = (
  props,
) => {
  const [{ t, locale }] = useTranslation();

  const instances = useInstances();
  const brokenInstances = useBrokenInstances();

  const options = createMemo(() =>
    getMemberOptions(
      instances.data() ?? [],
      brokenInstances.data() ?? [],
      props.group,
      locale(),
    ),
  );

  return (
    <div class='min-h-0 gap-2 flex flex-col'>
      <span class='text-sm font-medium'>{t('home.groups.instances')}</span>
      <Show when={instances.isFailed()}>
        <LoadError variant='inline' onRetry={instances.refetch} />
      </Show>
      <DialogScrollArea class='gap-0' label={t('home.groups.instances')}>
        <For each={options()} keyed={(item) => item.id}>
          {(item) => (
            <Checkbox
              class='min-h-8 px-1 shrink-0'
              checked={props.checkedIds.has(item().id)}
              onChange={(isChecked) => props.onToggle(item().id, isChecked)}
              label={
                <span class='text-sm wrap-anywhere'>
                  <Show
                    when={!isBrokenItem(item())}
                    fallback={
                      <>
                        {item().id}{' '}
                        <span class='text-muted-foreground'>
                          {t('home.filters.states.broken')}
                        </span>
                      </>
                    }
                  >
                    {(item() as Instance).name}
                  </Show>
                </span>
              }
            />
          )}
        </For>
      </DialogScrollArea>
    </div>
  );
};
