import type { JSX } from '@solidjs/web';
import type { Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui-kit';

export type NewInstanceInstallFooterProps = {
  /** Of the content installed next. */
  name: string;
  versionNumber?: string;
  canSubmit: boolean;
  /** What the content is known to need, told in the same sentence. */
  needs?: JSX.Element;
};

/**
 * What follows the creation, beside its button: a line of its own does not fit a low window.
 * The close button of the dialog cancels.
 */
export const NewInstanceInstallFooter: Component<
  NewInstanceInstallFooterProps
> = (props) => {
  const [{ t }] = useTranslation();

  return (
    <div class='gap-3 flex items-center'>
      <p class='text-sm/4 text-muted-foreground line-clamp-2 min-w-0 flex-1 wrap-break-word'>
        {props.versionNumber
          ? t('content.target.installVersionNext', {
              name: props.name,
              number: props.versionNumber,
            })
          : t('content.target.installNext', { name: props.name })}
        . {props.needs}
      </p>
      <Button type='submit' class='shrink-0' disabled={!props.canSubmit}>
        {t('content.target.createAndInstall')}
      </Button>
    </div>
  );
};
