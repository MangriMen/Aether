import type { JSX } from '@solidjs/web';

import { Show, type Component } from 'solid-js';

import { useTranslation } from '@/shared/i18n';

import { describeError } from '../model/describeError';
import { getErrorDetails, isToldByDetails } from '../model/launcherError';
import { ErrorDetails } from './ErrorDetails';

export interface InlineErrorProps {
  error: unknown;
  /** Said in place of an error that is not the launcher's own. */
  fallback: string | undefined;
  role?: JSX.HTMLAttributes<HTMLParagraphElement>['role'];
}

/** A failure shown where it happened. No wrapper: the parent's layout spaces the two parts. */
export const InlineError: Component<InlineErrorProps> = (props) => {
  const [{ t }] = useTranslation();

  return (
    <>
      <p role={props.role} class='text-sm text-destructive-soft-foreground'>
        {describeError(props.error, t, props.fallback)}
      </p>
      <Show when={getErrorDetails(props.error)}>
        {(details) => (
          <ErrorDetails
            details={details()}
            defaultOpen={isToldByDetails(props.error)}
          />
        )}
      </Show>
    </>
  );
};
