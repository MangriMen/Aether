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
  onPickIcon: () => void;
  onRemoveIcon: () => void;
};

/** What the instance will look like, and the choice of its own picture. */
export const CreateInstancePreview: Component<CreateInstancePreviewProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  return (
    // Tighter in a low window: the picture must not make the form taller than its fields do.
    <div
      class='
        gap-2 [@media(min-height:600px)]:gap-3 rounded-lg bg-surface p-2 [@media(min-height:600px)]:p-3
        flex min-w-0 flex-col items-center border
      '
    >
      {/* Flies to the card of the new instance. */}
      <div data-flight='picture'>
        <InstanceIconDropdownButton
          src={props.iconUrl}
          iconClass='size-16 [@media(min-height:600px)]:size-24'
          onSelectIcon={props.onPickIcon}
          onRemoveIcon={props.onRemoveIcon}
        />
      </div>
      <div class='w-full text-center'>
        <p
          class='
            instance-name line-clamp-2 [@media(min-height:600px)]:line-clamp-3 text-lg
            wrap-anywhere
          '
        >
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
    </div>
  );
};
