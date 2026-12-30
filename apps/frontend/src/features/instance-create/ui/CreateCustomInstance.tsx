import type { DialogRootProps } from '@kobalte/core/dialog';
import type { Component } from 'solid-js';

import { onFlush } from 'solid-js';

import type { NewInstance } from '@/features/instance';

import { useCreateInstance } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { Button, DialogFooter } from '@/shared/ui-kit';

import { createLoaderChoices } from '../lib/createLoaderChoices';
import { CreateInstanceForm } from './CreateInstanceForm';

export type CreateCustomInstanceProps = { class?: string } & Pick<
  DialogRootProps,
  'onOpenChange'
>;

export const CreateCustomInstance: Component<CreateCustomInstanceProps> = (
  props,
) => {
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
