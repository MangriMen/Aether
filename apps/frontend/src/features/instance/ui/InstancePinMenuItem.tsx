import type { Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { ContextMenuItem } from '@/shared/ui-kit';

import { usePinnedInstanceId } from '../api/pinnedInstance';

export type InstancePinMenuItemProps = {
  instanceId: string;
  disabled?: boolean;
  /** `true` to pin the instance, `false` to take its pin off. */
  onSelect: (isPinned: boolean) => void;
};

/** "Pin" or "Unpin". Read here, so that only an open menu watches the pin. */
export const InstancePinMenuItem: Component<InstancePinMenuItemProps> = (
  props,
) => {
  const [{ t }] = useTranslation();
  const pinned = usePinnedInstanceId();

  // After a failed read the item offers "Pin", which replaces whatever is stored.
  const isPinned = () => pinned.data() === props.instanceId;

  return (
    <ContextMenuItem
      class='w-full'
      disabled={props.disabled || pinned.isLoading()}
      onSelect={() => props.onSelect(!isPinned())}
    >
      {isPinned() ? t('instance.unpin') : t('instance.pin')}
    </ContextMenuItem>
  );
};
