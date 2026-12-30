import type { Component } from 'solid-js';

import IconMdiClose from '~icons/mdi/close';
import IconMdiImageOutline from '~icons/mdi/image-outline';
import { Show } from 'solid-js';

import { InstanceIconDropdownButton } from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { Button } from '@/shared/ui-kit';

export type CreateInstancePreviewProps = {
  name: string;
  subtitle: string;
  iconUrl: string | undefined;
  iconError: string | undefined;
  onPickIcon: () => void;
  onRemoveIcon: () => void;
};

/** What the instance will look like, and the choice of its own picture. */
export const CreateInstancePreview: Component<CreateInstancePreviewProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  return (
    <div class='gap-3 rounded-lg bg-surface p-3 flex min-w-0 flex-col items-center border'>
      <InstanceIconDropdownButton
        src={props.iconUrl}
        iconClass='size-24 min-w-0'
        onSelectIcon={props.onPickIcon}
        onRemoveIcon={props.onRemoveIcon}
      />
      <div class='w-full text-center'>
        <p class='instance-name line-clamp-3 text-lg wrap-anywhere'>
          {props.name}
        </p>
        <p class='text-sm mt-1 text-muted-foreground'>{props.subtitle}</p>
      </div>
      <Show
        when={props.iconUrl}
        fallback={
          <Button
            variant='ghost'
            size='sm'
            leadingIcon={IconMdiImageOutline}
            onClick={() => props.onPickIcon()}
          >
            {t('createInstance.ownPicture')}
          </Button>
        }
      >
        <Button
          variant='ghost'
          size='sm'
          leadingIcon={IconMdiClose}
          onClick={() => props.onRemoveIcon()}
        >
          {t('createInstance.removePicture')}
        </Button>
      </Show>
      <Show when={props.iconError}>
        <p
          role='alert'
          class='text-sm text-center text-destructive-soft-foreground'
        >
          {props.iconError}
        </p>
      </Show>
    </div>
  );
};
