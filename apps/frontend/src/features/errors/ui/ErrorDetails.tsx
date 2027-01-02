import { untrack, type Component } from 'solid-js';

import { createCopyFeedback } from '@/shared/clipboard';
import { useTranslation, type TFunction } from '@/shared/i18n';
import {
  Button,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/shared/ui-kit';

export interface ErrorDetailsProps {
  details: string;
  defaultOpen?: boolean;
  /** Needed when the component is created outside the i18n provider, as a toast action is. */
  t?: TFunction;
}

/** The raw text of an error nobody could categorize: selectable, copyable, folded away by default. */
export const ErrorDetails: Component<ErrorDetailsProps> = (props) => {
  // The translator is fixed for the life of the toast or notice that holds this.
  const t = untrack(() => props.t) ?? useTranslation()[0].t;
  // A refused write reports nothing: the text stays selectable by hand.
  const { copied, copy } = createCopyFeedback();

  return (
    <Collapsible defaultOpen={props.defaultOpen} class='gap-1 flex flex-col'>
      <CollapsibleTrigger
        class='
          -mx-1 rounded-sm px-1 text-sm w-fit underline
          focus-visible:ring-ring focus-visible:ring-2 focus-visible:outline-none
          focus-visible:ring-inset
        '
      >
        {t('errors.details')}
      </CollapsibleTrigger>
      <CollapsibleContent class='gap-1 flex flex-col'>
        <pre
          class='
            max-h-24 rounded-sm bg-sunken p-2 font-mono text-sm/relaxed
            overflow-auto wrap-anywhere whitespace-pre-wrap select-text
          '
        >
          {props.details}
        </pre>
        <Button
          size='sm'
          variant='secondary'
          class='w-fit'
          onClick={() => void copy(props.details)}
        >
          {copied() ? t('errors.copied') : t('errors.copy')}
        </Button>
      </CollapsibleContent>
    </Collapsible>
  );
};
