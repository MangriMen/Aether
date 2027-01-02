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

import { useFitName } from '../lib/useFitName';
import { useCardSelection } from '../model/selectionContext';
import {
  HERO_MENU_ATTRIBUTE,
  InstanceHeroActions,
  type InstanceHeroActionsProps,
} from './InstanceHeroActions';
import { InstanceHeroName } from './InstanceHeroName';
import { InstanceHeroPinMark } from './InstanceHeroPinMark';
import { InstanceHeroSelectMark } from './InstanceHeroSelectMark';

export type InstanceHeroProps = Omit<
  InstanceHeroActionsProps,
  'hasGroupsMenu'
> & {
  ref?: (element: HTMLElement) => void;
  /** With only a few instances the block has more of the page. */
  isLarge?: boolean;
  /** The instance is here because it is pinned. */
  isPinned?: boolean;
};

// The share of the block the words stand in; a long name takes a wider one.
const WORDS_SHARES = [0.44, 0.5, 0.56, 0.6, 0.63] as const;

/**
 * The pinned or the last instance, at the top of the page: its name in large type and what can
 * be done, in the middle of the height with the island to their right.
 *
 * Over a list the block is a part of the window, with a few instances it is what their cards
 * leave. Both are one tree, so the focus and an open menu stay when the one becomes the other.
 */
export const InstanceHero: Component<InstanceHeroProps> = (props) => {
  const [{ t }] = useTranslation();

  const isUsual = () => !props.isLarge;
  const [, { get }] = useRunningInstancesContext();

  const { fit, setBlock, setStack, setActions, setName } = useFitName(
    () => props.instance.name,
    () => (isUsual() ? WORDS_SHARES : undefined),
  );

  let section: HTMLElement | undefined;
  let actions: HTMLDivElement | undefined;

  const selection = useCardSelection();
  // Not for a block that the search has not found: it counts as hidden.
  const isSelectable = () =>
    selection.isEnabled() &&
    selection.isOnScreen(props.instance) &&
    (selection.isMode() || !selection.isFrozen());

  // Its buttons are off while something is selected: the checkbox takes their focus.
  createEffect(
    () => selection.isMode(),
    (isMode) => {
      if (isMode && actions?.contains(document.activeElement)) {
        section
          ?.querySelector<HTMLElement>('[data-select-mark] input')
          ?.focus();
      }
    },
  );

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
        setBlock(element);
        props.ref?.(element);
      }}
      aria-label={
        props.isPinned ? t('home.hero.pinnedLabel') : t('home.hero.label')
      }
      data-flight-scope={props.instance.id}
      // No scroll anchor in it: its words move as the name is measured, and the list would be
      // scrolled after them, away from the place Back has brought it to.
      class={cn(
        'group/hero relative mb-3 flex shrink-0 @container-size [overflow-anchor:none]',
        {
          // 45% of the window, but a tall enough window keeps room under it for the filters and
          // a whole row of cards: 332px with the title bar.
          'h-[clamp(148px,45vh,560px)] [@media(min-height:600px)]:h-[clamp(148px,min(45vh,100vh-332px),560px)]':
            isUsual(),
          // With only a few instances it takes what their cards leave of the page, and is never
          // lower than this.
          'gap-4 grow basis-39 [@media(min-height:600px)]:basis-52 [@media(min-height:900px)]:basis-76':
            props.isLarge,
        },
      )}
    >
      <div
        // Never narrower than its buttons; `useFitName` counts the same width.
        class={cn('flex min-w-min flex-col justify-center', {
          'shrink-0': isUsual(),
          'flex-1': props.isLarge,
        })}
        style={{
          width: isUsual()
            ? `${WORDS_SHARES[fit().widthIndex]! * 100}%`
            : undefined,
        }}
      >
        {/* In a high block the picture stands over the name, in a low one beside the lines
            under it. */}
        <div ref={setStack} class='grid grid-cols-[auto_1fr] items-center'>
          <InstanceHeroName
            ref={setName}
            class='col-span-2 row-start-1 mb-1.5 min-[900px]:mb-3 min-[1500px]:roomy-block:mb-5 tall-block:row-start-2'
            name={props.instance.name}
            size={fit().size}
            isClipped={fit().isClipped}
          />
          <Show when={props.instance.iconPath}>
            <InstanceIcon
              data-flight='picture'
              class='col-start-1 row-start-2 mr-3 size-11 min-[900px]:size-12 min-[1500px]:size-14 tall-block:row-start-1 tall-block:mr-0 tall-block:mb-2 tall-block:size-16 min-[1500px]:roomy-block:mb-5 min-[1500px]:roomy-block:size-22'
              {...getInstanceIconProps(props.instance)}
              alt=''
            />
          </Show>
          {/* Its words ask for no width: the buttons set the narrowest of the column. */}
          <InstanceMetaLine
            isSplit
            class='col-start-2 row-start-2 w-0 min-w-full min-[1500px]:text-base tall-block:col-span-2 tall-block:col-start-1 tall-block:row-start-3'
            instance={props.instance}
          />
          <div
            ref={[setActions, (element: HTMLDivElement) => (actions = element)]}
            class={cn(
              'col-span-2 row-start-3 mt-3 flex w-max items-center gap-2 min-[900px]:mt-5 min-[1500px]:roomy-block:mt-7 tall-block:row-start-4',
              { 'opacity-50': selection.isMode() },
            )}
            inert={selection.isMode()}
          >
            <InstanceHeroActions
              instance={props.instance}
              onMenuOpenChange={props.onMenuOpenChange}
              onDialogOpenChange={props.onDialogOpenChange}
              hasGroupsMenu={!props.isLarge}
              onNewGroupSaved={props.onNewGroupSaved}
            />
            <Show when={props.isPinned}>
              <InstanceHeroPinMark />
            </Show>
          </div>
        </div>
      </div>
      {/* The island stands a little right of the middle of what the words leave. */}
      <Show when={isUsual()}>
        <div class='ml-4 grow-65' />
      </Show>
      <InstanceIsland
        data-flight='island'
        class={cn('h-full', {
          shrink: isUsual(),
          'max-w-[45%]': props.isLarge,
        })}
        id={props.instance.id}
        installStage={props.instance.installStage}
        timePlayed={props.instance.timePlayed}
        isPlaying={get(props.instance.id)?.isRunning}
      />
      <Show when={isUsual()}>
        <div class='grow-35' />
      </Show>
      <Show when={isSelectable()}>
        <InstanceHeroSelectMark instance={props.instance} />
      </Show>
    </section>
  );
};
