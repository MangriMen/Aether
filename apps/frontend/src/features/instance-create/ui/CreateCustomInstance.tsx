import type { Component } from 'solid-js';

import { onFlush, Show } from 'solid-js';

import type { NewInstance } from '@/features/instance';

import { useCreateInstance } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { Button, DialogFooter } from '@/shared/ui-kit';

import type { TabContentProps } from '../model/tabs';

import { createLoaderChoices } from '../lib/createLoaderChoices';
import { CreateInstanceForm } from './CreateInstanceForm';
import { ModpackCatalogLink } from './ModpackCatalogLink';

export const CreateCustomInstance: Component<TabContentProps> = (props) => {
  const [{ t }] = useTranslation();

  const choices = createLoaderChoices();
  const createInstance = useCreateInstance();

  const handleSubmit = async (instance: NewInstance) => {
    // `mutate` holds writes queued before it: without onFlush the dialog closes only once the
    // creation ends.
    onFlush(() => props.onOpenChange?.(false));

    try {
      await createInstance.mutate(instance);
    } catch {
      // The mutation shows the error.
    }
  };

  return (
    <CreateInstanceForm
      class={props.class}
      choices={choices}
      onSubmit={handleSubmit}
      footer={(canSubmit) => (
        <DialogFooter>
          <Show when={props.onOpenModpacks}>
            {(open) => <ModpackCatalogLink onClick={open()} />}
          </Show>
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
