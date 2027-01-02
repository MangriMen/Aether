import type { Component } from 'solid-js';

import type { RemovalPlan } from '@/features/instance';

import { getPluralForm } from '@/shared/format';
import { useTranslation } from '@/shared/i18n';
import { CombinedDialog, type CombinedDialogProps } from '@/shared/ui-kit';

import { RemovalList } from './RemovalList';

export type RemoveSelectedDialogProps = {
  plan: RemovalPlan;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  onCloseAutoFocus?: CombinedDialogProps['onCloseAutoFocus'];
};

/** The one question before the selected instances are deleted: it names all of them. */
export const RemoveSelectedDialog: Component<RemoveSelectedDialogProps> = (
  props,
) => {
  const [{ t, locale }] = useTranslation();

  const count = () => props.plan.remove.length;

  const title = () =>
    t(`home.selection.removeTitle.${getPluralForm(count(), locale())}`, {
      count: count(),
    });

  return (
    <CombinedDialog
      variant='destructive'
      open={props.open}
      onOpenChange={props.onOpenChange}
      header={title()}
      description={
        <>
          {count() === 1
            ? t('home.selection.removeWarningOne')
            : t('home.selection.removeWarning')}{' '}
          {t('home.selection.removeInterrupts')}
        </>
      }
      // The list under it is what scrolls.
      descriptionClass='shrink-0'
      details={() => <RemovalList plan={props.plan} />}
      buttonOkVariant='destructive'
      buttonOkText={t('home.selection.removeConfirm', { count: count() })}
      onOk={() => props.onConfirm()}
      onCancel={() => props.onOpenChange(false)}
      onCloseAutoFocus={props.onCloseAutoFocus}
    />
  );
};
