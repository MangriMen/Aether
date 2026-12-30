import type { ComponentProps } from '@solidjs/web';

import { createEffect, createSignal, type Component, omit } from 'solid-js';
import * as v from 'valibot';

import { translateFormError, useTranslation } from '@/shared/i18n';
import { Button, CombinedTextField } from '@/shared/ui-kit';
import { cn } from '@/shared/utils';

import type { EditAllowedItemProps } from '../model/allowedItem';

import { useSaveAllowedHost } from '../lib/useSaveAllowedHost';
import { AllowedHostSchema } from '../model/pluginSettingsSchema';

export type EditAllowedHostProps = ComponentProps<'div'> &
  EditAllowedItemProps<string>;

export const EditAllowedHost: Component<EditAllowedHostProps> = (props) => {
  const others = omit(props, 'name', 'value', 'onSave', 'onCancel', 'class');

  const [{ t }] = useTranslation();

  let inputRef: HTMLInputElement | undefined;

  const [value, setValue] = createSignal('');

  const [emptyError, setEmptyError] = createSignal<string>();

  const saveHost = useSaveAllowedHost({
    saved: () => props.value,
    onSave: (host) => props.onSave?.(host),
    focusInput: () => inputRef?.focus(),
  });

  // Checked here, so that an empty entry says why under the field and keeps the editor open.
  const handleSubmit = () => {
    const host = v.safeParse(AllowedHostSchema, value());

    if (!host.success) {
      setEmptyError(host.issues[0].message);
      return;
    }

    void saveHost(host.output);
  };

  // Kept as an effect and not a writable derived signal: the focus moves along with the reset.
  createEffect(
    () => props.value ?? '',
    (remoteValue) => {
      setValue(remoteValue);
      inputRef?.focus();
    },
  );

  return (
    <div class={cn('flex flex-col', props.class)} {...others}>
      <div class='gap-2 flex size-full items-center'>
        <CombinedTextField
          class='w-full'
          name={props.name}
          inputProps={{
            ref: (el) => {
              inputRef = el;
            },
            type: 'text',
            class: 'h-max py-1 px-1',
            onKeyDown: (e) => e.key === 'Enter' && handleSubmit(),
            placeholder: t('pluginSettings.hostUrlPlaceholder'),
          }}
          value={value()}
          onChange={(next) => {
            setValue(next);
            setEmptyError(undefined);
          }}
          errorMessage={translateFormError(t, emptyError())}
        />
        <Button class='h-full' size='sm' onClick={handleSubmit}>
          {t('common.ok')}
        </Button>
        <Button
          class='h-full'
          variant='secondary'
          size='sm'
          onClick={props.onCancel}
        >
          {t('common.cancel')}
        </Button>
      </div>
    </div>
  );
};
