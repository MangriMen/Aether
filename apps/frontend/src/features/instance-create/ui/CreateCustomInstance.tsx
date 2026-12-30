import type { Component } from 'solid-js';

import { onFlush } from 'solid-js';

import type { NewInstance } from '@/features/instance';

import { useCreateInstance } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { prepareDialogFlight } from '@/shared/page-flight';
import { Button, DialogFooter } from '@/shared/ui-kit';

import type { TabContentProps } from '../model/tabs';

import { createLoaderChoices } from '../lib/createLoaderChoices';
import { useNewInstanceFlight } from '../lib/useNewInstanceFlight';
import { CreateInstanceForm } from './CreateInstanceForm';
import { ModpackCatalogLink } from './ModpackCatalogLink';

export const CreateCustomInstance: Component<TabContentProps> = (props) => {
  const [{ t }] = useTranslation();

  const choices = createLoaderChoices();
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
      await create(instance);
      return;
    }

    await flyToNewInstance({
      fly,
      name: instance.name,
      create: () => create(instance),
      form: () => footer?.closest('form'),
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
