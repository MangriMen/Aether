import type { JSX } from '@solidjs/web';
import type { Accessor, Component } from 'solid-js';

import { Form } from '@formisch/solid/v2';

import type { NewInstance } from '@/features/instance';

import { cn } from '@/shared/utils';

import type { CreateInstanceChoices } from '../model/instanceChoices';

import { createInstanceDraft } from '../lib/createInstanceDraft';
import { CreateInstanceFields } from './CreateInstanceFields';
import { CreateInstancePreview } from './CreateInstancePreview';

export type CreateInstanceFormProps = {
  choices: CreateInstanceChoices;
  /**
   * The form creates nothing itself; it stays busy until this settles. `false` says that nothing
   * was made and the form is to go on as before.
   */
  onSubmit: (instance: NewInstance) => Promise<boolean | void> | void;
  /**
   * The buttons under the fields and the picture, with a `type='submit'` one among them: room
   * for a sentence beside them.
   */
  footer: (canSubmit: Accessor<boolean>) => JSX.Element;
  class?: string;
};

/** A whole form for a new instance, for a place that is not the dialog of creation. */
export const CreateInstanceForm: Component<CreateInstanceFormProps> = (
  props,
) => {
  const draft = createInstanceDraft(() => props.choices);

  return (
    <Form
      of={draft.form}
      class={cn(
        'gap-x-4 gap-y-2 [@media(min-height:600px)]:gap-y-4 grid grid-cols-[11rem_minmax(0,1fr)] grid-rows-[1fr_auto]',
        props.class,
      )}
      onSubmit={draft.submitTo((instance) => props.onSubmit(instance))}
    >
      {/* Tighter in a low window: the picture must not make the form taller than its fields. */}
      <CreateInstancePreview
        draft={draft}
        class='rounded-lg p-2 [@media(min-height:600px)]:py-3'
        pictureClass='size-16 [@media(min-height:600px)]:size-24'
      />

      <div class='gap-2 [@media(min-height:600px)]:gap-3 flex min-w-0 flex-col'>
        <CreateInstanceFields draft={draft} />
      </div>

      <div class='col-span-full'>{props.footer(draft.canSubmit)}</div>
    </Form>
  );
};
