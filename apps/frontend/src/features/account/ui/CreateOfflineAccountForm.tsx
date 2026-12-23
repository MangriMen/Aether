import type { ComponentProps } from '@solidjs/web';
import type { Component } from 'solid-js';

import { createForm, reset, setErrors, Form, Field } from '@formisch/solid/v2';
import { omit } from 'solid-js';

import { translateFormError, useTranslation } from '@/shared/i18n';
import { Button, CombinedTextField, DialogFooter } from '@/shared/ui-kit';

import type { CreateOfflineAccountFormValues } from '../model/createOfflineAccountSchema';

import { CreateOfflineAccountSchema } from '../model/createOfflineAccountSchema';

export type CreateOfflineAccountFormProps = ComponentProps<'div'> & {
  /** Resolves to why the name was refused, to show under the field. */
  onCreate: (username: string) => Promise<string | undefined>;
  onCancel: () => void;
  isLoading?: boolean;
};

export const CreateOfflineAccountForm: Component<
  CreateOfflineAccountFormProps
> = (props) => {
  const others = omit(props, 'onCreate', 'onCancel', 'isLoading');

  const [{ t }] = useTranslation();

  const form = createForm({ schema: CreateOfflineAccountSchema });

  const handleSubmit = async (values: CreateOfflineAccountFormValues) => {
    const refusal = await props.onCreate(values.username);

    if (refusal) {
      setErrors(form, { path: ['username'], errors: [refusal] });
    }
  };

  const handleCancel = () => {
    reset(form);
    props.onCancel();
  };

  return (
    <Form of={form} onSubmit={handleSubmit}>
      <div class='gap-4 flex flex-col' {...others}>
        <Field of={form} path={['username']}>
          {(field) => (
            <CombinedTextField
              value={field.input as string}
              label={t('common.username')}
              inputProps={{ type: 'text', ...field.props }}
              errorMessage={translateFormError(t, field.errors?.[0])}
            />
          )}
        </Field>

        <DialogFooter>
          <Button
            type='submit'
            // Save focus on input element if it's invalid
            onMouseDown={(e) => e.preventDefault()}
            loading={props.isLoading}
          >
            {t('common.create')}
          </Button>
          <Button variant='secondary' onClick={handleCancel}>
            {t('common.cancel')}
          </Button>
        </DialogFooter>
      </div>
    </Form>
  );
};
