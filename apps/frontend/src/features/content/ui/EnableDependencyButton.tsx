import type { Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { Button, showToast } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import { useCheckedEnable } from '../lib/useCheckedEnable';

export type EnableDependencyButtonProps = {
  instanceId: string;
  contentPath: string;
  /** Of the mod, for a screen reader: there may be several such buttons. */
  name: string;
  onEnabled: () => void;
};

export const EnableDependencyButton: Component<EnableDependencyButtonProps> = (
  props,
) => {
  const [{ t }] = useTranslation();
  const { enable, isPending } = useCheckedEnable();

  const handleClick = async () => {
    if (isPending()) {
      return;
    }

    const gone = await enable(props.instanceId, [props.contentPath]);

    if (gone === 0) {
      props.onEnabled();
    } else if (gone) {
      showToast({
        title: t('content.failedToEnable'),
        description: t('content.dependencies.notFound', { count: gone }),
        variant: 'warning',
        persistent: false,
      });
    }
  };

  return (
    <Button
      variant='secondary'
      size='sm'
      class={cn('shrink-0', { 'opacity-50': isPending() })}
      // Not `disabled`: that would drop the focus of the keyboard.
      aria-disabled={isPending() ? 'true' : undefined}
      aria-label={t('content.dependencies.enableName', { name: props.name })}
      data-enable=''
      onClick={() => void handleClick()}
    >
      {t('common.enable')}
    </Button>
  );
};
