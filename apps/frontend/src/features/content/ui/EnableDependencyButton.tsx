import type { Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui-kit';
import { cn, noop } from '@/shared/utils';

import { useEnableContents } from '../api/contentFileMutations';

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
  const enable = useEnableContents();

  const handleClick = () => {
    if (enable.isPending) {
      return;
    }

    // The failure is told by the mutation itself.
    void enable
      .mutate({ id: props.instanceId, paths: [props.contentPath] })
      .then(() => props.onEnabled(), noop);
  };

  return (
    <Button
      variant='secondary'
      size='sm'
      class={cn('shrink-0', { 'opacity-50': enable.isPending })}
      // Not `disabled`: that would drop the focus of the keyboard.
      aria-disabled={enable.isPending ? 'true' : undefined}
      aria-label={t('content.dependencies.enableName', { name: props.name })}
      data-enable=''
      onClick={handleClick}
    >
      {t('common.enable')}
    </Button>
  );
};
