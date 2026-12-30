import type { Component } from 'solid-js';

import { ErrorDetails } from '@/features/errors';
import { useTranslation } from '@/shared/i18n';
import { isNil } from '@/shared/utils';

import {
  getBrokenDetailsText,
  getBrokenMessage,
  type BrokenInstance,
} from '../model/brokenInstance';

export type BrokenInstanceExplanationProps = {
  instance: BrokenInstance;
};

/** What happened, what can be done about it, and the technical cause folded under them. */
export const BrokenInstanceExplanation: Component<
  BrokenInstanceExplanationProps
> = (props) => {
  const [{ t }] = useTranslation();

  return (
    <div class='gap-2 min-w-0 flex flex-col'>
      <p class='wrap-break-word'>
        {getBrokenMessage(props.instance.reason, t)}
      </p>
      <p class='text-sm text-muted-foreground'>
        {isNil(props.instance.dir)
          ? t('instance.broken.advice.record')
          : t('instance.broken.advice.folder')}
      </p>
      <ErrorDetails details={getBrokenDetailsText(props.instance, t)} />
    </div>
  );
};
