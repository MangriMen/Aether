import { showError } from '@/features/errors';
import { type TFunction } from '@/shared/i18n';
import { closeToast } from '@/shared/ui-kit';

import { ChooseProviderButton } from './ChooseProviderButton';
import {
  ToastInstallAloneButton,
  type InstallAlone,
} from './InstallAloneButton';

/** A failed install, with what can be done about it. */
export const showInstallFailed = ({
  title,
  err,
  t,
  onChooseProvider,
  installAlone,
  description,
}: {
  /** Said instead of the error's own text. */
  description?: string;
  title: string | undefined;
  err: unknown;
  t: TFunction;
  onChooseProvider?: () => void;
  /** Where something the content needs may be what failed. */
  installAlone?: InstallAlone;
}) => {
  const toast = showError({
    title,
    err,
    t,
    description,
    shortUrls: true,
    // Takes the place of the details: only for an error that a choice of provider fixes.
    action: onChooseProvider ? (
      <ChooseProviderButton onClick={() => onChooseProvider()} />
    ) : undefined,
    buttons: installAlone
      ? () => (
          <ToastInstallAloneButton
            installAlone={installAlone}
            onClose={() => closeToast(toast)}
          />
        )
      : undefined,
  });
};
