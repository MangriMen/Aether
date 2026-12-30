import type { Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { Button, DialogFooter } from '@/shared/ui-kit';

export type NewInstanceInstallFooterProps = {
  /** Of the content installed next. */
  name: string;
  versionNumber?: string;
  canSubmit: boolean;
  onCancel: () => void;
};

/** What follows the creation, and the buttons of it. */
export const NewInstanceInstallFooter: Component<
  NewInstanceInstallFooterProps
> = (props) => {
  const [{ t }] = useTranslation();

  return (
    <div class='gap-2 flex flex-col'>
      <p class='text-sm text-muted-foreground line-clamp-2 wrap-break-word'>
        {props.versionNumber
          ? t('content.target.installVersionNext', {
              name: props.name,
              number: props.versionNumber,
            })
          : t('content.target.installNext', { name: props.name })}
      </p>
      <DialogFooter>
        <Button type='submit' disabled={!props.canSubmit}>
          {t('content.target.createAndInstall')}
        </Button>
        <Button variant='secondary' onClick={() => props.onCancel()}>
          {t('common.cancel')}
        </Button>
      </DialogFooter>
    </div>
  );
};
