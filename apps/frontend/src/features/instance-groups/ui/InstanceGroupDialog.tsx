import type { DialogRootProps } from '@kobalte/core/dialog';

import { Field, Form } from '@formisch/solid/v2';
import { untrack, type Component } from 'solid-js';

import { translateFormError, useTranslation } from '@/shared/i18n';
import {
  Button,
  CombinedTextField,
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/ui-kit';

import type { InstanceGroup } from '../model/instanceGroup';

import { useGroupForm } from '../lib/useGroupForm';
import { InstanceGroupMembers } from './InstanceGroupMembers';

export type InstanceGroupDialogProps = DialogRootProps & {
  /** The group being edited; none makes a new one. */
  group?: InstanceGroup;
  /** What is checked in a new group. */
  initialInstanceIds?: readonly string[];
  onSaved?: () => void;
};

/** The name and the members of a group, new or not. */
export const InstanceGroupDialog: Component<InstanceGroupDialogProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  const group = untrack(() => props.group);

  const { form, checkedIds, toggle, submit, isPending } = useGroupForm({
    group,
    initialInstanceIds: untrack(() => props.initialInstanceIds) ?? [],
    isOpen: () => props.open !== false,
    onSaved: () => {
      const onSaved = props.onSaved;

      props.onOpenChange?.(false);
      onSaved?.();
    },
  });

  let nameRow: HTMLDivElement | undefined;

  const focusName = (event: Event) => {
    event.preventDefault();

    const input = nameRow?.querySelector('input');

    input?.focus();
    input?.select();
  };

  return (
    <Dialog {...props}>
      <DialogContent
        class='max-w-96 gap-4 flex flex-col overflow-hidden'
        onOpenAutoFocus={focusName}
      >
        <DialogHeader class='shrink-0'>
          <DialogTitle>
            {group ? t('home.groups.editTitle') : t('home.groups.newTitle')}
          </DialogTitle>
        </DialogHeader>
        <Form of={form} onSubmit={submit} class='min-h-0 gap-4 flex flex-col'>
          <div ref={(element: HTMLDivElement) => (nameRow = element)}>
            <Field of={form} path={['name']}>
              {(field) => (
                <CombinedTextField
                  value={field.input ?? ''}
                  label={t('home.groups.name')}
                  inputProps={{ type: 'text', ...field.props }}
                  errorMessage={translateFormError(t, field.errors?.[0])}
                />
              )}
            </Field>
          </div>
          <InstanceGroupMembers
            group={group}
            checkedIds={checkedIds()}
            onToggle={toggle}
          />
          <DialogFooter class='shrink-0'>
            <Button type='submit' loading={isPending()}>
              {group ? t('home.groups.save') : t('common.create')}
            </Button>
            <Button
              variant='secondary'
              onClick={() => props.onOpenChange?.(false)}
            >
              {t('common.cancel')}
            </Button>
          </DialogFooter>
        </Form>
      </DialogContent>
    </Dialog>
  );
};
