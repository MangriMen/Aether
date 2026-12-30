import type { Component } from 'solid-js';

import { createEffect, Show } from 'solid-js';

import {
  getInstanceIconProps,
  InstanceIcon,
  InstanceIsland,
  InstanceMetaLine,
  useRunningInstancesContext,
} from '@/features/instance';
import { useTranslation } from '@/shared/i18n';
import { cn } from '@/shared/utils';

import {
  HERO_MENU_ATTRIBUTE,
  InstanceHeroActions,
  type InstanceHeroActionsProps,
} from './InstanceHeroActions';
import { InstanceHeroName } from './InstanceHeroName';

export type InstanceHeroProps = InstanceHeroActionsProps & {
  ref?: (element: HTMLElement) => void;
  /** With only a few instances the block has more of the page. */
  isLarge?: boolean;
};

/** The last instance, at the top of the page: its name in large type and what can be done. */
export const InstanceHero: Component<InstanceHeroProps> = (props) => {
  const [{ t }] = useTranslation();

  const isUsual = () => !props.isLarge;
  const [, { get }] = useRunningInstancesContext();

  let section: HTMLElement | undefined;

  // With another instance in the block a press of the same button would do its thing to it.
  createEffect(
    () => props.instance.id,
    () => {
      if (section?.contains(document.activeElement)) {
        section.querySelector<HTMLElement>(`[${HERO_MENU_ATTRIBUTE}]`)?.focus();
      }
    },
  );

  return (
    <section
      ref={(element: HTMLElement) => {
        section = element;
        props.ref?.(element);
      }}
      aria-label={t('home.hero.label')}
      data-flight-scope={props.instance.id}
      class={cn('gap-4 mb-3 flex shrink-0', {
        'h-33 [@media(min-height:600px)]:h-39 [@media(min-height:900px)]:h-59':
          isUsual(),
        // With only a few instances it takes what their cards leave of the page, and is never
        // lower than this.
        'grow basis-39 [@media(min-height:600px)]:basis-52 [@media(min-height:900px)]:basis-76':
          props.isLarge,
      })}
    >
      <div class='gap-1 min-w-0 flex flex-1 flex-col'>
        <InstanceHeroName name={props.instance.name} />
        <div class='gap-3 flex items-center'>
          <Show when={props.instance.iconPath}>
            <InstanceIcon
              data-flight='picture'
              class='size-14'
              {...getInstanceIconProps(props.instance)}
              alt=''
            />
          </Show>
          <div class='gap-1 min-w-0 flex flex-col'>
            <InstanceMetaLine instance={props.instance} />
            <InstanceHeroActions
              instance={props.instance}
              onMenuOpenChange={props.onMenuOpenChange}
              onDialogOpenChange={props.onDialogOpenChange}
            />
          </div>
        </div>
        {/* In a tall window the large block is mostly room: the words stand in its middle. */}
        <Show when={props.isLarge}>
          <div class='hidden flex-1 [@media(min-height:900px)]:block' />
        </Show>
      </div>
      <InstanceIsland
        data-flight='island'
        class='h-full max-w-[45%]'
        id={props.instance.id}
        installStage={props.instance.installStage}
        timePlayed={props.instance.timePlayed}
        isPlaying={get(props.instance.id)?.isRunning}
      />
    </section>
  );
};
