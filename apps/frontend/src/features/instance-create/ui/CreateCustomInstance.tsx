import type { Component } from 'solid-js';

import { Form } from '@formisch/solid/v2';
import { onFlush } from 'solid-js';

import type { NewInstance } from '@/features/instance';

import { useCreateInstance } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { prepareDialogFlight } from '@/shared/page-flight';
import { Button, DialogFooter } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { InstanceDraft } from '../lib/createInstanceDraft';
import type { TabContentProps } from '../model/tabs';

import { useNewInstanceFlight } from '../lib/useNewInstanceFlight';
import { CreateInstanceFields } from './CreateInstanceFields';
import { ModpackCatalogLink } from './ModpackCatalogLink';

export type CreateCustomInstanceProps = TabContentProps & {
  /** Shared with the panel beside the tab. */
  draft: InstanceDraft;
};

export const CreateCustomInstance: Component<CreateCustomInstanceProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  const createInstance = useCreateInstance();
  const flyToNewInstance = useNewInstanceFlight();
  let footer: HTMLElement | undefined;

  /** Whether it went well; the mutation shows the error. */
  const create = async (instance: NewInstance) => {
    try {
      await createInstance.mutate(instance);
      return true;
    } catch {
      return false;
    }
  };

  const handleSubmit = async (instance: NewInstance) => {
    const fly = prepareDialogFlight();

    if (!fly) {
      // `mutate` holds writes queued before it: without onFlush the dialog closes only once the
      // creation ends.
      onFlush(() => props.onOpenChange?.(false));
      return create(instance);
    }

    return flyToNewInstance({
      fly,
      name: instance.name,
      create: () => create(instance),
      picture: () => props.draft.picture(),
      close: () => {
        // A second close would step back a second time, off the page. Back closes the dialog
        // without telling it.
        if (
          !props.isDismissed?.() &&
          footer?.isConnected &&
          !footer.closest('[data-closed]')
        ) {
          props.onOpenChange?.(false);
        }
      },
    });
  };

  return (
    <Form
      of={props.draft.form}
      class={cn(
        'gap-2 [@media(min-height:600px)]:gap-3 flex min-w-0 flex-col',
        props.class,
      )}
      onSubmit={props.draft.submitTo(handleSubmit)}
    >
      <CreateInstanceFields draft={props.draft} />
      <div class='mt-auto'>
        <DialogFooter ref={(element: HTMLDivElement) => (footer = element)}>
          <ModpackCatalogLink onClick={props.onOpenModpacks} />
          <Button type='submit' disabled={!props.draft.canSubmit()}>
            {t('common.create')}
          </Button>
          <Button
            variant='secondary'
            onClick={() => props.onOpenChange?.(false)}
          >
            {t('common.cancel')}
          </Button>
        </DialogFooter>
      </div>
    </Form>
  );
};
