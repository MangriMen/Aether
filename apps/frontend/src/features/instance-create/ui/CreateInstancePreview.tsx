import type { Component } from 'solid-js';

import IconMdiClose from '~icons/mdi/close';
import IconMdiImageOutline from '~icons/mdi/image-outline';
import IconMdiRefresh from '~icons/mdi/refresh';
import { Show } from 'solid-js';

import { InstanceIconDropdownButton } from '@/features/instance';
import { getWorldColor, PLAIN_WORLD_SEED, WorldCube } from '@/features/world';
import { useTranslation } from '@/shared/i18n';
import { Button, CombinedTooltip, IconButton } from '@/shared/ui-kit';

import type { InstanceDraft } from '../lib/createInstanceDraft';

import { CreatePanel } from './CreatePanel';

export type CreateInstancePreviewProps = {
  draft: InstanceDraft;
  /** The size of the picture. */
  pictureClass: string;
  class?: string;
};

/** What the instance will look like: its cube, or the own picture chosen for it. */
export const CreateInstancePreview: Component<CreateInstancePreviewProps> = (
  props,
) => {
  const [{ t }] = useTranslation();

  // The cube that flies to the new card is the one that was sent.
  const isSending = () => props.draft.form.isSubmitting;

  // The colors of an own picture are not read: the panel is grey under it.
  const color = () =>
    getWorldColor(
      props.draft.icon.url() ? PLAIN_WORLD_SEED : props.draft.cubeSeed(),
    );

  return (
    <CreatePanel
      class={props.class}
      color={color()}
      title={props.draft.name.shownName()}
      subtitle={props.draft.name.subtitle()}
      actions={
        <Show
          when={props.draft.icon.url()}
          fallback={
            <>
              <Button
                variant='ghost'
                size='sm'
                class='px-2'
                leadingIcon={IconMdiImageOutline}
                disabled={isSending()}
                onClick={() => props.draft.icon.pick()}
              >
                {t('createInstance.ownPicture')}
              </Button>
              <CombinedTooltip
                label={t('createInstance.otherCube')}
                aria-label={t('createInstance.otherCube')}
                as={IconButton}
                variant='ghost'
                icon={IconMdiRefresh}
                disabled={isSending()}
                onClick={() => props.draft.rollCube()}
              />
            </>
          }
        >
          <Button
            variant='ghost'
            size='sm'
            class='px-2'
            leadingIcon={IconMdiClose}
            disabled={isSending()}
            onClick={() => props.draft.icon.remove()}
          >
            {t('createInstance.removePicture')}
          </Button>
        </Show>
      }
    >
      {/* Flies to the card of the new instance. The own picture is a button too: it takes no
          press while what it shows is being sent. */}
      <div ref={props.draft.setPicture} inert={isSending()}>
        <Show
          when={props.draft.icon.url()}
          fallback={
            <WorldCube
              class={props.pictureClass}
              seed={props.draft.cubeSeed()}
              state='ready'
              secondsPlayed={0}
              progress={null}
            />
          }
        >
          <InstanceIconDropdownButton
            src={props.draft.icon.url()}
            iconClass={props.pictureClass}
            onSelectIcon={() => props.draft.icon.pick()}
            onRemoveIcon={() => props.draft.icon.remove()}
          />
        </Show>
      </div>
    </CreatePanel>
  );
};
