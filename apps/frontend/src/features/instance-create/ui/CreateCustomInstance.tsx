import type { Component } from 'solid-js';

import { flush, onFlush } from 'solid-js';

import type { NewInstance } from '@/features/instance';

import { useCreateInstance } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { prepareDialogFlight } from '@/shared/page-flight';
import { Button, DialogFooter } from '@/shared/ui-kit';

import type { TabContentProps } from '../model/tabs';

import { createLoaderChoices } from '../lib/createLoaderChoices';
import { useNewInstanceCard } from '../lib/useNewInstanceCard';
import { CreateInstanceForm } from './CreateInstanceForm';
import { ModpackCatalogLink } from './ModpackCatalogLink';

export const CreateCustomInstance: Component<TabContentProps> = (props) => {
  const [{ t }] = useTranslation();

  const choices = createLoaderChoices();
  const createInstance = useCreateInstance();
  const waitForCard = useNewInstanceCard();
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
      await create(instance);
      return;
    }

    // With a card to fly to, the dialog stays until it is there.
    const card = waitForCard(instance.name);
    const created = create(instance);
    // A refusal closes at once; an install over before the card is drawn still waits for it.
    const id = await Promise.race([
      card,
      created.then((isCreated) => (isCreated ? card : undefined)),
    ]);
    const source = footer
      ?.closest('form')
      ?.querySelector<HTMLElement>('[data-flight="picture"]');

    const close = () => {
      // A second close would step back a second time, off the page.
      if (!props.isDismissed?.()) {
        props.onOpenChange?.(false);
      }
    };

    // The list draws the new card.
    flush();

    if (!(id && source && fly({ subjectId: id, source, close }))) {
      close();
    }

    await created;
  };

  return (
    <CreateInstanceForm
      class={props.class}
      choices={choices}
      onSubmit={handleSubmit}
      footer={(canSubmit) => (
        <DialogFooter ref={(element: HTMLDivElement) => (footer = element)}>
          <ModpackCatalogLink onClick={props.onOpenModpacks} />
          <Button type='submit' disabled={!canSubmit()}>
            {t('common.create')}
          </Button>
          <Button
            variant='secondary'
            onClick={() => props.onOpenChange?.(false)}
          >
            {t('common.cancel')}
          </Button>
        </DialogFooter>
      )}
    />
  );
};
