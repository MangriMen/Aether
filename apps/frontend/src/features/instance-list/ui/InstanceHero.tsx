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

// The share of the block the words stand in; a long name takes a wider one.
const WORDS_SHARES = [0.44, 0.5, 0.56, 0.6, 0.63] as const;

/**
 * The last instance, at the top of the page: its name in large type and what can be done.
 *
 * Over a list the words stand in the middle of the height, the island to their right. Of a few
 * instances the block is mostly room: the words stand at its bottom, over the cards. Both are
 * one tree, so the focus and an open menu stay when the one becomes the other.
 */
export const InstanceHero: Component<InstanceHeroProps> = (props) => {
  const [{ t }] = useTranslation();

  const isUsual = () => !props.isLarge;
  const [, { get }] = useRunningInstancesContext();

  const { fit, setBlock, setBox, setStack, setActions, setName } = useFitName(
    () => props.instance.name,
    () => (isUsual() ? WORDS_SHARES : undefined),
  );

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
        setBlock(element);
        props.ref?.(element);
      }}
      aria-label={t('home.hero.label')}
      data-flight-scope={props.instance.id}
      class={cn('mb-3 flex shrink-0', {
        // 45% of the window, but a tall enough window keeps room under it for the filters and
        // a whole row of cards: 332px with the title bar.
        // No scroll anchor in it: its words move as the name is measured, and the list would
        // be scrolled after them, away from the place Back has brought it to.
        'h-[clamp(148px,45vh,560px)] [@media(min-height:600px)]:h-[clamp(148px,min(45vh,100vh-332px),560px)] @container-size [overflow-anchor:none]':
          isUsual(),
        // With only a few instances it takes what their cards leave of the page, and is never
        // lower than this.
        'gap-4 grow basis-39 [@media(min-height:600px)]:basis-52 [@media(min-height:900px)]:basis-76':
          props.isLarge,
      })}
    >
      <div
        class={cn('flex min-w-0 flex-col', {
          // Never narrower than its buttons; `useFitName` counts the same width.
          'min-w-min shrink-0 justify-center': isUsual(),
          'flex-1': props.isLarge,
        })}
        style={{
          width: isUsual()
            ? `${WORDS_SHARES[fit().widthIndex]! * 100}%`
            : undefined,
        }}
      >
        <div
          ref={setStack}
          class={cn('grid grid-cols-[auto_1fr] items-center', {
            // The name has what the rest leaves; in a tall window as much stays under it,
            // and the words stand in the middle.
            'min-h-0 flex-1 grid-rows-[minmax(0,1fr)_auto_auto] gap-y-1 [@media(min-height:900px)]:grid-rows-[minmax(0,1fr)_auto_auto_minmax(0,1fr)]':
              props.isLarge,
          })}
        >
          <div
            ref={setBox}
            class={cn({
              contents: isUsual(),
              'col-span-2 row-start-1 flex h-full min-h-0 flex-col justify-end overflow-hidden':
                props.isLarge,
            })}
          >
            <InstanceHeroName
              ref={setName}
              class={cn({
                'col-span-2 row-start-1 mb-1.5 min-[900px]:mb-3 min-[1500px]:roomy-block:mb-5 tall-block:row-start-2':
                  isUsual(),
              })}
              name={props.instance.name}
              size={fit().size}
              isClipped={fit().isClipped}
            />
          </div>
          <Show when={props.instance.iconPath}>
            <InstanceIcon
              data-flight='picture'
              class={cn('col-start-1 row-start-2', {
                // In a high block it stands over the name, in a low one beside the lines
                // under it.
                'mr-3 size-11 min-[900px]:size-12 min-[1500px]:size-14 tall-block:row-start-1 tall-block:mr-0 tall-block:mb-2 tall-block:size-16 min-[1500px]:roomy-block:mb-5 min-[1500px]:roomy-block:size-22':
                  isUsual(),
                'row-span-2 mr-3 size-14': props.isLarge,
              })}
              {...getInstanceIconProps(props.instance)}
              alt=''
            />
          </Show>
          <InstanceMetaLine
            isSplit={isUsual()}
            class={cn('col-start-2 row-start-2 min-w-0', {
              // Its words ask for no width: the buttons set the narrowest of the column.
              'w-0 min-w-full min-[1500px]:text-base tall-block:col-span-2 tall-block:col-start-1 tall-block:row-start-3':
                isUsual(),
            })}
            instance={props.instance}
          />
          <div
            ref={setActions}
            class={cn({
              'col-span-2 row-start-3 mt-3 w-max min-[900px]:mt-5 min-[1500px]:roomy-block:mt-7 tall-block:row-start-4':
                isUsual(),
              'col-start-2 row-start-3': props.isLarge,
            })}
          >
            <InstanceHeroActions
              isEnlarged={isUsual()}
              instance={props.instance}
              onMenuOpenChange={props.onMenuOpenChange}
              onDialogOpenChange={props.onDialogOpenChange}
            />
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
    </section>
  );
};
